const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const value = (flag) => args[args.indexOf(flag) + 1];
const slug = args.includes('--slug') ? value('--slug') : '';
const write = args.includes('--write');
const pathsIndex = args.indexOf('--paths');
const lockPath = path.join(root, '.sdd', 'specs', slug, 'contract-tests.lock');

function fail(message) { throw new Error(message); }
function resolveFile(relative) {
  const absolute = path.resolve(root, relative);
  const checked = path.relative(root, absolute);
  if (!checked || checked === '..' || checked.startsWith(`..${path.sep}`) || path.isAbsolute(checked)) {
    fail(`Caminho fora do repositório: ${relative}`);
  }
  if (!fs.statSync(absolute).isFile()) fail(`Arquivo inválido: ${relative}`);
  return absolute;
}
function hash(relative) {
  const bytes = fs.readFileSync(resolveFile(relative));
  // O CI confere o arquivo em LF (.gitattributes): um hash tirado de CRLF só falharia lá.
  if (bytes.includes('\r\n')) fail(`Fim de linha CRLF em arquivo de contrato (converta para LF): ${relative}`);
  return crypto.createHash('sha256').update(bytes).digest('hex');
}
function runnerFor(files) {
  if (files.length && files.every((f) => f.startsWith('backend/tests/') && /\.py$/.test(f))) return 'pytest';
  return 'vitest';
}
// Adaptador pytest (feature 002): contratos Python em backend/tests/, coletados pelo runner real.
function collectPytest(files) {
  const tests = files.filter((f) => /(^|\/)test_[^/]+\.py$/.test(f));
  if (!tests.length) fail('Este adaptador exige contratos pytest test_*.py em backend/tests/.');
  for (const f of tests) {
    const text = fs.readFileSync(resolveFile(f), 'utf8');
    if (/pytest\s*\.\s*(?:mark\s*\.\s*(?:skip|skipif|xfail)\b|skip\s*\(|xfail\s*\(|importorskip\b)/.test(text)) {
      fail(`Modificador de contrato não permitido: ${f}`);
    }
  }
  const before = files.map(hash);
  const python = path.join(root, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  const run = spawnSync(python, ['-m', 'pytest', '--collect-only', '-q', '-p', 'no:cacheprovider', ...tests], {
    cwd: root, encoding: 'utf8', timeout: 60000, windowsHide: true,
  });
  if (run.error || run.status !== 0) fail(`Falha ao coletar pytest: ${run.error?.message || run.stdout || run.stderr}`);
  if (files.some((f, i) => hash(f) !== before[i])) fail('A coleta alterou um arquivo de contrato.');
  const listed = run.stdout.split(/\r?\n/).filter((line) => line.includes('::')).map((line) => line.trim().split('::').slice(1).join('::'));
  if (listed.length < 1 || listed.length > 5) fail('Exige entre 1 e 5 casos coletados.');
  if (listed.some((name) => !/fr_?\d{3}|us\d|constitution/i.test(name))) fail('Caso sem origem rastreável.');
  const names = [...listed].sort();
  if (new Set(names).size !== names.length) fail('Nomes de contrato duplicados.');
  return names;
}
function collectTests(files, runner = runnerFor(files)) {
  if (runner === 'pytest') return collectPytest(files);
  const tests = files.filter((f) => /\.test\.tsx?$/.test(f));
  if (!tests.length || tests.some((f) => !f.startsWith('frontend/tests/'))) {
    fail('Este adaptador exige contratos Vitest em frontend/tests/.');
  }
  for (const f of tests) {
    const text = fs.readFileSync(resolveFile(f), 'utf8');
    if (/\b(?:it|test|describe)\s*\.\s*(?:skip|only|todo|each|skipIf|runIf)\b/.test(text)) {
      fail(`Modificador de contrato não permitido: ${f}`);
    }
  }
  const before = files.map(hash);
  const frontend = path.join(root, 'frontend');
  // --json deve ser o último argumento: um caminho após a flag vira arquivo de saída.
  const run = spawnSync(process.execPath, [
    path.join(frontend, 'node_modules', 'vitest', 'vitest.mjs'),
    'list', ...tests.map((f) => f.slice('frontend/'.length)), '--json',
  ], { cwd: frontend, encoding: 'utf8', timeout: 30000, windowsHide: true });
  if (run.error || run.status !== 0) fail(`Falha ao coletar Vitest: ${run.error?.message || run.stderr}`);
  if (files.some((f, i) => hash(f) !== before[i])) fail('A coleta alterou um arquivo de contrato.');
  const listed = JSON.parse(run.stdout);
  if (!Array.isArray(listed) || listed.length < 1 || listed.length > 5) fail('Exige entre 1 e 5 casos coletados.');
  if (listed.some((t) => !/FR-\d{3}|US\d|Constitution/.test(t.name))) fail('Caso sem origem rastreável.');
  const names = listed.map((t) => t.name).sort();
  if (new Set(names).size !== names.length) fail('Nomes de contrato duplicados.');
  return names;
}

try {
  if (!/^\d{3}-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) fail('Slug inválido.');
  if (write) {
    if (fs.existsSync(lockPath)) fail('Trava existente; não sobrescrever sem revisão do planejamento.');
    if (pathsIndex < 0) fail('Informe --paths.');
    const files = [...new Set(args.slice(pathsIndex + 1).map((p) => p.replaceAll('\\', '/')))];
    files.forEach(resolveFile);
    const runner = runnerFor(files);
    const cases = collectTests(files, runner);
    const lock = { version: 1, runner, cases, files: files.map((file) => ({ path: file, sha256: hash(file) })) };
    fs.writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`, { flag: 'wx' });
    console.log(`Trava criada: ${cases.length}/5 casos; ${files.length} arquivos.`);
  } else {
    const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    if (lock.version !== 1 || !['vitest', 'pytest'].includes(lock.runner)) fail('Formato de trava não suportado.');
    for (const file of lock.files) if (hash(file.path) !== file.sha256) fail(`SHA256 divergente: ${file.path}`);
    const cases = collectTests(lock.files.map((f) => f.path), lock.runner);
    if (JSON.stringify(cases) !== JSON.stringify(lock.cases)) fail('Casos coletados divergem da trava.');
    console.log(`Trava íntegra: ${cases.length}/5 casos; ${lock.files.length} arquivos.`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
