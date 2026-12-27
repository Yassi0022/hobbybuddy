import { describe, it, expect, vi, beforeEach } from 'vitest';
import { captureSrc, trackFunnel } from './funnel';

describe('funnel src channel', () => {
  beforeEach(() => {
    sessionStorage.clear();
    window.history.pushState({}, '', '/');
    vi.restoreAllMocks();
  });

  it('captures a valid ?src= slug and keeps it for the session', () => {
    window.history.pushState({}, '', '/?src=qr-unipa');
    expect(captureSrc()).toBe('qr-unipa');
    window.history.pushState({}, '', '/quiz');
    expect(captureSrc()).toBe('qr-unipa');
  });

  it('rejects crafted src values', () => {
    window.history.pushState({}, '', '/?src=evil%20src%26token%3Dabc');
    expect(captureSrc()).toBeNull();
  });

  it('sends event, path and src — never the query string', () => {
    window.history.pushState({}, '', '/events/42?src=whatsapp&ref=secret');
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchMock);
    trackFunnel('share_click');
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.event).toBe('share_click');
    expect(body.path).toBe('/events/42');
    expect(body.src).toBe('whatsapp');
    expect(JSON.stringify(body)).not.toContain('secret');
  });
});
