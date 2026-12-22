// Prints do protótipo de materiais (018). Uso: node prints.cjs <pasta-do-prototipo>
const path = require('path');
const { chromium } = require('J:/NeoNurHome/frontend/node_modules/playwright');
const dir = process.argv[2];
const url = 'file:///' + path.join(dir, 'index.html').replace(/\\/g, '/') + '?shot=1#';
const S = [
  ['01-aba-materiais', 'perfil?aba=materiais', [1440, 390]],
  ['02-aba-materiais-cuidador', 'perfil?perfil=cuidador&aba=materiais', [1440, 390]],
  ['03-registrar-pelo-perfil', 'perfil?perfil=cuidador&aba=materiais&dlg=uso', [1440, 390]],
  ['04-registrar-pela-rotina', 'rotina?perfil=cuidador&dlg=usorotina', [1440, 390]],
  ['05-corrigir-ou-anular', 'perfil?aba=materiais&dlg=corrigir', [1440, 390]],
  ['06-fechamento-do-mes', 'materiais', [1440, 390]],
  ['07-dia-do-fechamento', 'materiais?dlg=dia&d=12', [1440, 390]],
  ['08-cadastro-de-materiais', 'materiais/cadastro', [1440, 390]],
  ['09-cadastrar-material', 'materiais/cadastro?dlg=material', [1440, 390]],
  ['10-editar-material', 'materiais/cadastro?dlg=material&i=i2', [1440, 390]],
];
(async () => {
  const b = await chromium.launch();
  const out = path.join(dir, 'prints');
  require('fs').mkdirSync(out, { recursive: true });
  const errors = [];
  for (const [name, hash, widths] of S) {
    for (const w of widths) {
      const p = await b.newPage({ viewport: { width: w, height: w > 500 ? 900 : 844 } });
      p.on('pageerror', (e) => errors.push(name + ': ' + e.message));
      await p.goto(url + hash);
      await p.waitForTimeout(300);
      const dlg = await p.$('dialog[open]');
      // a lista de materiais no celular sai só na janela: a bolinha "+" é fixa
      const fixed = name.startsWith('08-') && w < 500;
      await p.screenshot({ path: path.join(out, `${name}-${w}.png`), fullPage: !dlg && !fixed });
      await p.close();
    }
  }
  await b.close();
  console.log(errors.length ? 'ERROS:\n' + errors.join('\n') : 'ok, sem erros de página');
})();
