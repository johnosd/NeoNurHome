import { describe, expect, it } from 'vitest';
import {
  CATALOG_PATH,
  currentKey,
  currentSub,
  initials,
  mainMenu,
  settingsItems,
  showBottomBar,
} from '../../src/features/access/menu';

const labels = (items: Array<{ label: string }>) => items.map((item) => item.label);

describe('menu da área da equipe (009)', () => {
  it('ordem do wireframe; Configurações só para o gestor', () => {
    const base = ['Visão geral', 'Residentes', 'Cuidados', 'Medicação', 'Materiais', 'Histórico'];
    expect(labels(mainMenu('gestor', true))).toEqual([...base, 'Configurações']);
    expect(labels(mainMenu('enfermeiro', true))).toEqual(base);
    expect(labels(mainMenu('cuidador', true))).toEqual(base);
  });

  it('os quatro módulos futuros não têm destino', () => {
    const off = mainMenu('gestor', true).filter((item) => 'disabled' in item);
    expect(labels(off)).toEqual(['Cuidados', 'Medicação', 'Materiais', 'Histórico']);
    for (const item of off) expect(item).not.toHaveProperty('to');
  });

  it('residentes desligados: sem Residentes e sem Perfis de acesso', () => {
    expect(labels(mainMenu('gestor', false))).not.toContain('Residentes');
    expect(labels(settingsItems(false))).toEqual(['Contas', 'Logs']);
    expect(labels(settingsItems(true))).toEqual(['Contas', 'Perfis de acesso', 'Logs']);
  });

  it('item e subitem atuais por rota', () => {
    expect(currentKey('/app')).toBe('home');
    for (const path of [
      '/app/residentes',
      '/app/residentes/novo',
      '/app/residentes/x',
      '/app/residentes/x/editar',
      '/app/residentes/x/qr',
    ]) {
      expect(currentKey(path)).toBe('residents');
      expect(currentSub(path)).toBeNull();
    }
    for (const path of ['/app/equipe', '/app/equipe/visibilidade', '/app/logs']) {
      expect(currentKey(path)).toBe('settings');
      expect(currentSub(path)).toBe(path);
    }
    expect(currentKey('/app/senha')).toBeNull();
    expect(currentKey('/app/nao-existe')).toBeNull();
    expect(currentKey('/app/residentesx')).toBeNull();
  });

  it('barra inferior some no cadastro, na edição, na troca de senha e no acesso limitado', () => {
    for (const path of ['/app', '/app/residentes', '/app/residentes/x', '/app/logs', '/app/equipe']) {
      expect(showBottomBar(path, false)).toBe(true);
    }
    for (const path of ['/app/residentes/novo', '/app/residentes/x/editar', '/app/senha']) {
      expect(showBottomBar(path, false)).toBe(false);
    }
    expect(showBottomBar('/app', true)).toBe(false);
  });

  it('iniciais: duas primeiras palavras do nome', () => {
    expect(initials('Ana Souza')).toBe('AS');
    expect(initials('  maria  aparecida souza ')).toBe('MA');
    expect(initials('Érica')).toBe('É');
  });
});

describe('menu com o módulo Cuidados ligado (010)', () => {
  const find = (careOn: boolean) =>
    mainMenu('enfermeiro', true, careOn).find((item) => item.key === 'care');

  it('desligado (padrão): Cuidados segue desativado e sem destino', () => {
    for (const item of [find(false), mainMenu('enfermeiro', true).find((i) => i.key === 'care')]) {
      expect(item).toMatchObject({ label: 'Cuidados', disabled: true });
      expect(item).not.toHaveProperty('to');
    }
  });

  it('ligado: Cuidados abre /app/cuidados; os outros três seguem desativados, na mesma ordem', () => {
    expect(find(true)).toEqual({ key: 'care', label: 'Cuidados', to: '/app/cuidados' });
    const labelsOn = labels(mainMenu('gestor', true, true));
    // 012 (D-010): com o módulo ligado entra "Rotina" logo depois de "Visão geral"; o resto igual.
    const labelsOff = labels(mainMenu('gestor', true, false));
    expect(labelsOn).toEqual([labelsOff[0], 'Rotina', ...labelsOff.slice(1)]);
    const off = mainMenu('gestor', true, true).filter((item) => 'disabled' in item);
    expect(labels(off)).toEqual(['Medicação', 'Materiais', 'Histórico']);
  });

  it('Cuidados é o item atual em todas as telas do módulo', () => {
    for (const path of [
      '/app/cuidados',
      CATALOG_PATH,
      `${CATALOG_PATH}/novo`,
      `${CATALOG_PATH}/x/editar`,
      `${CATALOG_PATH}/x/historico`,
    ]) {
      expect(currentKey(path)).toBe('care');
    }
    expect(currentKey('/app/cuidadosx')).toBeNull();
  });

  it('barra inferior some no editor (novo e editar), não na lista nem no histórico', () => {
    expect(showBottomBar(CATALOG_PATH, false)).toBe(true);
    expect(showBottomBar(`${CATALOG_PATH}/x/historico`, false)).toBe(true);
    expect(showBottomBar(`${CATALOG_PATH}/novo`, false)).toBe(false);
    expect(showBottomBar(`${CATALOG_PATH}/x/editar`, false)).toBe(false);
  });
});

describe('menu com os materiais ligados (018)', () => {
  const find = (role: 'gestor' | 'enfermeiro' | 'cuidador', suppliesOn: boolean) =>
    mainMenu(role, true, true, suppliesOn).find((item) => item.key === 'materials');

  it('desligado (padrão): Materiais segue acinzentado e sem destino', () => {
    for (const item of [find('gestor', false), mainMenu('gestor', true, true).find((i) => i.key === 'materials')]) {
      expect(item).toMatchObject({ label: 'Materiais', disabled: true });
      expect(item).not.toHaveProperty('to');
    }
  });

  it('ligado: abre /app/materiais para gestor e enfermeiro; o cuidador segue acinzentado (FR-024)', () => {
    expect(find('gestor', true)).toEqual({ key: 'materials', label: 'Materiais', to: '/app/materiais' });
    expect(find('enfermeiro', true)).toEqual({ key: 'materials', label: 'Materiais', to: '/app/materiais' });
    expect(find('cuidador', true)).toMatchObject({ label: 'Materiais', disabled: true });
    expect(find('cuidador', true)).not.toHaveProperty('to');
    // A ordem do wireframe não muda.
    expect(labels(mainMenu('gestor', true, true, true))).toEqual(labels(mainMenu('gestor', true, true)));
  });

  it('Materiais é o item atual nas duas abas, com a barra inferior', () => {
    for (const path of ['/app/materiais', '/app/materiais/cadastro']) {
      expect(currentKey(path)).toBe('materials');
      expect(showBottomBar(path, false)).toBe(true);
    }
    expect(currentKey('/app/materiaisx')).toBeNull();
  });
});
