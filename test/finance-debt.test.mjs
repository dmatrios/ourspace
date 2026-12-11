import { test } from 'node:test';
import assert from 'node:assert/strict';
import { debtProgress, fundBalance, installmentDay } from '../lib/finance-debt.ts';

const debt = { id: 'one', owner_id: 'user', space_id: null, scope: 'personal', creditor: 'Banco', concept: 'Moto',
  principal_amount: '5400.00', interest_amount: '0', fee_amount: '0', installment_amount: '1800.00',
  installment_count: 3, first_due_on: '2026-12-31', reprogrammed: false, active: true };

test('las cuotas mensuales de fin de mes conservan una fecha válida', () => {
  assert.equal(installmentDay('2026-12-31', 1), '2027-01-31');
  assert.equal(installmentDay('2026-12-31', 2), '2027-02-28');
});

test('los pagos parciales reducen el saldo sin dar por pagada una cuota incompleta', () => {
  const progress = debtProgress(debt, 90000, '2027-01-02');
  assert.equal(progress.remaining, 450000);
  assert.equal(progress.overdue, 90000);
  assert.equal(progress.paidInstallments, 0);
  assert.equal(progress.status, 'Atrasada');
  assert.equal(debtProgress(debt, 540000, '2027-03-01').status, 'Finalizada');
});

test('el fondo suma apartados y liberaciones sin afectar ingresos o gastos', () => {
  assert.equal(fundBalance([
    { id: 'a', fund_id: 'fund', author_id: 'user', amount: '100.00', note: null, created_at: '' },
    { id: 'b', fund_id: 'fund', author_id: 'user', amount: '-40.00', note: null, created_at: '' },
  ], 'fund'), 6000);
});
