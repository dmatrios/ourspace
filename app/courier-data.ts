import type { connect } from '../lib/supabase';
import { readPages } from '../lib/supabase-pages';
import { cents, nextDay } from '../lib/finance-plan';
import { earningGross, limaDay, workTargetActual, type WorkTargetData } from '../lib/income-target';

export type Client = NonNullable<ReturnType<typeof connect>>;
export type Account = { user_id: string; enabled: boolean; allow_partner_logging: boolean; display_name: string | null; earning_mode: 'daily' | 'shift'; weekly_goal: string | null; ruc: string | null };
export type Platform = { id: string; name: string; active: boolean; cash_limit: string | null };
export type Vehicle = { name: string; odometer_km: string | null };
export type Shift = { id: string; platform_id: string; status: 'active' | 'paused' | 'completed'; started_at: string; ended_at: string | null;
  odometer_start: string | null; odometer_end: string | null; opening_cash: string; cash_counted: string | null };
export type Pause = { id: string; shift_id: string; started_at: string; ended_at: string | null;
  odometer_pause: string | null; odometer_resume: string | null };
export type ShiftMovement = { id: string; kind: 'Cobro' | 'Gasto' | 'Combustible' | 'Ganancia'; amount: string;
  occurred_at: string; description: string; payment_method: string | null };
export type UnlinkedReceipt = { id: string; amount: string; occurred_at: string; description: string; payment_method: string };
export type CourierSection = 'jornadas' | 'agenda' | 'historial' | 'finanzas' | 'reportes' | 'ajustes' | 'ayuda';
export type ShiftSummary = { gross: number; receipts: number; cashReceipts: number; cashSpent: number;
  expenses: number; fuel: number; earningCount: number; dailyEarning: boolean;
  movements: ShiftMovement[]; unlinked: UnlinkedReceipt[] };

export type Entry = 'earnings' | 'receipts' | 'expenses' | 'fuel';
export type DeliveryAction = { entry: Entry; record?: string } | 'import' | 'pause' | 'resume' | 'finish';
export type Totals = { gross: number; expenses: number; net: number; personal: number; declared: boolean };

export async function readWorkLedger(client: Client, userId: string, start: string, end: string) {
  const from = start + 'T00:00:00-05:00';
  const until = end + 'T00:00:00-05:00';
  const [earnings, confirmations, expenses, fuel, categories] = await Promise.all([
    readPages<WorkTargetData['earnings'][number] & { id: string }>((a, b) => client.from('courier_earnings')
      .select('id,platform_id,earned_on,reported_amount,tips,bonuses,tips_included,bonuses_included', { count: 'exact' })
      .eq('user_id', userId).gte('earned_on', start).lt('earned_on', end).order('id').range(a, b)),
    readPages<WorkTargetData['confirmations'][number] & { id: string }>((a, b) => client.from('courier_daily_confirmations')
      .select('id,platform_id,earned_on,confirmed_amount', { count: 'exact' }).eq('user_id', userId)
      .gte('earned_on', start).lt('earned_on', end).order('id').range(a, b)),
    readPages<WorkTargetData['expenses'][number] & { id: string; description: string }>((a, b) => client.from('courier_expenses')
      .select('id,description,category_id,occurred_at,amount', { count: 'exact' }).eq('user_id', userId)
      .gte('occurred_at', from).lt('occurred_at', until).order('id').range(a, b)),
    readPages<WorkTargetData['fuel'][number] & { id: string }>((a, b) => client.from('courier_fuel')
      .select('id,occurred_at,amount', { count: 'exact' }).eq('user_id', userId)
      .gte('occurred_at', from).lt('occurred_at', until).order('id').range(a, b)),
    readPages<WorkTargetData['categories'][number] & { id: string; name: string }>((a, b) => client.from('courier_categories')
      .select('id,name,kind', { count: 'exact' }).eq('user_id', userId).order('id').range(a, b)),
  ]);
  return { earnings, confirmations, expenses, fuel, categories };
}
export async function readPerformance(client: Client, userId: string, start: string, days: number) {
  const end = nextDay(start, days);
  const ledger = await readWorkLedger(client, userId, start, end);
  const data = { ...ledger, shifts: [], pauses: [] };
  const now = new Date().toISOString();
  const personal = new Set(ledger.categories.filter(item => item.kind === 'personal').map(item => item.id));
  function totals(from: string, until: string): Totals {
    const result = workTargetActual(data, from, until, now);
    const inPeriod = (day: string) => day >= from && day < until;
    return {
      gross: result.gross, expenses: result.operational + result.fuel, net: result.net,
      personal: ledger.expenses.reduce((sum, item) => personal.has(item.category_id) && inPeriod(limaDay(item.occurred_at))
        ? sum + cents(item.amount) : sum, 0),
      declared: ledger.earnings.some(item => inPeriod(item.earned_on)) || ledger.confirmations.some(item => inPeriod(item.earned_on)),
    };
  }
  return { total: totals(start, end), daily: Array.from({ length: days }, (_, index) => {
    const day = nextDay(start, index);
    return { day, ...totals(day, nextDay(day, 1)) };
  }) };
}

export type Performance = Awaited<ReturnType<typeof readPerformance>>;
export function cashBalance(shift: Pick<Shift, 'opening_cash'>, summary: Pick<ShiftSummary, 'cashReceipts' | 'cashSpent'>, platform?: Pick<Platform, 'cash_limit'>) {
  const limit = platform?.cash_limit == null ? null : cents(platform.cash_limit);
  const expected = cents(shift.opening_cash) + summary.cashReceipts - summary.cashSpent;
  const margin = limit === null ? null : limit - summary.cashReceipts;
  const percent = limit === null ? 0 : limit === 0 ? 100 : Math.round(100 * summary.cashReceipts / limit);
  const tone = margin === null ? 'accent' : margin <= 0 ? 'danger' : percent >= 80 ? 'warning' : 'success';
  return { limit, expected, margin, percent, tone } as const;
}

export async function readShiftSummary(client: Client, userId: string, shift: Shift): Promise<ShiftSummary> {
  const day = limaDay(shift.started_at);
  const records = <T,>(table: string, columns: string) => readPages<T>((from, to) => client.from(table)
    .select(columns, { count: 'exact' }).eq('user_id', userId).eq('shift_id', shift.id).order('id').range(from, to));
  const fields = 'id,amount,payment_method,description,occurred_at';
  const [earnings, daily, receipts, expenses, fuel, unlinked] = await Promise.all([
    records<WorkTargetData['earnings'][number] & { id: string; created_at: string; notes: string }>(
      'courier_earnings', 'id,created_at,notes,reported_amount,tips,bonuses,tips_included,bonuses_included'),
    client.from('courier_earnings').select('id').eq('user_id', userId).eq('platform_id', shift.platform_id)
      .eq('earned_on', day).eq('mode', 'daily').maybeSingle(),
    records<UnlinkedReceipt>('courier_receipts', fields),
    records<UnlinkedReceipt>('courier_expenses', fields),
    records<Omit<UnlinkedReceipt, 'description'> & { notes: string }>('courier_fuel', 'id,amount,payment_method,notes,occurred_at'),
    readPages<UnlinkedReceipt>((from, to) => client.from('courier_receipts').select(fields, { count: 'exact' })
      .eq('user_id', userId).eq('platform_id', shift.platform_id).is('shift_id', null)
      .gte('occurred_at', shift.started_at).lte('occurred_at', shift.ended_at ?? new Date().toISOString())
      .order('id').range(from, to)),
  ]);
  if (daily.error) throw daily.error;
  const sum = (items: { amount: string }[]) => items.reduce((total, item) => total + cents(item.amount), 0);
  const movements: ShiftMovement[] = [
    ...earnings.map(item => ({ id: item.id, kind: 'Ganancia' as const, amount: (earningGross(item) / 100).toFixed(2),
      description: item.notes, payment_method: null, occurred_at: item.created_at })),
    ...receipts.map(item => ({ ...item, kind: 'Cobro' as const })),
    ...expenses.map(item => ({ ...item, kind: 'Gasto' as const })),
    ...fuel.map(item => ({ ...item, description: item.notes, kind: 'Combustible' as const })),
  ];
  movements.sort((a, b) => b.occurred_at.localeCompare(a.occurred_at) || a.id.localeCompare(b.id));
  return {
    gross: earnings.reduce((total, item) => total + earningGross(item), 0), receipts: sum(receipts),
    cashReceipts: sum(receipts.filter(item => item.payment_method === 'cash')),
    cashSpent: sum([...expenses, ...fuel].filter(item => item.payment_method === 'cash')),
    expenses: sum(expenses), fuel: sum(fuel), earningCount: earnings.length, dailyEarning: !!daily.data,
    movements, unlinked,
  };
}
