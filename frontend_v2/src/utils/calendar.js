/**
 * Add-to-calendar for an event: Google Calendar link + downloadable .ics
 * (Apple/Outlook). Pure client-side, no account or tracking involved.
 */
function toUtcStamp(date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export function googleCalendarUrl(event) {
  const start = new Date(event.date);
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title || 'Evento HobbyBuddy',
    dates: `${toUtcStamp(start)}/${toUtcStamp(end)}`,
    details: [event.meetingPoint, event.description, window.location.href]
      .filter(Boolean).join('\n\n'),
    location: event.location || event.city || '',
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

export function downloadIcs(event) {
  const start = new Date(event.date);
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  const esc = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;')
    .replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//HobbyBuddy//Eventi//IT',
    'BEGIN:VEVENT',
    `UID:hobbybuddy-event-${event.id}@hobbybuddy.vercel.app`,
    `DTSTAMP:${toUtcStamp(new Date())}`,
    `DTSTART:${toUtcStamp(start)}`,
    `DTEND:${toUtcStamp(end)}`,
    `SUMMARY:${esc(event.title)}`,
    `LOCATION:${esc(event.location || event.city || '')}`,
    `DESCRIPTION:${esc([event.meetingPoint, window.location.href].filter(Boolean).join(' — '))}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'hobbybuddy-evento.ics';
  a.click();
  URL.revokeObjectURL(url);
}
