import { useState, useRef } from 'react';
import { useAuth } from '../../context/useAuth';
import { API_BASE_URL } from '../../utils/constants';
import { showToast } from '../../utils/toast';

/**
 * PhotoUpload — drag-and-drop / click-to-select profile photo uploader.
 *
 * - Accepts up to `maxPhotos` images (JPEG/PNG/WebP/GIF, max 10 MB each —
 *   the same validation the backend enforces on POST /api/photos)
 * - Uploads each file to the backend, which stores it on Cloudinary and
 *   persists the URL on the profile; the slot then shows the hosted URL
 *   (previously files were inlined as Base64 into the profile JSON)
 * - Per-slot uploading state; honest error toasts (501 = photo storage
 *   not configured, nothing saved)
 * - Circular remove button on each preview (removal takes effect on
 *   profile save, like the rest of the form)
 */
const ACCEPTED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_BYTES = 10 * 1024 * 1024;

export default function PhotoUpload({ photos, onChange, maxPhotos = 3 }) {
  const { authFetch } = useAuth();
  const [dragOver, setDragOver] = useState(null); // index or 'append'
  const [uploading, setUploading] = useState(null); // slot index being uploaded
  const fileInputRefs = useRef([]);

  /** Validate locally, upload to POST /api/photos, place the hosted URL. */
  const placeFile = async (file, index) => {
    if (!ACCEPTED_TYPES.includes(file.type)) {
      showToast('Only JPEG, PNG, WebP or GIF images are allowed', 'error');
      return;
    }
    if (file.size > MAX_BYTES) {
      showToast('Image must be under 10 MB', 'error');
      return;
    }
    setUploading(index);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('index', String(index));
      const res = await authFetch(`${API_BASE_URL}/api/photos`, {
        method: 'POST',
        body: formData,
      });
      if (res.ok) {
        const data = await res.json();
        // Prefer the server's full list (it is the persisted truth);
        // fall back to placing the returned URL in this slot.
        if (Array.isArray(data.photos)) {
          const next = [...data.photos];
          while (next.length < maxPhotos) next.push('');
          onChange(next.slice(0, maxPhotos));
        } else if (data.url) {
          const next = [...photos];
          next[index] = data.url;
          onChange(next);
        }
        showToast('Photo uploaded!', 'success');
      } else if (res.status === 501) {
        showToast('Photo uploads aren’t set up yet — storage is not configured', 'error');
      } else {
        const data = await res.json().catch(() => ({}));
        showToast(data.error || 'Couldn’t upload the photo', 'error');
      }
    } catch {
      showToast('Couldn’t upload the photo — check your connection', 'error');
    } finally {
      setUploading(null);
    }
  };

  /** Handle file(s) dropped or selected for a specific slot */
  const handleFiles = (files, index) => {
    if (!files || files.length === 0 || uploading !== null) return;
    placeFile(files[0], index);
  };

  /** Remove a photo at index */
  const removePhoto = (index) => {
    const next = [...photos];
    next[index] = '';
    // Collapse empties to the end
    const filled = next.filter(Boolean);
    while (filled.length < maxPhotos) filled.push('');
    onChange(filled.slice(0, maxPhotos));
  };

  // ── Drag handlers ────────────────────────────────────────
  const onDragOver = (e, index) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(index);
  };

  const onDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(null);
  };

  const onDrop = (e, index) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOver(null);
    handleFiles(e.dataTransfer.files, index);
  };

  // ── Styles ───────────────────────────────────────────────
  const slotSize = 120;
  const slotStyle = (isDragOver) => ({
    width: slotSize,
    height: slotSize,
    borderRadius: 14,
    border: isDragOver
      ? '2px dashed var(--color-accent-warm)'
      : '2px dashed var(--color-input-border)',
    background: isDragOver
      ? 'rgba(194, 65, 12, 0.04)'
      : 'var(--color-input-bg)',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    transition: 'border-color 0.2s, background 0.2s',
    position: 'relative',
    overflow: 'hidden',
    flexShrink: 0,
  });

  return (
    <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
      {photos.map((photo, i) => (
        <div key={i}>
          {/* Hidden file input */}
          <input
            ref={(el) => (fileInputRefs.current[i] = el)}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            aria-label={`Upload profile photo ${i + 1}`}
            style={{ display: 'none' }}
            onChange={(e) => {
              handleFiles(e.target.files, i);
              e.target.value = '';
            }}
          />

          {uploading === i ? (
            /* ── Uploading slot ── */
            <div style={slotStyle(false)} aria-live="polite">
              <div className="spinner-border" style={{ width: 28, height: 28 }}></div>
              <span style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)', marginTop: 8 }}>
                Uploading…
              </span>
            </div>
          ) : photo ? (
            /* ── Filled slot: preview + remove ── */
            <div style={{ position: 'relative', width: slotSize, height: slotSize }}>
              <div
                style={{
                  width: slotSize,
                  height: slotSize,
                  borderRadius: 14,
                  overflow: 'hidden',
                  border: '2px solid var(--color-border)',
                }}
              >
                <img
                  src={photo}
                  alt={`Photo ${i + 1}`}
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              </div>
              {/* Remove button */}
              <button
                type="button"
                onClick={() => removePhoto(i)}
                style={{
                  position: 'absolute',
                  top: -6,
                  right: -6,
                  width: 26,
                  height: 26,
                  borderRadius: '50%',
                  background: '#ef4444',
                  color: '#fff',
                  border: '2px solid #fff',
                  fontSize: '0.7rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                  lineHeight: 1,
                }}
                title="Remove photo"
              >
                ✕
              </button>
              {/* Click to replace */}
              <div
                onClick={() => fileInputRefs.current[i]?.click()}
                onDragOver={(e) => onDragOver(e, i)}
                onDragLeave={onDragLeave}
                onDrop={(e) => onDrop(e, i)}
                style={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: 14,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: 'center',
                  paddingBottom: 8,
                  opacity: 0,
                  transition: 'opacity 0.2s',
                  background: 'rgba(0,0,0,0.4)',
                  color: '#fff',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                }}
                onMouseEnter={(e) => (e.currentTarget.style.opacity = 1)}
                onMouseLeave={(e) => (e.currentTarget.style.opacity = 0)}
              >
                Replace
              </div>
            </div>
          ) : (
            /* ── Empty slot: drop zone ── */
            <div
              style={slotStyle(dragOver === i)}
              onClick={() => fileInputRefs.current[i]?.click()}
              onDragOver={(e) => onDragOver(e, i)}
              onDragLeave={onDragLeave}
              onDrop={(e) => onDrop(e, i)}
            >
              <i
                className="fas fa-cloud-upload-alt"
                style={{
                  fontSize: '1.5rem',
                  color: dragOver === i
                    ? 'var(--color-accent-warm)'
                    : 'var(--color-text-light)',
                  marginBottom: 8,
                  transition: 'color 0.2s',
                }}
              />
              <span
                style={{
                  fontSize: '0.72rem',
                  color: 'var(--color-text-muted)',
                  textAlign: 'center',
                  lineHeight: 1.3,
                  padding: '0 8px',
                }}
              >
                Drop or click
              </span>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
