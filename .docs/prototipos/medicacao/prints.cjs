// Gera prints do protótipo de medicação. Uso: node shots.cjs <pasta-do-prototipo>
const path = require('path');
const { chromium } = require('J:/NeoNurHome/frontend/node_modules/playwright');
const dir = process.argv[2];
const url = 'file:///' + path.join(dir, 'index.html').replace(/\\/g, '/') + '?shot=1#';
const S = [
  ['01-aba-medicamentos', 'perfil?aba=medicamentos', [1440, 390]],
  ['02-aba-cuidador', 'perfil?perfil=cuidador&aba=medicamentos', [1440, 390]],
  ['03-se-necessario-aberto', 'perfil?aba=medicamentos&aberto=m5', [1440, 390]],
  ['04-substituido', 'perfil?aba=medicamentos&aberto=m0', [390]],
  ['05-cadastrar-horarios', 'med/novo', [1440, 390]],
  ['06-cadastrar-se-necessario', 'med/novo?modo=prn', [1440, 390]],
  ['07-trocar-dose', 'med/trocar/m1', [1440, 390]],
  ['08-adicionar-receita', 'perfil?aba=medicamentos&dlg=receita', [1440, 390]],
  ['09-ver-receita', 'perfil?aba=medicamentos&dlg=verreceita&r=r2', [390]],
  ['10-rotina-cuidador', 'rotina?perfil=cuidador', [1440, 390]],
  ['11-rotina-dose-bloqueada', 'rotina?perfil=cuidador&aberto=x1@09:00', [390]],
  ['12-registrar-dose', 'rotina?perfil=cuidador&dlg=dose&m=m1&t=08:00', [1440, 390]],
  ['13-registrar-dose-sos', 'perfil?perfil=cuidador&aba=medicamentos&dlg=sos', [390]],
  ['14-grade-do-mes', 'grade', [1440, 390]],
  ['15-agendamento-desativado', 'perfil?aba=medicamentos&aberto=m8', [1440, 390]],
  ['16-cadastrar-agendamento-desativado', 'med/editar/m8', [1440, 390]],
];
(async () => {
  const b = await chromium.launch();
  const out = path.join(dir, 'prints');
  require('fs').mkdirSync(out, { recursive: true });
  const errors = [];
  for (const [name, hash, widths] of S) {
    for (const w of widths) {
      const p = await b.newPage({ viewport: { width: w, height: w > 500 ? 900 : 844 } });
      p.on('pageerror', e => errors.push(name + ': ' + e.message));
      await p.goto(url + hash);
      await p.waitForTimeout(300);
      const dlg = await p.$('dialog[open]');
      await p.screenshot({ path: path.join(out, `${name}-${w}.png`), fullPage: !dlg });
      await p.close();
    }
  }
  await b.close();
  console.log(errors.length ? 'ERROS:\n' + errors.join('\n') : 'ok, sem erros de página');
})();
