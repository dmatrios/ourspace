export type FinanceScope = 'personal' | 'shared' | 'work';
export type FinancePlan = {
  id: string; owner_id: string; space_id: string | null; scope: FinanceScope;
  kind: 'income' | 'expense'; variability: 'fixed' | 'variable'; name: string;
  category_key: string | null; expected_amount: string | number;
  low_amount: string | number | null; high_amount: string | number | null;
  frequency: 'once' | 'weekly' | 'monthly'; starts_on: string; ends_on: string | null; active: boolean;
};
export type FinanceBudget = {
  id: string; owner_id: string; space_id: string | null; scope: FinanceScope;
  category_key: string; cadence: 'day' | 'week' | 'month';
  limit_amount: string | number; alert_percent: 50 | 80 | 90 | 100; active: boolean;
};

export function cents(value: string | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  const [whole, fraction = ''] = String(value).split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0').slice(0, 2));
}

export function nextDay(day: string, count: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

export function periodBounds(day: string, cadence: FinanceBudget['cadence']): { start: string; end: string } {
  if (cadence === 'day') return { start: day, end: nextDay(day, 1) };
  if (cadence === 'week') {
    const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
    const start = nextDay(day, -((weekday + 6) % 7));
    return { start, end: nextDay(start, 7) };
  }
  const date = new Date(`${day.slice(0, 7)}-01T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + 1);
  return { start: `${day.slice(0, 7)}-01`, end: date.toISOString().slice(0, 10) };
}

export function planDates(plan: FinancePlan, start: string, end: string): string[] {
  if (!plan.active || plan.starts_on >= end || (plan.ends_on && plan.ends_on < start)) return [];
  const result: string[] = [];
  if (plan.frequency === 'once') return plan.starts_on >= start && plan.starts_on < end ? [plan.starts_on] : [];
  if (plan.frequency === 'weekly') {
    const startMs = Date.parse(`${plan.starts_on}T12:00:00Z`);
    const firstMs = Date.parse(`${start}T12:00:00Z`);
    const weeks = Math.max(0, Math.ceil((firstMs - startMs) / (7 * 86400000)));
    let day = nextDay(plan.starts_on, weeks * 7);
    while (day < end && (!plan.ends_on || day <= plan.ends_on)) { result.push(day); day = nextDay(day, 7); }
    return result;
  }
  const anchor = new Date(`${plan.starts_on}T12:00:00Z`);
  const cursor = new Date(`${start.slice(0, 7)}-01T12:00:00Z`);
  while (cursor.toISOString().slice(0, 10) < end) {
    const year = cursor.getUTCFullYear(); const month = cursor.getUTCMonth();
    const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const day = `${year}-${String(month + 1).padStart(2, '0')}-${String(Math.min(anchor.getUTCDate(), last)).padStart(2, '0')}`;
    if (day >= start && day >= plan.starts_on && (!plan.ends_on || day <= plan.ends_on)) result.push(day);
    cursor.setUTCMonth(month + 1);
  }
  return result;
}

export function plannedTotals(plans: FinancePlan[], start: string, end: string) {
  return plans.reduce((totals, plan) => {
    const amount = cents(plan.expected_amount) * planDates(plan, start, end).length;
    totals[plan.kind] += amount;
    return totals;
  }, { income: 0, expense: 0 });
}

export function budgetStatus(budget: FinanceBudget, spentCents: number) {
  const limit = cents(budget.limit_amount);
  const percent = limit === 0 ? (spentCents > 0 ? 100 : 0) : Math.round(spentCents / limit * 100);
  return { spent: spentCents, remaining: Math.max(0, limit - spentCents), percent,
    alert: percent >= budget.alert_percent, exceeded: spentCents > limit };
}
