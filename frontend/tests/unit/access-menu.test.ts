import { describe, expect, it } from 'vitest';
import {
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
