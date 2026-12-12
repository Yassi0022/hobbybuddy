import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import PhotoUpload from './PhotoUpload';

const authFetch = vi.fn();

vi.mock('../../context/useAuth', () => ({
  useAuth: () => ({ authFetch }),
}));

const showToast = vi.fn();
vi.mock('../../utils/toast', () => ({
  showToast: (...args) => showToast(...args),
}));

function pngFile(name = 'photo.png') {
  return new File(['fake-png'], name, { type: 'image/png' });
}

describe('PhotoUpload', () => {
  beforeEach(() => {
    authFetch.mockReset();
    showToast.mockReset();
  });

  it('uploads the selected file and places the hosted URL', async () => {
    authFetch.mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({
        url: 'https://res.cloudinary.com/x/photo.png',
        publicId: 'pid',
        photos: ['https://res.cloudinary.com/x/photo.png'],
      }),
    });
    const onChange = vi.fn();
    render(<PhotoUpload photos={['', '', '']} onChange={onChange} maxPhotos={3} />);

    const input = screen.getByLabelText('Upload profile photo 1');
    fireEvent.change(input, { target: { files: [pngFile()] } });

    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(authFetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/photos'),
      expect.objectContaining({ method: 'POST' }),
    );
    const body = authFetch.mock.calls[0][1].body;
    expect(body).toBeInstanceOf(FormData);
    expect(body.get('index')).toBe('0');
    expect(onChange).toHaveBeenCalledWith([
      'https://res.cloudinary.com/x/photo.png', '', '',
    ]);
    expect(showToast).toHaveBeenCalledWith('Photo uploaded!', 'success');
  });

  it('shows an honest error when photo storage is not configured (501)', async () => {
    authFetch.mockResolvedValue({
      ok: false,
      status: 501,
      json: async () => ({ error: 'not configured' }),
    });
    const onChange = vi.fn();
    render(<PhotoUpload photos={['', '', '']} onChange={onChange} maxPhotos={3} />);

    fireEvent.change(screen.getByLabelText('Upload profile photo 1'), {
      target: { files: [pngFile()] },
    });

    await waitFor(() => expect(showToast).toHaveBeenCalled());
    expect(showToast).toHaveBeenCalledWith(
      expect.stringContaining('aren’t set up yet'), 'error');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('rejects unsupported types without calling the server', async () => {
    const onChange = vi.fn();
    render(<PhotoUpload photos={['', '', '']} onChange={onChange} maxPhotos={3} />);

    const txt = new File(['hello'], 'notes.txt', { type: 'text/plain' });
    fireEvent.change(screen.getByLabelText('Upload profile photo 1'), {
      target: { files: [txt] },
    });

    await waitFor(() => expect(showToast).toHaveBeenCalled());
    expect(authFetch).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });
});
