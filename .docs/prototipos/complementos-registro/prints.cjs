// Prints do protótipo dos campos complementares de registro (020). Uso: node prints.cjs <pasta-do-prototipo>
// Gera PNGs em 1440 e 390 px e confere: erros de página, estouro horizontal e alvos menores que 44 px.
const path = require('path');
const fs = require('fs');
const { chromium } = require('J:/NeoNurHome/frontend/node_modules/playwright');
const dir = path.resolve(process.argv[2] || __dirname);
const url = 'file:///' + path.join(dir, 'index.html').replace(/\\/g, '/') + '?shot=1#';
const S = [
  ['01-editor-dose-variavel', 'med/editar', [1440, 390]],
  ['01b-editor-dose-variavel-erro', 'med/editar?erro=1', [1440, 390]],
  ['02a-dose-variavel', 'rotina?dlg=variavel', [1440, 390]],
  ['02a-dose-variavel-erro', 'rotina?dlg=variavel&erro=1', [1440, 390]],
  ['02b-nao-administrado-erro', 'rotina?dlg=nao&erro=1', [1440, 390]],
  ['02b-nao-administrado-hospital', 'rotina?dlg=hospital', [1440, 390]],
  ['02c-dose-fixa', 'rotina?dlg=fixa', [1440, 390]],
  ['02d-historico-de-doses', 'rotina?dlg=historico', [1440, 390]],
  ['03-contas', 'contas', [1440, 390]],
  ['03b-contas-menu', 'contas?menu=ana', [1440]],
  ['03c-contas-editar', 'contas?editar=ana', [1440, 390]],
  ['03d-contas-erro', 'contas?editar=marcos&erro=1', [1440, 390]],
  ['04-residentes-cards', 'residentes?modo=cards', [1440, 390]],
  ['04b-residentes-lista', 'residentes?modo=lista', [1440, 390]],
  ['04c-busca-17', 'residentes?q=17', [1440, 390]],
  ['05a-perfil-avaliacoes', 'perfil', [1440, 390]],
  ['05b-admissao', 'avaliacao/nova?r=joaquim', [1440, 390]],
  ['05b2-admissao-tudo-aberto', 'avaliacao/nova?r=joaquim&abrir=todas', [390]],
  ['05c-reavaliacao', 'avaliacao/nova', [1440, 390]],
  ['05d-avaliacao-salva', 'avaliacao/ver', [1440, 390]],
  ['05d2-corrigir', 'avaliacao/corrigir', [1440]],
  ['05e-perfil-cuidador', 'perfil?perfil=cuidador', [1440, 390]],
  ['05e2-avaliacao-cuidador', 'avaliacao/ver?perfil=cuidador', [390]],
  ['06-plantoes', 'plantoes', [1440, 390]],
  ['06b-plantoes-buraco', 'plantoes?erro=buraco', [1440, 390]],
  ['06c-plantoes-sobreposicao', 'plantoes?erro=sobreposicao', [1440, 390]],
  ['07-rotina-por-plantao', 'rotina', [1440, 390]],
  ['07b-rotina-sem-plantoes', 'rotina?plantoes=0', [1440, 390]],
];
(async () => {
  const b = await chromium.launch({ args: ['--lang=pt-BR'] });
  const out = path.join(dir, 'prints');
  fs.mkdirSync(out, { recursive: true });
  const errors = [], warnings = [];
  for (const [name, hash, widths] of S) {
    for (const w of widths) {
      const p = await b.newPage({ locale: 'pt-BR', viewport: { width: w, height: w > 500 ? 900 : 844 } });
      p.on('pageerror', (e) => errors.push(`${name}-${w}: ${e.message}`));
      p.on('console', (m) => { if (m.type() === 'error') errors.push(`${name}-${w} (console): ${m.text()}`); });
      await p.goto(url + hash);
      await p.waitForTimeout(400);
      const check = await p.evaluate(() => {
        const over = document.documentElement.scrollWidth - document.documentElement.clientWidth;
        const small = [];
        for (const el of document.querySelectorAll('main button, main a, main input, main select, main [role=tab], #overlay button, #overlay input, .bottom a')) {
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') continue;
          if (el.closest('.ticks')) continue;
          // links dentro de texto corrido não são alvos isolados
          if (el.tagName === 'A' && getComputedStyle(el).display === 'inline') continue;
          if (r.height < 43.5 && el.type !== 'checkbox') small.push(`${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute('aria-label') || el.value || '').trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
        }
        return { over, small };
      });
      if (check.over > 0) warnings.push(`${name}-${w}: estouro horizontal de ${check.over} px`);
      if (check.small.length) warnings.push(`${name}-${w}: alvos < 44 px: ${[...new Set(check.small)].slice(0, 6).join('; ')}`);
      await p.screenshot({ path: path.join(out, `${name}-${w}.png`), fullPage: true });
      await p.close();
    }
  }
  await b.close();
  console.log(warnings.length ? 'AVISOS:\n' + warnings.join('\n') : 'ok: sem estouro horizontal e sem alvos menores que 44 px');
  console.log(errors.length ? 'ERROS:\n' + errors.join('\n') : 'ok, sem erros de página');
})();
