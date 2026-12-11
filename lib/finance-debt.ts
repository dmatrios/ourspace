import { cents } from './finance-plan.ts';

export type Debt = {
  id: string; owner_id: string; space_id: string | null; scope: 'personal' | 'shared';
  creditor: string; concept: string; principal_amount: string | number; interest_amount: string | number;
  fee_amount: string | number; installment_amount: string | number; installment_count: number;
  first_due_on: string; reprogrammed: boolean; active: boolean;
};
export type Fund = { id: string; owner_id: string; space_id: string | null; scope: 'personal' | 'shared';
  name: string; target_amount: string | number; active: boolean };
export type FundEntry = { id: string; fund_id: string; author_id: string; amount: string | number; note: string | null; created_at: string };

export function installmentDay(first: string, index: number): string {
  const anchor = new Date(`${first}T12:00:00Z`);
  const month = anchor.getUTCMonth() + index;
  const year = anchor.getUTCFullYear() + Math.floor(month / 12);
  const normalizedMonth = ((month % 12) + 12) % 12;
  const last = new Date(Date.UTC(year, normalizedMonth + 1, 0)).getUTCDate();
  return `${year}-${String(normalizedMonth + 1).padStart(2, '0')}-${String(Math.min(anchor.getUTCDate(), last)).padStart(2, '0')}`;
}

export function debtProgress(debt: Debt, paid: number, today: string) {
  const total = cents(debt.principal_amount) + cents(debt.interest_amount) + cents(debt.fee_amount);
  const installment = cents(debt.installment_amount);
  const remaining = Math.max(0, total - paid);
  const dueCount = Array.from({ length: debt.installment_count }, (_, index) => installmentDay(debt.first_due_on, index))
    .filter((day) => day < today).length;
  const dueAmount = Math.min(total, dueCount * installment);
  const overdue = Math.max(0, dueAmount - paid);
  return { total, paid, remaining, overdue, paidInstallments: installment ? Math.min(debt.installment_count, Math.floor(paid / installment)) : 0,
    remainingInstallments: installment ? Math.ceil(remaining / installment) : 0,
    lastDueOn: installmentDay(debt.first_due_on, debt.installment_count - 1),
    status: remaining === 0 ? 'Finalizada' : overdue > 0 ? 'Atrasada' : debt.reprogrammed ? 'Reprogramada' : 'Al día' };
}

export function fundBalance(entries: FundEntry[], fundId: string): number {
  return entries.filter((entry) => entry.fund_id === fundId).reduce((sum, entry) => sum + cents(entry.amount), 0);
}
