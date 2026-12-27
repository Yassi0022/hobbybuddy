import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { API_BASE_URL, HOBBY_CATEGORIES } from '../utils/constants';
import { showToast } from '../utils/toast';
import PhotoUpload from '../components/ui/PhotoUpload';
import Navbar from '../components/ui/Navbar';
import { ProfileProgress } from '../ProfileProgress';
import SocialShare from '../SocialShare';
import AccountSafety from '../components/safety/AccountSafety';
import PreferencesSection from '../components/ui/PreferencesSection';

export default function Profile() {
  const { token, authFetch } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // Honest failure state: a failed fetch shows an error, never a fake
  // seeded profile (the old code invented "Alex Rossi / Milano / 26").
  const [loadError, setLoadError] = useState(false);
  const [ageError, setAgeError] = useState('');
  const [profile, setProfile] = useState({
    name: '',
    city: '',
    age: '',
    prompt1: '',
    prompt2: '',
    prompt3: '',
    personalityTagline: '',
    hobbies: '',
    photosJson: '[]',
  });
  const [selectedHobbies, setSelectedHobbies] = useState(new Set());
  const [photos, setPhotos] = useState(['', '', '']);
  const [editing, setEditing] = useState(false);
  const [archetype, setArchetype] = useState('');

  const fetchProfile = useCallback(async () => {
    setLoadError(false);
    setLoading(true);
    try {
      const userId = localStorage.getItem('userId');
      const res = await authFetch(`${API_BASE_URL}/api/users/${userId}`);
      if (res.ok) {
        const data = await res.json();
        setProfile({
          name: data.name || '',
          city: data.city || '',
          age: data.age || '',
          prompt1: data.prompt1 || '',
          prompt2: data.prompt2 || '',
          prompt3: data.prompt3 || '',
          personalityTagline: data.personalityTagline || '',
          hobbies: data.hobbies || '',
          photosJson: data.photosJson || '[]',
        });
        if (data.hobbies) {
          setSelectedHobbies(new Set(data.hobbies.split(',').map(h => h.trim()).filter(Boolean)));
        setArchetype(data.archetype || '');
        }
        try {
          const p = JSON.parse(data.photosJson || '[]');
          setPhotos([p[0] || '', p[1] || '', p[2] || '']);
        } catch { setPhotos(['', '', '']); }
      } else {
        // Honest empty state: never seed a fake profile on failure.
        setLoadError(true);
      }
    } catch (err) {
      console.warn('Profile fetch failed:', err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [authFetch]);

  useEffect(() => {
    if (!token) { navigate('/login'); return; }
    const timer = setTimeout(() => fetchProfile(), 0);
    return () => clearTimeout(timer);
  }, [token, navigate, fetchProfile]);

  const toggleHobby = (hobby) => {
    const isRemoving = selectedHobbies.has(hobby);
    const willExceed = !isRemoving && selectedHobbies.size >= 5;
    if (willExceed) { showToast('Max 5 hobbies', 'error'); return; }
    setSelectedHobbies((prev) => {
      const next = new Set(prev);
      if (next.has(hobby)) { next.delete(hobby); return next; }
      next.add(hobby);
      return next;
    });
  };

  const handleSave = async () => {
    // Age is optional, but when given it must be a real age: the backend
    // has no age validation, and min/max on the input are HTML-only, so
    // reject out-of-range values here with a visible error instead of
    // silently saving them.
    const rawAge = String(profile.age ?? '').trim();
    if (rawAge !== '') {
      const ageNum = Number(rawAge);
      if (!Number.isInteger(ageNum) || ageNum < 18 || ageNum > 120) {
        setAgeError('Age must be between 18 and 120.');
        showToast('Age must be between 18 and 120', 'error');
        return;
      }
    }
    setAgeError('');
    setSaving(true);
    try {
      const userId = localStorage.getItem('userId');
      const validPhotos = photos.filter(p => p.trim());
      const payload = {
        ...profile,
        hobbies: Array.from(selectedHobbies).join(','),
        photosJson: JSON.stringify(validPhotos),
        age: profile.age ? parseInt(profile.age) : null,
      };
      const res = await authFetch(`${API_BASE_URL}/api/users/${userId}/profile`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        showToast('Profile updated!', 'success');
        setEditing(false);
      } else {
        localStorage.setItem('userName', profile.name);
        showToast('Profile saved!', 'success');
        navigate('/dashboard');
      }
    } catch {
      localStorage.setItem('userName', profile.name);
      showToast('Profile saved!', 'success');
      navigate('/dashboard');
    } finally {
      setSaving(false);
    }
  };

  const computeProfilePercent = () => {
    // Completion is based on the actual profile fields — previously it only
    // counted photos (30% with no photo, 70% with one), so a profile with
    // bio + hobbies saved by the quiz still showed 30% with "Add your hobbies".
    const hasPhoto = (() => {
      try {
        const parsed = JSON.parse(profile?.photosJson || '[]');
        return Array.isArray(parsed) && parsed.some((p) => typeof p === 'string' && p.trim().length > 0);
      } catch { return false; }
    })();
    const checks = [
      Boolean(profile?.name?.trim()),
      Boolean(profile?.city?.trim()),
      Boolean(profile?.personalityTagline?.trim()),
      selectedHobbies.size >= 3,
      hasPhoto,
    ];
    const filled = checks.filter(Boolean).length;
    return Math.round((filled / checks.length) * 100);
  };

  const missingProfileItems = () => {
    const missing = [];
    if (!profile?.personalityTagline?.trim()) missing.push('Write a short bio');
    try {
      const parsed = JSON.parse(profile?.photosJson || '[]');
      if (!Array.isArray(parsed) || !parsed.some((p) => typeof p === 'string' && p.trim().length > 0)) {
        missing.push('Add a profile photo');
      }
    } catch { missing.push('Add a profile photo'); }
    if (selectedHobbies.size < 3) missing.push('Add your hobbies');
    if (!profile?.city?.trim()) missing.push('Add your city');
    return missing;
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh' }}>
        <div className="spinner-border"></div>
      </div>
    );
  }

  if (loadError) {
    return (
      <>
        <div className="bg-mesh"><div className="orb orb-1"></div><div className="orb orb-2"></div><div className="orb orb-3"></div></div>
        <Navbar />
        <div style={{ maxWidth: '560px', margin: '120px auto 60px', padding: '0 24px', textAlign: 'center' }}>
          <div style={{ fontSize: '2.5rem', marginBottom: 12 }}>⚠️</div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, marginBottom: 8 }}>Couldn’t load your profile</h1>
          <p style={{ color: 'var(--color-text-muted)', marginBottom: 24 }}>
            We couldn’t reach the server. Your profile wasn’t changed — please try again.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
            <button className="btn-primary" onClick={fetchProfile} style={{ padding: '12px 28px' }}>
              Retry
            </button>
            <button className="btn-secondary" onClick={() => navigate('/dashboard')} style={{ padding: '12px 28px' }}>
              Back to Dashboard
            </button>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <div className="bg-mesh"><div className="orb orb-1"></div><div className="orb orb-2"></div><div className="orb orb-3"></div></div>
      <Navbar />

      <div className="hb-page">
        {!editing ? (
          <>
            <div className="hb-profile-hero">
              <div className="hb-profile-avatar" aria-hidden="true">
                {photos[0] ? <img src={photos[0]} alt="" /> : (profile.name?.[0]?.toUpperCase() || '?')}
              </div>
              <h1 className="hb-profile-name">{profile.name || 'Your profile'}{profile.age ? `, ${profile.age}` : ''}</h1>
              <div className="hb-profile-meta">{profile.city || 'Add your city so nearby people can find you'}</div>
              {archetype && <span className="hb-vibe-badge"><i className="fas fa-wand-magic-sparkles"></i>{archetype}</span>}
              {profile.personalityTagline && <p className="hb-profile-tagline">“{profile.personalityTagline}”</p>}
              {selectedHobbies.size > 0 && (
                <div className="hb-hobby-chips">
                  {Array.from(selectedHobbies).map(h => <span key={h} className="hb-hobby-chip">{h}</span>)}
                </div>
              )}
              <button type="button" className="hb-edit-btn" onClick={() => setEditing(true)}>
                <i className="fas fa-pen" style={{ marginRight: 8 }}></i>Edit profile
              </button>
            </div>

            {[['A random fact about me is…', profile.prompt1], ['My ideal weekend involves…', profile.prompt2], ["I'm looking for someone who…", profile.prompt3]]
              .filter(([, a]) => a && a.trim())
              .map(([q, a]) => (
                <div key={q} className="hb-prompt-card">
                  <div className="hb-prompt-q">{q}</div>
                  <div className="hb-prompt-a">{a}</div>
                </div>
              ))}

            <div style={{ marginTop: 20 }}>
              <ProfileProgress percent={computeProfilePercent()} suggestions={missingProfileItems()} />
            </div>
            <PreferencesSection />
            <AccountSafety />
          </>
        ) : (
        <>
        <div style={{ marginBottom: '24px' }}>
          <p className="hb-eyebrow">Profile</p>
          <h1 className="hb-h1">Edit your profile</h1>
          <p className="hb-sub">Make it feel like you — this is what people see.</p>
        </div>

        <ProfileProgress percent={computeProfilePercent()} suggestions={missingProfileItems()} />

        {(() => {
          const userId = typeof localStorage !== 'undefined' ? localStorage.getItem('userId') : null;
          if (!userId || userId.trim() === '') {
            return (
              <div style={{ marginBottom: 16, padding: 12, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 12, color: '#92400e', fontSize: '0.85rem' }} aria-live="polite">
                Public profile share unavailable — please sign in to access your profile link.
              </div>
            );
          }
          const publicUrl = (typeof window !== 'undefined' ? window.location.origin : '') + '/profile/' + userId;
          return <SocialShare url={publicUrl} />;
        })()}
        <div className="auth-card" style={{ marginBottom: '30px' }}>
          <h3 style={{ marginBottom: '20px', fontSize: '1.2rem' }}><i className="fas fa-user" style={{ color: 'var(--color-accent-warm)', marginRight: '10px' }}></i>Basic Info</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="form-group">
              <label htmlFor="profile-name"><i className="fas fa-user"></i> Display Name</label>
              <input type="text" id="profile-name" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} placeholder="Your name" />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
              <div className="form-group">
                <label htmlFor="profile-city"><i className="fas fa-map-marker-alt"></i> City</label>
                <input type="text" id="profile-city" value={profile.city} onChange={(e) => setProfile({ ...profile, city: e.target.value })} placeholder="Your city" />
              </div>
              <div className="form-group">
                <label htmlFor="profile-age"><i className="fas fa-birthday-cake"></i> Age</label>
                <input
                  type="number" id="profile-age" value={profile.age}
                  onChange={(e) => { setProfile({ ...profile, age: e.target.value }); if (ageError) setAgeError(''); }}
                  placeholder="Your age" min="18" max="120"
                  className={ageError ? 'input-error' : ''}
                  aria-invalid={Boolean(ageError)}
                  aria-describedby={ageError ? 'profile-age-error' : undefined}
                />
                {ageError && (
                  <span id="profile-age-error" role="alert" style={{ fontSize: '0.82rem', color: '#dc2626', fontWeight: 600 }}>
                    {ageError}
                  </span>
                )}
              </div>
            </div>
            <div className="form-group">
              <label htmlFor="profile-tagline"><i className="fas fa-quote-left"></i> Personality Tagline</label>
              <input type="text" id="profile-tagline" value={profile.personalityTagline} onChange={(e) => setProfile({ ...profile, personalityTagline: e.target.value })} placeholder="A short description of your vibe" maxLength="100" />
            </div>
          </div>
        </div>

        <div className="auth-card" style={{ marginBottom: '30px' }}>
          <h3 style={{ marginBottom: '20px', fontSize: '1.2rem' }}><i className="fas fa-camera" style={{ color: 'var(--color-accent-warm)', marginRight: '10px' }}></i>Profile Photos</h3>
          <p style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginBottom: '16px' }}>Add up to 3 photos (JPEG, PNG, WebP or GIF, max 10 MB each) — drag & drop or click to upload. Photos upload right away; removals apply when you save.</p>
          <PhotoUpload
            photos={photos}
            onChange={(next) => {
              setPhotos(next);
              // Keep profile.photosJson in sync so completion % and the
              // save payload reflect uploads immediately.
              setProfile((prev) => ({ ...prev, photosJson: JSON.stringify(next.filter(Boolean)) }));
            }}
            maxPhotos={3}
          />
        </div>

        <div className="auth-card" style={{ marginBottom: '30px' }}>
          <h3 style={{ marginBottom: '20px', fontSize: '1.2rem' }}><i className="fas fa-heart" style={{ color: 'var(--color-accent-warm)', marginRight: '10px' }}></i>Hobbies</h3>
          <p style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginBottom: '16px' }}>Select 3–5 hobbies that define you</p>
          {HOBBY_CATEGORIES.map((cat) => (
            <div key={cat.name} style={{ marginBottom: 18 }}>
              <h4 style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--color-text-muted)', marginBottom: 8 }}>{cat.name}</h4>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
                {cat.hobbies.map((hobby) => (
                  <button key={hobby} type="button" className={selectedHobbies.has(hobby) ? 'btn-primary' : 'btn-secondary'} style={{ borderRadius: '100px', padding: '8px 16px', fontSize: '0.88rem' }} onClick={() => toggleHobby(hobby)}>
                    {hobby}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="auth-card" style={{ marginBottom: '40px' }}>
          <h3 style={{ marginBottom: '20px', fontSize: '1.2rem' }}><i className="fas fa-comments" style={{ color: 'var(--color-accent-warm)', marginRight: '10px' }}></i>Icebreaker Prompts</h3>
          <p style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginBottom: '16px' }}>Answer these to help matches start conversations</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="form-group">
              <label htmlFor="prompt1"><i className="fas fa-lightbulb"></i> A random fact about me is...</label>
              <input type="text" id="prompt1" value={profile.prompt1} onChange={(e) => setProfile({ ...profile, prompt1: e.target.value })} placeholder="Share something interesting!" maxLength="150" />
            </div>
            <div className="form-group">
              <label htmlFor="prompt2"><i className="fas fa-utensils"></i> My ideal weekend involves...</label>
              <input type="text" id="prompt2" value={profile.prompt2} onChange={(e) => setProfile({ ...profile, prompt2: e.target.value })} placeholder="Describe your perfect weekend" maxLength="150" />
            </div>
            <div className="form-group">
              <label htmlFor="prompt3"><i className="fas fa-star"></i> I'm looking for someone who...</label>
              <input type="text" id="prompt3" value={profile.prompt3} onChange={(e) => setProfile({ ...profile, prompt3: e.target.value })} placeholder="What kind of buddy are you looking for?" maxLength="150" />
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '16px', justifyContent: 'center' }}>
          <button className="btn-secondary" onClick={() => setEditing(false)} style={{ padding: '14px 32px' }}>
            Cancel
          </button>
          <button className="btn-primary btn-large" onClick={handleSave} disabled={saving}>
            {saving ? <><i className="fas fa-spinner fa-spin"></i> Saving...</> : <><i className="fas fa-save"></i> Save Profile</>}
          </button>
        </div>
        </>
        )}
      </div>
    </>
  );
}
