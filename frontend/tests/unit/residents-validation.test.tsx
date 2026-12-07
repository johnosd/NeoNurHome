import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ResidentFormPage } from '../../src/features/residents/ResidentFormPage';
import { UFS } from '../../src/features/residents/catalog';
import {
  formatPhone,
  isCpfValid,
  isPersonName,
  isPhoneValid,
  maskCpf,
  maskFee,
  maskPhone,
  maskPostalCode,
  shiftIso,
  todayIso,
} from '../../src/features/residents/format';
import { mockFetch } from './access-helpers';

// Validações pedidas no teste do usuário (2026-12-07); mesma regra de validation.py.

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('regras e máscaras', () => {
  it('nome e sobrenome, só letras', () => {
    expect(isPersonName('Maria da Silva')).toBe(true);
    expect(isPersonName("José D'Ávila-Souza")).toBe(true);
    expect(isPersonName('Ana L.')).toBe(true);
    expect(isPersonName('Maria')).toBe(false);
    expect(isPersonName('Maria 2')).toBe(false);
    expect(isPersonName('Maria @ Silva')).toBe(false);
  });

  it('CPF com dígitos verificadores', () => {
    expect(isCpfValid('529.982.247-25')).toBe(true);
    expect(isCpfValid('529.982.247-26')).toBe(false);
    expect(isCpfValid('111.111.111-11')).toBe(false);
    expect(isCpfValid('123')).toBe(false);
  });

  it('telefone com DDD: fixo 10 dígitos (2–5) e celular 11 (9)', () => {
    expect(isPhoneValid('(31) 99999-0000')).toBe(true);
    expect(isPhoneValid('(31) 3333-4444')).toBe(true);
    expect(isPhoneValid('(31) 9999-0000')).toBe(false);
    expect(isPhoneValid('(31) 89999-0000')).toBe(false);
    expect(isPhoneValid('99999-0000')).toBe(false);
    expect(formatPhone('31999990000')).toBe('(31) 99999-0000');
    expect(formatPhone('3133334444')).toBe('(31) 3333-4444');
  });

  it('máscaras enquanto digita', () => {
    expect(maskCpf('5299')).toBe('529.9');
    expect(maskCpf('52998224725999')).toBe('529.982.247-25');
    expect(maskPostalCode('32040000')).toBe('32040-000');
    expect(maskPhone('3')).toBe('(3');
    expect(maskPhone('313333')).toBe('(31) 3333');
    expect(maskPhone('3133334444')).toBe('(31) 3333-4444');
    expect(maskPhone('31999990000')).toBe('(31) 99999-0000');
    expect(maskFee('2')).toBe('R$ 0,02');
    expect(maskFee('250000')).toBe('R$ 2.500,00');
    expect(maskFee('R$ 2.500,001')).toBe('R$ 25.000,01');
    expect(maskFee('abc')).toBe('');
  });

  it('datas: hoje no fuso da casa e deslocamentos', () => {
    expect(todayIso(new Date('2026-12-08T02:00:00Z'))).toBe('2026-12-07');
    expect(shiftIso('2026-12-07', -120)).toBe('1906-12-07');
    expect(shiftIso('2028-02-29', -1)).toBe('2027-02-28');
    expect(shiftIso('2026-12-07', 0, 366)).toBe('2027-12-08');
  });

  it('27 UFs', () => {
    expect(UFS).toHaveLength(27);
    expect(UFS).toContain('MG');
  });
});

function openForm() {
  const calls = mockFetch(() => ({
    body: { residents: [], permissions: { canCreate: true }, hidden: [] },
  }));
  render(<ResidentFormPage go={() => undefined} />);
  return calls;
}

// Salvamento = POST em /api/residents (a consulta de CEP, 007, também é um POST).
const isSave = (c: { url: string; init?: RequestInit }) =>
  c.url === '/api/residents' && c.init?.method === 'POST';

describe('formulário (tela)', () => {
  it('máscara de CPF e mensalidade ao digitar; nome sem sobrenome é recusado', async () => {
    const { calls } = openForm();
    const name = await screen.findByLabelText(/Nome completo/);
    const cpf = screen.getByRole('textbox', { name: 'CPF' }) as HTMLInputElement;
    fireEvent.change(cpf, { target: { value: '52998224725' } });
    expect(cpf.value).toBe('529.982.247-25');
    fireEvent.change(name, { target: { value: 'Maria' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar cadastro' }));
    expect(
      await screen.findByText('Informe nome e sobrenome, só com letras (sem números ou símbolos).'),
    ).toBeTruthy();
    expect(calls.some(isSave)).toBe(false);

    fireEvent.click(screen.getByRole('tab', { name: /Admissão e contrato/ }));
    const fee = screen.getByLabelText('Mensalidade vigente (R$)') as HTMLInputElement;
    fireEvent.change(fee, { target: { value: '250000' } });
    expect(fee.value).toBe('R$ 2.500,00');
  });

  it('CPF conferido ao sair do campo (residente e responsável), sem esperar o salvar', async () => {
    const { calls } = openForm();
    await screen.findByLabelText(/Nome completo/);
    const cpf = screen.getByRole('textbox', { name: 'CPF' });
    const message = 'Confira o CPF: o número informado não é válido.';
    fireEvent.change(cpf, { target: { value: '52998224726' } });
    expect(screen.queryByText(message)).toBeNull(); // enquanto digita, nada
    fireEvent.blur(cpf);
    expect(screen.getByText(message)).toBeTruthy();
    expect(cpf.getAttribute('aria-invalid')).toBe('true');
    fireEvent.change(cpf, { target: { value: '52998224725' } });
    fireEvent.blur(cpf);
    expect(screen.queryByText(message)).toBeNull();
    fireEvent.change(cpf, { target: { value: '' } });
    fireEvent.blur(cpf);
    expect(screen.queryByText(message)).toBeNull(); // vazio é permitido

    fireEvent.click(screen.getByRole('tab', { name: /Responsáveis/ }));
    fireEvent.click(screen.getByRole('button', { name: /Adicionar responsável/ }));
    const contactCpf = screen.getByRole('textbox', { name: 'CPF' });
    fireEvent.change(contactCpf, { target: { value: '11111111111' } });
    fireEvent.blur(contactCpf);
    expect(screen.getByText(message)).toBeTruthy();
    expect(calls.some(isSave)).toBe(false);
  });

  it('demais campos também conferidos ao sair (nome, datas, CEP, UF, telefone, e-mail, pertence)', async () => {
    const { calls } = openForm();
    const name = await screen.findByLabelText(/Nome completo/);
    fireEvent.change(name, { target: { value: 'Maria' } });
    fireEvent.blur(name);
    const nameRule = 'Informe nome e sobrenome, só com letras (sem números ou símbolos).';
    expect(screen.getByText(nameRule)).toBeTruthy();
    fireEvent.change(name, { target: { value: 'Maria da Silva' } });
    fireEvent.blur(name);
    expect(screen.queryByText(nameRule)).toBeNull();

    const birth = screen.getByLabelText('Data de nascimento');
    fireEvent.change(birth, { target: { value: shiftIso(todayIso(), 0, 1) } });
    fireEvent.blur(birth);
    expect(
      screen.getByText('A data de nascimento não pode ser no futuro nem há mais de 120 anos.'),
    ).toBeTruthy();
    fireEvent.change(birth, { target: { value: '1950-05-01' } });
    fireEvent.blur(birth);
    expect(
      screen.queryByText('A data de nascimento não pode ser no futuro nem há mais de 120 anos.'),
    ).toBeNull();

    const cep = screen.getByLabelText('CEP');
    fireEvent.change(cep, { target: { value: '3204' } });
    fireEvent.blur(cep);
    expect(screen.getByText('Confira o CEP: informe 8 dígitos.')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Admissão e contrato/ }));
    const entry = screen.getByLabelText('Data de entrada');
    fireEvent.change(entry, { target: { value: '1949-01-01' } });
    fireEvent.blur(entry);
    const entryRule = 'A data de entrada não pode ser no futuro nem antes do nascimento.';
    expect(screen.getByText(entryRule)).toBeTruthy();
    const day = screen.getByLabelText('Dia de pagamento');
    fireEvent.change(day, { target: { value: '40' } });
    fireEvent.blur(day);
    expect(screen.getByText('O dia de pagamento deve ser um número inteiro de 1 a 31.')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Responsáveis/ }));
    fireEvent.click(screen.getByRole('button', { name: /Adicionar responsável/ }));
    const phone = screen.getByLabelText('Telefone');
    fireEvent.change(phone, { target: { value: '3199' } });
    fireEvent.blur(phone);
    expect(screen.getByText('Informe o telefone com DDD, como (31) 99999-0000.')).toBeTruthy();
    const email = screen.getByLabelText('E-mail');
    fireEvent.change(email, { target: { value: 'carla@' } });
    fireEvent.blur(email);
    expect(screen.getByText('Confira o e-mail do responsável.')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Pertences e anexos/ }));
    fireEvent.click(screen.getByRole('button', { name: /Adicionar pertence/ }));
    const quantity = screen.getByLabelText('Quantidade');
    fireEvent.change(quantity, { target: { value: '0' } });
    fireEvent.blur(quantity);
    expect(screen.getByText('Informe uma quantidade inteira maior que zero.')).toBeTruthy();
    expect(calls.some(isSave)).toBe(false);
  });

  it('CPF inválido, nascimento no futuro e entrada antes do nascimento', async () => {
    const { calls } = openForm();
    fireEvent.change(await screen.findByLabelText(/Nome completo/), {
      target: { value: 'Maria da Silva' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'CPF' }), {
      target: { value: '529.982.247-26' },
    });
    const birth = screen.getByLabelText('Data de nascimento') as HTMLInputElement;
    expect(birth.max).toBe(todayIso());
    expect(birth.min).toBe(shiftIso(todayIso(), -120));
    fireEvent.change(birth, { target: { value: shiftIso(todayIso(), 0, 1) } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar cadastro' }));
    expect(await screen.findByText('Confira o CPF: o número informado não é válido.')).toBeTruthy();
    expect(
      screen.getByText('A data de nascimento não pode ser no futuro nem há mais de 120 anos.'),
    ).toBeTruthy();

    fireEvent.change(screen.getByRole('textbox', { name: 'CPF' }), {
      target: { value: '52998224725' },
    });
    fireEvent.change(birth, { target: { value: '1950-05-01' } });
    fireEvent.click(screen.getByRole('tab', { name: /Admissão e contrato/ }));
    fireEvent.change(screen.getByLabelText('Data de entrada'), { target: { value: '1949-01-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar cadastro' }));
    expect(
      await screen.findByText('A data de entrada não pode ser no futuro nem antes do nascimento.'),
    ).toBeTruthy();
    expect(calls.some(isSave)).toBe(false);
  });

  it('responsável: máscara e validação do telefone, nome completo; UF em lista', async () => {
    const { calls } = openForm();
    fireEvent.change(await screen.findByLabelText(/Nome completo/), {
      target: { value: 'Maria da Silva' },
    });
    const state = screen.getByLabelText('Estado / UF') as HTMLSelectElement;
    expect(state.tagName).toBe('SELECT');
    expect(within(state).getAllByRole('option')).toHaveLength(28); // "Selecione" + 27
    fireEvent.change(state, { target: { value: 'MG' } });
    const cep = screen.getByLabelText('CEP') as HTMLInputElement;
    fireEvent.change(cep, { target: { value: '32040000' } });
    expect(cep.value).toBe('32040-000');

    fireEvent.click(screen.getByRole('tab', { name: /Responsáveis/ }));
    fireEvent.click(screen.getByRole('button', { name: /Adicionar responsável/ }));
    fireEvent.change(screen.getByLabelText('Nome do responsável'), { target: { value: 'Carla' } });
    const phone = screen.getByLabelText('Telefone') as HTMLInputElement;
    fireEvent.change(phone, { target: { value: '3199999000' } });
    expect(phone.value).toBe('(31) 9999-9000');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar cadastro' }));
    expect(
      await screen.findByText(
        'Informe nome e sobrenome deste responsável (só letras) ou remova o bloco não utilizado.',
      ),
    ).toBeTruthy();
    expect(screen.getByText('Informe o telefone com DDD, como (31) 99999-0000.')).toBeTruthy();
    expect(calls.some(isSave)).toBe(false);

    fireEvent.change(screen.getByLabelText('Nome do responsável'), {
      target: { value: 'Carla Prado' },
    });
    fireEvent.change(phone, { target: { value: '31999990000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar cadastro' }));
    await vi.waitFor(() => expect(calls.some(isSave)).toBe(true));
    const sent = JSON.parse(String(calls.find(isSave)?.init?.body));
    expect(sent.data.contacts[0]).toMatchObject({ name: 'Carla Prado', phone: '31999990000' });
    expect(sent.data.address).toMatchObject({ state: 'MG', postalCode: '32040000' });
  });
});
