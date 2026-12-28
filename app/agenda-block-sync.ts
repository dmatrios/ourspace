import { localInstant } from '../lib/agenda-time';
import { nearestColor } from '../lib/calendar-colors';
import type { PlannerEntry } from '../lib/planner';
import { calendarRequest, endpoint, version, type CalendarEvent } from './google-calendar';

export async function syncBlock(token: string, entry: PlannerEntry, zone: string, categoryColor?: string | null, remove = false) {
  if (entry.space_id || entry.is_template || !entry.starts_on) return;
  const id = 'b' + entry.id.replaceAll('-', '');
  const url = endpoint + '/' + id;
  const existing = await calendarRequest<CalendarEvent>(token, url).catch(error => {
    if (error instanceof Error && error.message === 'calendar-404') return null;
    throw error;
  });
  if (existing) {
    const link = existing.extendedProperties?.private;
    if (!existing.etag || link?.ourspace_block !== entry.id || link?.ourspace_user !== entry.owner_id ||
      link.ourspace_version !== version(existing)) throw new Error('conflict');
  }
  if (remove) {
    if (existing) await calendarRequest(token, url, 'DELETE', undefined, existing.etag);
    return;
  }
  const rule = 'RRULE:FREQ=' + entry.recurrence.toUpperCase() + (entry.repeat_until
    ? ';UNTIL=' + localInstant(entry.repeat_until, '23:59', zone).replace(/[-:]/g, '').replace('.000', '') : '');
  const body = {
    id, summary: entry.title, colorId: entry.color_id ?? nearestColor(categoryColor) ?? null,
    start: { dateTime: localInstant(entry.starts_on, entry.start_time.slice(0, 5), zone), timeZone: zone },
    end: { dateTime: localInstant(entry.starts_on, entry.end_time.slice(0, 5), zone), timeZone: zone },
    recurrence: entry.recurrence === 'none' ? [] : [rule],
  };
  const extendedProperties = { private: { ourspace_block: entry.id, ourspace_user: entry.owner_id, ourspace_version: version(body) } };
  if (!existing || version(existing) !== version(body)) {
    await calendarRequest(token, existing ? url : endpoint, existing ? 'PATCH' : 'POST', { ...body, extendedProperties }, existing?.etag);
  }
}
