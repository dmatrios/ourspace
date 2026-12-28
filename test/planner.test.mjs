import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findConflicts, occurrences, weekStart } from '../lib/planner.ts';
import { agendaItems, layoutAgenda } from '../lib/planner-sources.ts';

const block = (overrides = {}) => ({ id: 'first', owner_id: 'owner', space_id: null, category_id: null,
  title: 'Actividad', starts_on: '2026-12-07', start_time: '10:00', end_time: '11:00',
  recurrence: 'none', repeat_until: null, is_template: false, ...overrides });

test('las vistas repiten bloques diarios, semanales y mensuales en su fecha local', () => {
  const entries = [block({ id: 'daily', recurrence: 'daily', repeat_until: '2026-12-09' }),
    block({ id: 'weekly', recurrence: 'weekly' }),
    block({ id: 'monthly', starts_on: '2026-11-07', recurrence: 'monthly' })];
  const days = occurrences(entries, '2026-12-07', '2026-12-15');
  assert.equal(days.filter((item) => item.entry.id === 'daily').length, 3);
  assert.deepEqual(days.filter((item) => item.entry.id === 'weekly').map((item) => item.day), ['2026-12-07', '2026-12-14']);
  assert.deepEqual(days.filter((item) => item.entry.id === 'monthly').map((item) => item.day), ['2026-12-07']);
  assert.equal(weekStart('2026-12-11'), '2026-12-07');
});

test('las plantillas no ocupan tiempo y los cruces se detectan sin bloquearlos', () => {
  const candidate = block({ id: 'new', recurrence: 'weekly', end_time: '10:30' });
  const existing = [block({ id: 'other', start_time: '10:15', end_time: '11:00' }),
    block({ id: 'template', starts_on: null, is_template: true }),
    block({ id: 'separate', start_time: '11:00', end_time: '12:00' })];
  assert.deepEqual(findConflicts(candidate, existing).map((item) => item.entry.id), ['other']);
});

test('el calendario distingue turnos previstos de jornadas reales y divide medianoche en Lima', () => {
  const input = { entries: [], tasks: [{ id: 'task', title: 'Ordenar la casa', space_id: 'home',
    due_on: '2026-12-12', due_time: null, end_time: null, status: 'pending' }],
    plans: [{ id: 'plan', platform_id: 'platform', scheduled_start_at: '2026-12-13T04:00:00Z',
      scheduled_end_at: '2026-12-13T06:00:00Z', status: 'scheduled', started_shift_id: null }],
    shifts: [{ id: 'shift', platform_id: 'platform', started_at: '2026-12-13T04:25:00Z',
      ended_at: '2026-12-13T06:10:00Z', status: 'completed' }],
    platforms: [{ id: 'platform', name: 'PedidosYa' }], start: '2026-12-12', end: '2026-12-14',
    now: '2026-12-13T06:10:00Z' };
  const items = agendaItems({ ...input, shifts: [] });
  assert.equal(items.filter((item) => item.source === 'task').length, 1);
  assert.deepEqual(items.filter((item) => item.source === 'plan').map((item) => [item.day, item.start, item.end]),
    [['2026-12-12', '23:00', '24:00'], ['2026-12-13', '00:00', '01:00']]);
  const started = agendaItems({ ...input, plans: [{ ...input.plans[0], started_shift_id: 'shift' }] });
  assert.equal(started.some((item) => item.source === 'plan'), false);
  assert.deepEqual(started.filter((item) => item.source === 'shift').map((item) => [item.day, item.start, item.end]),
    [['2026-12-12', '23:25', '24:00'], ['2026-12-13', '00:00', '01:10']]);
});

test('la agenda horaria distribuye eventos solapados y deja libres los consecutivos', () => {
  const item = (key, start, end) => ({ key, id: key, source: 'block', day: '2026-12-11', start, end, title: key, detail: 'Bloque' });
  const arranged = layoutAgenda([item('one', '09:00', '11:00'), item('two', '09:30', '10:00'),
    item('three', '10:00', '10:30'), item('four', '11:00', '12:00'), item('untimed', null, null)]);
  assert.deepEqual(arranged.map(({ key, column, columns }) => [key, column, columns]),
    [['one', 0, 2], ['two', 1, 2], ['three', 1, 2], ['four', 0, 1]]);
});
