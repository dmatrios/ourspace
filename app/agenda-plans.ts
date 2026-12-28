import { planTimes } from '../lib/agenda-time';
import type { Client } from './courier-data';
import type { ShiftPlan } from './courier-shift-calendar';
import type { ShiftBatch } from './agenda-shift';

export async function savePlans(client: Client, userId: string, zone: string, batch: ShiftBatch, targets: ShiftPlan[],
  series: boolean, requestId: string) {
  const rows = batch.map((item, index) => ({
    platform_id: item.platform, color_id: item.color_id, ...planTimes(item.day, item.start, item.end, zone),
    google_sync_enabled: item.sync, google_reminder_minutes: item.reminder,
    google_sync_status: item.sync || targets[index]?.google_event_id ? 'pending' : 'not_requested',
  }));
  if (!targets.length) {
    if (rows.length === 1 && !batch[0].sync) {
      const { error } = await client.from('courier_shift_plans').insert({
        user_id: userId, platform_id: rows[0].platform_id, color_id: rows[0].color_id, scheduled_start_at: rows[0].scheduled_start_at,
        scheduled_end_at: rows[0].scheduled_end_at,
      });
      if (error) throw new Error('No se pudo guardar el turno.');
      return;
    }
    const id = requestId.replaceAll('-', '');
    const create = rows.map((row, index) => ({
      ...row, user_id: userId, series_id: rows.length > 1 ? requestId : null,
      id: requestId.slice(0, 28) + ((parseInt(id.slice(-8), 16) + index) >>> 0).toString(16).padStart(8, '0'),
    }));
    const { error } = await client.from('courier_shift_plans').insert(create);
    if (error?.code === '23505') {
      const current = await client.from('courier_shift_plans').select('id,scheduled_start_at,scheduled_end_at,platform_id')
        .eq('user_id', userId).in('id', create.map(row => row.id));
      if (current.data?.length === create.length && create.every(row => current.data?.some(item =>
        item.id === row.id && item.platform_id === row.platform_id && Date.parse(item.scheduled_start_at) === Date.parse(row.scheduled_start_at)
          && Date.parse(item.scheduled_end_at) === Date.parse(row.scheduled_end_at)))) return;
    }
    if (error) throw new Error('No se pudieron guardar los turnos. Revisa la conexión y la versión de la base de datos.');
    return;
  }
  if (!series) {
    const target = targets[0];
    const { data, error } = await client.from('courier_shift_plans').update({ ...rows[0], ...(target.series_id ? { series_exception: true } : {}) })
      .eq('user_id', userId).eq('id', target.id).eq('status', 'scheduled').is('started_shift_id', null)
      .eq('scheduled_start_at', target.scheduled_start_at).eq('scheduled_end_at', target.scheduled_end_at).select('id').maybeSingle();
    if (error || !data) throw new Error('El turno cambió o ya empezó. Actualiza la agenda.');
    return;
  }
  const changes = targets.map((target, index) => ({
    id: target.id, ...rows[index], previous_start: target.scheduled_start_at, previous_end: target.scheduled_end_at,
  }));
  const { error } = await client.rpc('agenda_update_series', { p_series: targets[0].series_id, p_changes: changes });
  if (error) throw new Error('La serie cambió. Actualiza la agenda y revisa los turnos pendientes.');
}
