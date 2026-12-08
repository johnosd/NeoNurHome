import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COUNTED, isFilled, visibleFilled } from '../../src/features/residents/completion';
import type { ResidentData } from '../../src/features/residents/types';

// Espelho da regra do servidor (008): os mesmos casos de backend/tests/fixtures/completion_cases_008.json.

interface Case {
  name: string;
  data: ResidentData;
  hasPhoto: boolean;
  hidden: string[];
  expected: { percent: number; sections: Record<string, [number, number]> };
}

const cases = JSON.parse(
  readFileSync(resolve(__dirname, '../../../backend/tests/fixtures/completion_cases_008.json'), 'utf8'),
) as Case[];

describe('percentual de preenchimento: espelho da tela', () => {
  it.each(cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    const all = Object.values(COUNTED).flat();
    const filled = all.filter((item) => isFilled(item, c.data, c.hasPhoto)).length;
    expect(Math.floor((200 * filled + 25) / 50)).toBe(c.expected.percent);
    const visible = visibleFilled(c.data, c.hasPhoto, new Set(c.hidden));
    for (const [section, [sectionFilled, hiddenFilled]] of Object.entries(c.expected.sections)) {
      expect(visible[section as keyof typeof visible] + hiddenFilled).toBe(sectionFilled);
    }
  });
});
