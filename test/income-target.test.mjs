import { test } from 'node:test';
import assert from 'node:assert/strict';
import { debtDueForMonth, incomeTargetSummary, workTargetActual } from '../lib/income-target.ts';

const debt = { id: 'debt-1', owner_id: 'user', space_id: null, scope: 'personal', creditor: 'Banco', concept: 'Moto',
  principal_amount: '5400.00', interest_amount: '0', fee_amount: '0', installment_amount: '1800.00',
  installment_count: 3, first_due_on: '2026-12-15', reprogrammed: false, active: true };
const plan = (name, kind, variability, amount, category = null) => ({ id: name, owner_id: 'user', space_id: null,
  scope: 'personal', kind, variability, name, category_key: category, expected_amount: amount,
  low_amount: null, high_amount: null, frequency: 'monthly', starts_on: '2026-01-01', ends_on: null, active: true });

test('cuotas pendientes incluyen atrasos y descuentan pagos de meses anteriores', () => {
  assert.equal(debtDueForMonth(debt, [], '2027-01'), 360000);
  assert.equal(debtDueForMonth(debt, [{ debt_id: debt.id, paid_on: '2026-12-20', amount: 90000 }], '2027-01'), 270000);
  assert.equal(debtDueForMonth(debt, [{ debt_id: debt.id, paid_on: '2027-01-04', amount: 90000 }], '2027-01'), 360000);
});

test('el objetivo excluye un plan que ya representa una deuda registrada', () => {
  const summary = incomeTargetSummary({
    plans: [plan('Gastos', 'expense', 'fixed', '1820.00'), plan('Moto', 'expense', 'fixed', '1800.00', 'debt:debt-1'),
      plan('Sueldo', 'income', 'fixed', '1200.00')], debts: [debt], payments: [],
    target: { reserve_amount: '0', savings_amount: '500.00', available_assigned: '0',
      fallback_net_hourly: '16.00', weekly_hours_available: '20', planned_shifts_remaining: 8 },
    month: '2026-12', today: '2026-12-12', workNetEarned: 0, historicalNetHourly: 0,
    historicalHours: 0, historicalShifts: 0, scheduledHours: 0, scheduledShifts: 0,
  });
  assert.equal(summary.expenses, 182000);
  assert.equal(summary.debtDue, 180000);
  assert.equal(summary.variableNeeded, 292000);
  assert.equal(summary.shiftNeeded, 36500);
  assert.equal(summary.rateSource, 'configured');
  assert.equal(summary.hoursNeeded, 182.5);
  assert.equal(summary.fitsAvailability, false);
});

test('el neto de reparto usa la confirmación y resta solo gastos operativos y combustible', () => {
  const result = workTargetActual({
    earnings: [{ platform_id: 'p', earned_on: '2026-12-11', reported_amount: '100.00', tips: '0', bonuses: '0', tips_included: false, bonuses_included: false }],
    confirmations: [{ platform_id: 'p', earned_on: '2026-12-11', confirmed_amount: '90.00' }],
    expenses: [{ category_id: 'op', occurred_at: '2026-12-11T20:00:00Z', amount: '10.00' },
      { category_id: 'personal', occurred_at: '2026-12-11T20:00:00Z', amount: '15.00' }],
    fuel: [{ occurred_at: '2026-12-11T20:00:00Z', amount: '5.00' }],
    categories: [{ id: 'op', kind: 'operational' }, { id: 'personal', kind: 'personal' }],
    shifts: [{ id: 's', started_at: '2026-12-11T18:00:00Z', ended_at: '2026-12-11T22:00:00Z' }],
    pauses: [{ shift_id: 's', started_at: '2026-12-11T19:00:00Z', ended_at: '2026-12-11T20:00:00Z' }],
  }, '2026-12-01', '2027-01-01', '2026-12-12T12:00:00Z');
  assert.deepEqual(result, { gross: 9000, operational: 1000, fuel: 500, net: 7500, hours: 3, workedShifts: 1 });
});

test('la rentabilidad real sustituye la estimación solo con historial suficiente', () => {
  const input = { plans: [plan('Gastos', 'expense', 'fixed', '500.00')], debts: [], payments: [],
    target: { reserve_amount: '0', savings_amount: '0', available_assigned: '0',
      fallback_net_hourly: '12.00', weekly_hours_available: '40', planned_shifts_remaining: 4 },
    month: '2026-12', today: '2026-12-12', workNetEarned: 10000,
    historicalNetHourly: 2000, historicalHours: 10, historicalShifts: 2,
    scheduledHours: 8, scheduledShifts: 2 };
  const summary = incomeTargetSummary(input);
  assert.equal(summary.rateSource, 'historical');
  assert.equal(summary.remaining, 40000);
  assert.equal(summary.hoursNeeded, 20);
  assert.equal(summary.fitsAvailability, true);
  assert.equal(incomeTargetSummary({ ...input, historicalShifts: 1 }).rateSource, 'configured');
});
