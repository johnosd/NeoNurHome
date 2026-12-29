// Prints do protótipo do relatório do residente (019). Uso: node prints.cjs <pasta-do-prototipo>
// Gera PNGs em 1440 e 390 px e os PDFs de exemplo (impressão do Chromium, A4, retrato e paisagem).
const path = require('path');
const fs = require('fs');
const { chromium } = require('J:/NeoNurHome/frontend/node_modules/playwright');
const dir = process.argv[2];
const url = 'file:///' + path.join(dir, 'index.html').replace(/\\/g, '/') + '?shot=1#';
const S = [
  ['01-aba-relatorio', 'perfil', [1440, 390]],
  ['02-relatorios-busca', 'relatorios?q=ci', [1440, 390]],
  ['03-relatorios-residente', 'relatorios?r=cida', [1440, 390]],
  ['04-tres-blocos', 'perfil?blocos=d,m,md', [1440, 390]],
  ['05-este-mes', 'perfil?periodo=mes', [1440]],
  ['06-periodo-invalido', 'perfil?estado=invalido', [1440, 390]],
  ['07-gerando-pdf', 'perfil?estado=gerando', [1440, 390]],
  ['08-erro-pdf', 'perfil?estado=erro', [1440, 390]],
  ['09-sem-registros', 'relatorios?r=joaquim&periodo=mespassado', [1440, 390]],
  ['10-cuidador', 'perfil?perfil=cuidador', [1440, 390]],
  ['11-arquivado', 'relatorios?r=alcides&periodo=mespassado', [1440]],
  ['12-logs', 'logs', [1440]],
  ['13-pdf-7-dias', 'pdf', [1440]],
  ['14-pdf-este-mes', 'pdf?periodo=mes', [1440]],
  ['15-pdf-tres-blocos', 'pdf?blocos=d,m,md', [1440]],
  ['16-plantao', 'perfil?periodo=plantao', [1440, 390]],
  ['17-pdf-plantao', 'pdf?periodo=plantao', [1440]],
  ['18-busca-prontuario', 'relatorios?q=17', [1440, 390]],
];
const PDFS = [
  ['relatorio-ficticio-7-dias', 'pdf'],
  ['relatorio-ficticio-este-mes', 'pdf?periodo=mes'],
  ['relatorio-ficticio-tres-blocos', 'pdf?blocos=d,m,md'],
  ['relatorio-ficticio-arquivado', 'pdf?r=alcides&periodo=mespassado'],
  ['relatorio-ficticio-plantao', 'pdf?periodo=plantao'],
];
(async () => {
  const b = await chromium.launch({ args: ['--lang=pt-BR'] });
  const out = path.join(dir, 'prints');
  fs.mkdirSync(out, { recursive: true });
  const errors = [];
  const open = async (hash, w) => {
    const p = await b.newPage({ locale: 'pt-BR', viewport: { width: w, height: w > 500 ? 900 : 844 } });
    p.on('pageerror', (e) => errors.push(hash + ': ' + e.message));
    await p.goto(url + hash);
    await p.waitForTimeout(500);
    return p;
  };
  for (const [name, hash, widths] of S) {
    for (const w of widths) {
      const p = await open(hash, w);
      await p.screenshot({ path: path.join(out, `${name}-${w}.png`), fullPage: true });
      await p.close();
    }
  }
  for (const [name, hash] of PDFS) {
    const p = await open(hash, 1440);
    const pages = await p.$$eval('.sheet', (s) => s.map((x) => x.classList.contains('land') ? 'L' : 'P').join(''));
    await p.pdf({ path: path.join(dir, name + '.pdf'), preferCSSPageSize: true, printBackground: true });
    console.log(name, pages.length, 'folhas', pages);
    await p.close();
  }
  await b.close();
  console.log(errors.length ? 'ERROS:\n' + errors.join('\n') : 'ok, sem erros de página');
})();
