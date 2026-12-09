import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { shareLink } from './share';

describe('shareLink', () => {
  let writeText;

  beforeEach(() => {
    writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(window.navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    delete window.navigator.share;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('copies the link to the clipboard when the Web Share API is absent', async () => {
    const result = await shareLink({
      title: 'HobbyBuddy',
      text: 'Join me!',
      url: 'https://hobbybuddy.vercel.app/register?ref=1',
    });
    expect(result).toBe('copied');
    expect(writeText).toHaveBeenCalledWith(
      'Join me! https://hobbybuddy.vercel.app/register?ref=1',
    );
  });

  it('uses the native share sheet when navigator.share exists', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(window.navigator, 'share', { value: share, configurable: true });

    const result = await shareLink({
      title: 'HobbyBuddy',
      text: 'Join me!',
      url: 'https://hobbybuddy.vercel.app/register?ref=1',
    });
    expect(result).toBe('shared');
    expect(share).toHaveBeenCalledWith({
      title: 'HobbyBuddy',
      text: 'Join me!',
      url: 'https://hobbybuddy.vercel.app/register?ref=1',
    });
    expect(writeText).not.toHaveBeenCalled();
  });

  it('falls back to the clipboard when the user dismisses the share sheet', async () => {
    const share = vi.fn().mockRejectedValue(Object.assign(new Error('dismissed'), { name: 'AbortError' }));
    Object.defineProperty(window.navigator, 'share', { value: share, configurable: true });

    const result = await shareLink({ title: 'T', text: 'Hi', url: 'https://example.com' });
    expect(result).toBe('dismissed');
    expect(writeText).not.toHaveBeenCalled();
  });
});
