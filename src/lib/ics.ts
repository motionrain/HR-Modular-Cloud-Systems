import { CalendarEventRecord } from '@/types';

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\n|\r/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function formatUtcDateTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    d.getUTCFullYear() +
    pad(d.getUTCMonth() + 1) +
    pad(d.getUTCDate()) +
    'T' +
    pad(d.getUTCHours()) +
    pad(d.getUTCMinutes()) +
    pad(d.getUTCSeconds()) +
    'Z'
  );
}

function formatDateOnly(iso: string, addDays = 0): string {
  const d = new Date(iso);
  if (addDays !== 0) d.setUTCDate(d.getUTCDate() + addDays);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
}

export function buildIcsFile(
  events: CalendarEventRecord[],
  calName = 'HR Modular Cloud Team-Kalender'
): string {
  const nowStamp = formatUtcDateTime(new Date().toISOString());
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//HR Modular Cloud Systems//Team Kalender//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(calName)}`,
  ];

  for (const ev of events) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev._id}@hr-modular-cloud.local`);
    lines.push(`DTSTAMP:${nowStamp}`);
    if (ev.allDay) {
      lines.push(`DTSTART;VALUE=DATE:${formatDateOnly(ev.startDate)}`);
      lines.push(`DTEND;VALUE=DATE:${formatDateOnly(ev.endDate || ev.startDate, 1)}`);
    } else {
      lines.push(`DTSTART:${formatUtcDateTime(ev.startDate)}`);
      lines.push(`DTEND:${formatUtcDateTime(ev.endDate || ev.startDate)}`);
    }
    lines.push(`SUMMARY:${escapeIcsText(ev.title)}`);
    if (ev.description) lines.push(`DESCRIPTION:${escapeIcsText(ev.description)}`);
    if (ev.location) lines.push(`LOCATION:${escapeIcsText(ev.location)}`);
    if (ev.category) lines.push(`CATEGORIES:${escapeIcsText(ev.category)}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
