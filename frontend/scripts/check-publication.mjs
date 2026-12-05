import { readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { getMediaPaths, getPublicationIssues, isPublicationCandidate } from '../src/features/landing/publication.ts';
import { approvalMatchesSite } from './approval-binding.ts';

function inside(root, candidate) {
  const rel = relative(realpathSync(root), realpathSync(candidate));
  return rel !== '' && !isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${process.platform === 'win32' ? '\\' : '/'}`);
}

try {
  const config = resolve(process.argv[2] ?? '../content/belotti.production.json');
  const assets = resolve(process.argv[3] ?? 'dist');
  const candidate = JSON.parse(readFileSync(config, 'utf8'));
  if (!isPublicationCandidate(candidate)) throw new Error('invalid-configuration');
  const issues = getPublicationIssues(candidate);
  if (!issues.length) {
    if (inside(assets, config)) issues.push('unsafe-configuration-location');
    for (const url of getMediaPaths(candidate)) {
      const file = resolve(assets, url.slice(1));
      if (!inside(assets, file) || !statSync(file).isFile()) issues.push('missing-public-media');
    }
    const approval = resolve(dirname(config), candidate.approval.reference);
    if (!inside(dirname(config), approval) || inside(assets, approval)
      || !approvalMatchesSite(readFileSync(approval, 'utf8'), candidate.site)) issues.push('content-not-approved');
  }
  if (issues.length) throw new Error([...new Set(issues)].join(', '));
  console.log('Configuração apta às verificações automáticas; conferir aprovação humana antes de publicar.');
} catch (error) {
  const safe = error instanceof Error && /^[a-z-]+(?:, [a-z-]+)*$/.test(error.message)
    ? error.message : 'invalid-configuration-or-files';
  console.error(`Publicação bloqueada: ${safe}`);
  process.exitCode = 1;
}
