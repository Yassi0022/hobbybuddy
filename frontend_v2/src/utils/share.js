import { trackFunnel } from './funnel';

export function shareVibe(archetype) {
  if (window.plausible) window.plausible('Share Clicked', { props: { channel: 'native' } });
  const shareText = `I just found my vibe on HobbyBuddy — I'm a "${archetype}"! 🧠✨\n\nTake the free personality quiz and find your people:`;
  const shareUrl = window.location.origin + '/register?ref=' + localStorage.getItem('userId');

  if (navigator.share) {
    navigator.share({
      title: 'HobbyBuddy — My Personality Vibe',
      text: shareText,
      url: shareUrl,
    }).catch(() => {
      navigator.clipboard.writeText(shareText + ' ' + shareUrl);
    });
  } else {
    navigator.clipboard.writeText(shareText + ' ' + shareUrl);
  }
}

export function shareToWhatsApp(archetype) {
  if (window.plausible) window.plausible('Share Clicked', { props: { channel: 'whatsapp' } });
  const text = encodeURIComponent(
    `I just found my vibe on HobbyBuddy — I'm a "${archetype}"! 🧠✨ Take the free personality quiz: ${window.location.origin}/register?ref=${localStorage.getItem('userId')}`
  );
  window.open(`https://wa.me/?text=${text}`, '_blank');
}

export function shareToTelegram(archetype) {
  if (window.plausible) window.plausible('Share Clicked', { props: { channel: 'telegram' } });
  const text = encodeURIComponent(`I just found my vibe on HobbyBuddy — I'm a "${archetype}"! 🧠✨`);
  const url = encodeURIComponent(`${window.location.origin}/register?ref=${localStorage.getItem('userId')}`);
  window.open(`https://t.me/share/url?url=${url}&text=${text}`, '_blank');
}

export function shareToTwitter(archetype) {
  if (window.plausible) window.plausible('Share Clicked', { props: { channel: 'twitter' } });
  const text = encodeURIComponent(
    `I just found my vibe on HobbyBuddy — I'm a "${archetype}"! 🧠✨ Take the free personality quiz and find your people.`
  );
  const url = encodeURIComponent(`${window.location.origin}/register?ref=${localStorage.getItem('userId')}`);
  window.open(`https://twitter.com/intent/tweet?text=${text}&url=${url}`, '_blank');
}

export function copyInviteLink() {
  if (window.plausible) window.plausible('Share Clicked', { props: { channel: 'clipboard' } });
  const userId = localStorage.getItem('userId');
  const inviteUrl = window.location.origin + '/register?ref=' + userId;
  const shareText = `Join me on HobbyBuddy! 🧠✨ Take the free personality quiz and find your people: ${inviteUrl}`;
  return navigator.clipboard.writeText(shareText);
}

/**
 * Generic share helper for profiles, events and invites.
 * Prefers the Web Share API (mobile share sheet); falls back to copying
 * the link to the clipboard. Returns 'shared' | 'copied' | 'dismissed'.
 */
export async function shareLink({ title, text, url }) {
  trackFunnel('share_click');
  if (window.plausible) window.plausible('Share Clicked', { props: { channel: 'native' } });
  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'dismissed';
      // fall through to clipboard
    }
  }
  try {
    await navigator.clipboard.writeText(`${text ? `${text} ` : ''}${url}`);
    return 'copied';
  } catch {
    return 'dismissed';
  }
}

export function shareToWhatsAppUrl(text, url) {
  trackFunnel('share_click');
  if (window.plausible) window.plausible('Share Clicked', { props: { channel: 'whatsapp' } });
  window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, '_blank', 'noopener');
}

export function shareToTelegramUrl(text, url) {
  trackFunnel('share_click');
  if (window.plausible) window.plausible('Share Clicked', { props: { channel: 'telegram' } });
  window.open(`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`, '_blank', 'noopener');
}

export function shareToXUrl(text, url) {
  trackFunnel('share_click');
  if (window.plausible) window.plausible('Share Clicked', { props: { channel: 'twitter' } });
  window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, '_blank', 'noopener');
}

/** WhatsApp invite for a public event page (the main viral loop). */
export function shareEventWhatsApp(event, url) {
  const when = event?.date
    ? new Date(event.date).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })
    : '';
  const text = `Ciao! ${when ? when + ' ' : ''}vado a ${event?.title || 'questo evento'} a Palermo con un piccolo gruppo di HobbyBuddy (persone con i miei stessi hobby). Ti unisci? Qui vedi evento e chi ci va 👉`;
  shareToWhatsAppUrl(text, url);
}

/** Generic WhatsApp invite to the Palermo landing. */
export function shareLandingWhatsApp(url) {
  shareToWhatsAppUrl(
    'Ho scoperto HobbyBuddy: a Palermo ti mostra eventi veri e persone con i tuoi hobby con cui andarci. È appena aperta e gratis, dai un’occhiata 👉',
    url,
  );
}
