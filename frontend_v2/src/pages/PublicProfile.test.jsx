import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import PublicProfile from './PublicProfile';

describe('PublicProfile', () => {
  beforeEach(() => { vi.restoreAllMocks(); });

  it('shows privacy-safe profile with verified badge and quiz CTA', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({
      ok: true,
      json: async () => ({
        slug: 'alice-abc123', firstName: 'Alice', city: 'Palermo',
        hobbies: ['Music 🎵'], vibe: 'The Explorer', tagline: null, emailVerified: true,
      }),
    })));
    render(
      <MemoryRouter initialEntries={['/p/alice-abc123']}>
        <Routes><Route path="/p/:slug" element={<PublicProfile />} /></Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText('Alice')).toBeInTheDocument();
    expect(screen.getByLabelText('Email verificata')).toBeInTheDocument();
    expect(screen.getByText(/Fai il quiz gratis/)).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/@/);
  });

  it('shows warm missing state when not opted in', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({}) })));
    render(
      <MemoryRouter initialEntries={['/p/nobody']}>
        <Routes><Route path="/p/:slug" element={<PublicProfile />} /></Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText(/non è pubblico/)).toBeInTheDocument();
  });
});
