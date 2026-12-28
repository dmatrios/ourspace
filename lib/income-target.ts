import { cents, periodBounds, planDates, type FinancePlan } from './finance-plan.ts';
import { installmentDay, type Debt } from './finance-debt.ts';

export type MonthlyTarget = {
  id: string; owner_id: string; space_id: string | null; scope: 'personal' | 'shared'; month_start: string;
  reserve_amount: string | number; savings_amount: string | number; available_assigned: string | number;
  fallback_net_hourly: string | number | null; weekly_hours_available: string | number | null;
  planned_shifts_remaining: number | null;
};
export type DebtPaymentAmount = { debt_id: string; paid_on: string; amount: number };

type WorkEarning = { platform_id: string; earned_on: string; reported_amount: string | number;
  tips: string | number; bonuses: string | number; tips_included: boolean; bonuses_included: boolean };
type WorkConfirmation = { platform_id: string; earned_on: string; confirmed_amount: string | number };
type WorkExpense = { category_id: string; occurred_at: string; amount: string | number };
type WorkFuel = { occurred_at: string; amount: string | number };
type WorkCategory = { id: string; kind: 'operational' | 'personal' };
type WorkShift = { id: string; started_at: string; ended_at: string | null };
type WorkPause = { shift_id: string; started_at: string; ended_at: string | null };
export type WorkTargetData = { earnings: WorkEarning[]; confirmations: WorkConfirmation[]; expenses: WorkExpense[];
  fuel: WorkFuel[]; categories: WorkCategory[]; shifts: WorkShift[]; pauses: WorkPause[] };

const limaDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima',
  year: 'numeric', month: '2-digit', day: '2-digit' });
export const limaDay = (timestamp: string) => limaDate.format(new Date(timestamp));
const overlap = (start: string, end: string | null, lower: number, upper: number) =>
  Math.max(0, Math.min(end ? Date.parse(end) : upper, upper) - Math.max(Date.parse(start), lower));

export function earningGross(item: WorkEarning) {
  return cents(item.reported_amount) + (item.tips_included ? 0 : cents(item.tips))
    + (item.bonuses_included ? 0 : cents(item.bonuses));
}

export function recognizedEarnings<E extends WorkEarning, C extends WorkConfirmation>(data: { earnings: E[]; confirmations: C[] }) {
  const confirmed = new Set(data.confirmations.map(item => item.platform_id + ':' + item.earned_on));
  return {
    confirmations: data.confirmations,
    earnings: data.earnings.filter(item => !confirmed.has(item.platform_id + ':' + item.earned_on)),
  };
}

export function workTargetActual(data: WorkTargetData, start: string, end: string, now: string) {
  const within = (day: string) => day >= start && day < end;
  const recognized = recognizedEarnings(data);
  const gross = recognized.confirmations.filter(item => within(item.earned_on))
    .reduce((sum, item) => sum + cents(item.confirmed_amount), 0)
    + recognized.earnings.filter(item => within(item.earned_on))
      .reduce((sum, item) => sum + earningGross(item), 0);
  const operationalCategories = new Set(data.categories.filter((item) => item.kind === 'operational').map((item) => item.id));
  const operational = data.expenses.filter((item) => within(limaDay(item.occurred_at)) && operationalCategories.has(item.category_id))
    .reduce((sum, item) => sum + cents(item.amount), 0);
  const fuel = data.fuel.filter((item) => within(limaDay(item.occurred_at))).reduce((sum, item) => sum + cents(item.amount), 0);
  const lower = Date.parse(`${start}T00:00:00-05:00`);
  const upper = Math.min(Date.parse(`${end}T00:00:00-05:00`), Date.parse(now));
  const elapsed = data.shifts.reduce((sum, item) => sum + overlap(item.started_at, item.ended_at, lower, upper), 0)
    - data.pauses.reduce((sum, item) => sum + overlap(item.started_at, item.ended_at, lower, upper), 0);
  const workedShifts = data.shifts.filter((item) => overlap(item.started_at, item.ended_at, lower, upper) > 0).length;
  return { gross, operational, fuel, net: gross - operational - fuel, hours: Math.max(0, elapsed) / 3600000, workedShifts };
}

export function debtDueForMonth(debt: Debt, payments: DebtPaymentAmount[], month: string): number {
  if (!debt.active) return 0;
  const { start, end } = periodBounds(`${month}-01`, 'month');
  const total = cents(debt.principal_amount) + cents(debt.interest_amount) + cents(debt.fee_amount);
  const installment = cents(debt.installment_amount);
  const dueCount = Array.from({ length: debt.installment_count }, (_, index) => installmentDay(debt.first_due_on, index))
    .filter((day) => day < end).length;
  const scheduledToEnd = Math.min(total, dueCount * installment);
  const paidBefore = payments.filter((item) => item.debt_id === debt.id && item.paid_on < start)
    .reduce((sum, item) => sum + item.amount, 0);
  return Math.max(0, scheduledToEnd - paidBefore);
}

export function incomeTargetSummary({ plans, debts, payments, target, month, today, workNetEarned,
  historicalNetHourly, historicalHours, historicalShifts, scheduledHours, scheduledShifts }: {
  plans: FinancePlan[]; debts: Debt[]; payments: DebtPaymentAmount[]; target: MonthlyTarget | null;
  month: string; today: string; workNetEarned: number; historicalNetHourly: number;
  historicalHours: number; historicalShifts: number; scheduledHours: number; scheduledShifts: number;
}) {
  const { start, end } = periodBounds(`${month}-01`, 'month');
  const linkedDebts = new Set(debts.filter((debt) => debt.active).map((debt) => `debt:${debt.id}`));
  const sum = (kind: FinancePlan['kind'], variability?: FinancePlan['variability']) => plans
    .filter((plan) => plan.kind === kind && (!variability || plan.variability === variability)
      && !(kind === 'expense' && plan.category_key && linkedDebts.has(plan.category_key)))
    .reduce((total, plan) => total + cents(plan.expected_amount) * planDates(plan, start, end).length, 0);
  const expenses = sum('expense');
  const debtDue = debts.reduce((total, debt) => total + debtDueForMonth(debt, payments, month), 0);
  const fixedIncome = sum('income', 'fixed');
  const otherIncome = sum('income', 'variable');
  const reserves = cents(target?.reserve_amount);
  const savings = cents(target?.savings_amount);
  const availableAssigned = cents(target?.available_assigned);
  const variableNeeded = Math.max(0, expenses + debtDue + reserves + savings - fixedIncome - otherIncome - availableAssigned);
  const remaining = Math.max(0, variableNeeded - workNetEarned);
  const firstRemaining = today > start ? today : start;
  const daysRemaining = firstRemaining >= end ? 0 : Math.round((Date.parse(`${end}T12:00:00Z`) - Date.parse(`${firstRemaining}T12:00:00Z`)) / 86400000);
  const weeksRemaining = daysRemaining ? Math.ceil(daysRemaining / 7) : 0;
  const shiftsRemaining = target?.planned_shifts_remaining ?? scheduledShifts;
  const useHistory = historicalHours >= 5 && historicalShifts >= 2 && historicalNetHourly > 0;
  const hourlyRate = useHistory ? historicalNetHourly : cents(target?.fallback_net_hourly);
  const hoursNeeded = hourlyRate > 0 ? remaining / hourlyRate : null;
  const availableHours = target?.weekly_hours_available === null || target?.weekly_hours_available === undefined
    ? null : Number(target.weekly_hours_available) * daysRemaining / 7;
  return { expenses, debtDue, reserves, savings, fixedIncome, otherIncome, availableAssigned,
    variableNeeded, workNetEarned, remaining, daysRemaining, weeksRemaining, shiftsRemaining,
    weeklyNeeded: weeksRemaining ? Math.ceil(remaining / weeksRemaining) : null,
    dailyNeeded: daysRemaining ? Math.ceil(remaining / daysRemaining) : null,
    shiftNeeded: shiftsRemaining > 0 ? Math.ceil(remaining / shiftsRemaining) : null,
    hourlyRate, rateSource: useHistory ? 'historical' as const : hourlyRate > 0 ? 'configured' as const : 'none' as const,
    hoursNeeded, availableHours, fitsAvailability: hoursNeeded === null || availableHours === null ? null : hoursNeeded <= availableHours,
    scheduledHours, scheduledShifts };
}
