// Real "add to calendar" — generates a standard .ics file and hands it to the
// OS share sheet, where the user picks their actual calendar app to import
// it. No native calendar module needed (avoids a rebuild): expo-file-system +
// expo-sharing are both already linked in this app for file downloads
// elsewhere (see core/utils/download.ts).
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export interface CalendarEventInput {
  title: string;
  /** Real Date the event starts at. */
  start: Date;
  durationMinutes?: number;
  location?: string;
  description?: string;
}

const pad2 = (n: number): string => String(n).padStart(2, '0');

/** UTC 'YYYYMMDDTHHMMSSZ' per RFC 5545. */
const icsDate = (d: Date): string =>
  `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}T` +
  `${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}${pad2(d.getUTCSeconds())}Z`;

const escapeIcsText = (s: string): string =>
  s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

const buildIcs = (event: CalendarEventInput): string => {
  const end = new Date(event.start.getTime() + (event.durationMinutes ?? 30) * 60 * 1000);
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Edwisely//Mentoring//EN',
    'BEGIN:VEVENT',
    `UID:${Date.now()}-${Math.random().toString(36).slice(2)}@edwisely.mentoring`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART:${icsDate(event.start)}`,
    `DTEND:${icsDate(end)}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
  ];
  if (event.description) lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
  if (event.location) lines.push(`LOCATION:${escapeIcsText(event.location)}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.join('\r\n');
};

/** Writes the event to a temp .ics file and opens the share sheet so the
 * student can pick their calendar app to import it. Throws on failure. */
export const addToDeviceCalendar = async (event: CalendarEventInput): Promise<void> => {
  const ics = buildIcs(event);
  const path = `${FileSystem.cacheDirectory}mentoring-event-${Date.now()}.ics`;
  await FileSystem.writeAsStringAsync(path, ics, { encoding: FileSystem.EncodingType.UTF8 });

  const available = await Sharing.isAvailableAsync();
  if (!available) throw new Error('Sharing is not available on this device');
  await Sharing.shareAsync(path, { mimeType: 'text/calendar', UTI: 'public.text' });
};
