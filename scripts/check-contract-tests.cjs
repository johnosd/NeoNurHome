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
  return crypto.createHash('sha256').update(fs.readFileSync(resolveFile(relative))).digest('hex');
}
function collectTests(files) {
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
    const cases = collectTests(files);
    const lock = { version: 1, runner: 'vitest', cases, files: files.map((file) => ({ path: file, sha256: hash(file) })) };
    fs.writeFileSync(lockPath, `${JSON.stringify(lock, null, 2)}\n`, { flag: 'wx' });
    console.log(`Trava criada: ${cases.length}/5 casos; ${files.length} arquivos.`);
  } else {
    const lock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    if (lock.version !== 1 || lock.runner !== 'vitest') fail('Formato de trava não suportado.');
    for (const file of lock.files) if (hash(file.path) !== file.sha256) fail(`SHA256 divergente: ${file.path}`);
    const cases = collectTests(lock.files.map((f) => f.path));
    if (JSON.stringify(cases) !== JSON.stringify(lock.cases)) fail('Casos coletados divergem da trava.');
    console.log(`Trava íntegra: ${cases.length}/5 casos; ${lock.files.length} arquivos.`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
