// 002-deploy-landing: paridade do vínculo de aceite com backend/app/release_gate.py.
import { expect, it } from 'vitest';
import {
  approvalMatchesSite,
  siteDigest,
} from '../../scripts/approval-binding';

const VECTOR = { b: [1, null, true], a: 'ção' };
const VECTOR_DIGEST =
  '201c5be5e50f8900e2786ff1f429199fb83f1a4ed06052729874bf089c11d51f';

it('hashes the canonical site exactly like the Python gate', () => {
  expect(siteDigest(VECTOR)).toBe(VECTOR_DIGEST);
  expect(siteDigest({ a: 'ção', b: [1, null, true] })).toBe(
    VECTOR_DIGEST,
  );
});

it('accepts only an approval bound to the same content, including CRLF files', () => {
  const line = `site-sha256: ${VECTOR_DIGEST}`;
  expect(approvalMatchesSite(`Conferência\r\n${line}\r\n`, VECTOR)).toBe(true);
  expect(approvalMatchesSite('Sem vínculo', VECTOR)).toBe(false);
  expect(approvalMatchesSite(line, { ...VECTOR, a: 'outro' })).toBe(false);
});
