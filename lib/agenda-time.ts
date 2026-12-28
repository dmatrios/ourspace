import { shiftDay } from './planner.ts';

export const defaultZone = 'America/Lima';
const formats = new Map<string, Intl.DateTimeFormat>();
export function localParts(instant: string | Date, zone = defaultZone) {
  let format = formats.get(zone);
  if (!format) {
    format = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    formats.set(zone, format);
  }
  const [day, time] = format.format(new Date(instant)).split(' ');
  return { day, time };
}

export function localInstant(day: string, time: string, zone = defaultZone) {
  const target = Date.parse(day + 'T' + time + ':00Z');
  let instant = target;
  for (let i = 0; i < 3; i++) {
    const actual = localParts(new Date(instant), zone);
    const delta = target - Date.parse(actual.day + 'T' + actual.time + ':00Z');
    if (delta === 0) return new Date(instant).toISOString();
    instant += delta;
  }
  throw new Error('La hora elegida no existe en esta zona horaria.');
}

export function planTimes(day: string, start: string, end: string, zone = defaultZone) {
  if (!day || !start || !end || start === end) throw new Error('Elige una fecha y dos horas distintas.');
  const scheduled_start_at = localInstant(day, start, zone);
  const scheduled_end_at = localInstant(end < start ? shiftDay(day, 1) : day, end, zone);
  if (scheduled_start_at >= scheduled_end_at) throw new Error('Revisa las horas del turno.');
  return { scheduled_start_at, scheduled_end_at };
}

export function agendaZone(userId: string) {
  try {
    const zone = localStorage.getItem('ourspace:agenda:zone:' + userId);
    if (zone) {
      new Intl.DateTimeFormat('es-PE', { timeZone: zone });
      return zone;
    }
  } catch { /* Preferencia inaccesible o inválida. */ }
  return defaultZone;
}
