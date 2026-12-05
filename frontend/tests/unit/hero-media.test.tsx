import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  HeroMedia,
  ImageWithFallback,
} from '../../src/features/landing/HeroMedia';
import { approvedSiteFixture } from '../contracts/fixtures/001-landing';

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('keeps poster and contact-independent fallback on video or image error', () => {
  const { container } = render(
    <HeroMedia
      hero={approvedSiteFixture().hero}
      preview={false}
      symbol="/brand/symbol.png"
    />,
  );
  fireEvent.error(container.querySelector('video') as HTMLVideoElement);
  expect(screen.getByText(/Vídeo indisponível/)).toBeTruthy();
  expect(screen.getByAltText('Imagem sintética da apresentação')).toBeTruthy();
  expect(container.querySelector('video')).toBeNull();
  fireEvent.error(screen.getByAltText('Imagem sintética da apresentação'));
  expect(screen.getByText('Conheça a nossa casa.')).toBeTruthy();
});

it('respects reduced motion initially and cleans media listeners', () => {
  const remove = vi.fn();
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('reduced-motion'),
    addEventListener: vi.fn(),
    removeEventListener: remove,
  }));
  const { container, unmount } = render(
    <HeroMedia
      hero={approvedSiteFixture().hero}
      preview={false}
      symbol="/brand/symbol.png"
    />,
  );
  expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  expect(container.querySelector('video')?.preload).toBe('none');
  expect(screen.getByRole('button', { name: 'Reproduzir vídeo' })).toBeTruthy();
  unmount();
  expect(remove).toHaveBeenCalledTimes(2);
});

it('provides a pause control synchronized with media events', () => {
  const { container } = render(
    <HeroMedia
      hero={approvedSiteFixture().hero}
      preview={false}
      symbol="/brand/symbol.png"
    />,
  );
  const video = container.querySelector('video') as HTMLVideoElement;
  Object.defineProperty(video, 'paused', { value: false });
  fireEvent.play(video);
  fireEvent.click(screen.getByRole('button', { name: 'Pausar vídeo' }));
  expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();
  fireEvent.pause(video);
  expect(screen.getByRole('button', { name: 'Reproduzir vídeo' })).toBeTruthy();
});

it('does not expose technical file names when an institutional photo fails', () => {
  render(
    <ImageWithFallback
      image={{ src: '/media/private-looking-name.jpg', alt: 'Ambiente' }}
      label="Os ambientes"
    />,
  );
  fireEvent.error(screen.getByAltText('Ambiente'));
  expect(screen.getByText('Imagem institucional em preparação')).toBeTruthy();
  expect(screen.queryByText(/private-looking/)).toBeNull();
});
