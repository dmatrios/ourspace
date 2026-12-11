import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planDates, periodBounds, plannedTotals, budgetStatus } from '../lib/finance-plan.ts';

const plan = (overrides = {}) => ({ id: 'one', owner_id: 'user', space_id: null, scope: 'personal', kind: 'income',
  variability: 'fixed', name: 'Sueldo', category_key: null, expected_amount: '1200.00', low_amount: null, high_amount: null,
  frequency: 'monthly', starts_on: '2026-01-31', ends_on: null, active: true, ...overrides });

test('un ingreso mensual previsto no se duplica y ajusta el último día de febrero', () => {
  assert.deepEqual(planDates(plan(), '2026-02-01', '2026-03-01'), ['2026-02-28']);
  assert.deepEqual(plannedTotals([plan(), plan({ id: 'paused', active: false })], '2026-02-01', '2026-03-01'),
    { income: 120000, expense: 0 });
});

test('las obligaciones semanales respetan inicio y fin; una vez no se repite', () => {
  assert.deepEqual(planDates(plan({ kind: 'expense', frequency: 'weekly', starts_on: '2026-12-02', ends_on: '2026-12-17' }),
    '2026-12-01', '2027-01-01'), ['2026-12-02', '2026-12-09', '2026-12-16']);
  assert.deepEqual(planDates(plan({ frequency: 'once', starts_on: '2026-12-09' }), '2026-12-01', '2027-01-01'), ['2026-12-09']);
});

test('presupuestos semanales empiezan lunes y alertan sin alterar el gasto real', () => {
  assert.deepEqual(periodBounds('2026-12-11', 'week'), { start: '2026-12-07', end: '2026-12-14' });
  const budget = { id: 'one', owner_id: 'user', space_id: null, scope: 'personal', category_key: 'food', cadence: 'week',
    limit_amount: '100.00', alert_percent: 80, active: true };
  assert.deepEqual(budgetStatus(budget, 8500), { spent: 8500, remaining: 1500, percent: 85, alert: true, exceeded: false });
});
