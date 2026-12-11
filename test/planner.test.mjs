import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findConflicts, occurrences, weekStart } from '../lib/planner.ts';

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
