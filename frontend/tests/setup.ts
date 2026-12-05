import { vi } from 'vitest';

// jsdom has no media engine. Fake only browser collaborators; real media is tested in E2E.
vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
