import { expect, it } from 'vitest';
import { aboutBlocks } from '../../src/features/landing/aboutBlocks';

it('splits on blank lines (LF or CRLF), trims and drops empty blocks', () => {
  expect(aboutBlocks('a\n\nb\r\n\r\nc')).toEqual(['a', 'b', 'c']);
  expect(aboutBlocks('  a  \n\n\n\n  b ')).toEqual(['a', 'b']);
});

it('keeps a single line break inside the same block', () => {
  expect(aboutBlocks('uma linha\ncom quebra simples')).toEqual([
    'uma linha\ncom quebra simples',
  ]);
});

it('returns no blocks for an empty or blank text', () => {
  expect(aboutBlocks('')).toEqual([]);
  expect(aboutBlocks('\n\n')).toEqual([]);
});
