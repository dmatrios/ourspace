import type { connect } from '../lib/supabase';
import { readPages } from '../lib/supabase-pages';
import { budgetStatus, cents, periodBounds, type FinanceBudget } from '../lib/finance-plan';
import { workTargetActual, type WorkTargetData } from '../lib/income-target';
import type { StartPlatform } from './start-shift-sheet';

type Client = NonNullable<ReturnType<typeof connect>>;
export type HomeScope = 'personal' | 'shared' | 'all';
export type HomeMovement = {
  id: string; description: string; amount: string | number; entry_kind: 'income' | 'expense';
  space_id: string | null; occurred_on: string; created_at: string; category: string;
};
export type HomeBudget = FinanceBudget & { label: string } & ReturnType<typeof budgetStatus>;
export type HomeFinance = {
  income: number; expenses: number; recent: HomeMovement[]; budgets: HomeBudget[];
};
export type HomeWork = {
  enabled: boolean; state: 'active' | 'paused' | null; net: number; platforms: StartPlatform[];
  vehicle: { odometer_km: string | null } | null; plan?: { id: string; platform_id: string };
};
type Category = { id: string; name: string };
const categories: Record<string, string> = {
  food: 'Alimentación', home: 'Hogar', transport: 'Transporte', health: 'Salud', fun: 'Ocio', other: 'Otro',
};

export function summarizeHome(rows: HomeMovement[], budgets: FinanceBudget[], labels: Category[],
  day: string, scope: HomeScope): HomeFinance {
  const visible = rows.filter(row => scope === 'all' || Boolean(row.space_id) === (scope === 'shared'));
  const month = periodBounds(day, 'month');
  const monthly = visible.filter(row => row.occurred_on >= month.start && row.occurred_on < month.end);
  const total = (kind: HomeMovement['entry_kind']) => monthly.reduce((sum, row) =>
    sum + (row.entry_kind === kind ? cents(row.amount) : 0), 0);
  const summaries = budgets.filter(b => b.active && b.scope !== 'work' && (scope === 'all' || scope === b.scope)).map(b => {
    const bounds = periodBounds(day, b.cadence);
    const spent = visible.reduce((sum, row) => row.entry_kind === 'expense' && row.category === b.category_key &&
      row.space_id === b.space_id && row.occurred_on >= bounds.start && row.occurred_on < bounds.end
      ? sum + cents(row.amount) : sum, 0);
    const label = categories[b.category_key] ?? labels.find(item => b.category_key === 'custom:' + item.id)?.name ?? 'Categoría';
    return { ...b, label, ...budgetStatus(b, spent) };
  });
  return { income: total('income'), expenses: total('expense'), recent: monthly.slice(0, 2), budgets: summaries };
}

export async function readHomeFinance(client: Client, userId: string, spaceId: string | null, day: string, scope: HomeScope) {
  const month = periodBounds(day, 'month');
  const week = periodBounds(day, 'week');
  const start = month.start < week.start ? month.start : week.start;
  const end = month.end > week.end ? month.end : week.end;
  const includePair = Boolean(spaceId && scope !== 'personal');
  const movements = (shared: boolean) => readPages<HomeMovement>((from, to) => {
    const query = client.from('expenses').select('id,description,amount,entry_kind,space_id,occurred_on,created_at,category', { count: 'exact' })
      .gte('occurred_on', start).lt('occurred_on', end).order('occurred_on', { ascending: false })
      .order('created_at', { ascending: false }).order('id').range(from, to);
    return shared ? query.eq('space_id', spaceId) : query.eq('owner_id', userId).is('space_id', null);
  });
  const [personal, shared, budgets, labels] = await Promise.all([
    scope !== 'shared' ? movements(false) : [],
    includePair ? movements(true) : [],
    readPages<FinanceBudget>((from, to) => client.from('finance_budgets')
      .select('id,owner_id,space_id,scope,category_key,cadence,limit_amount,alert_percent,active', { count: 'exact' })
      .eq('active', true).order('id').range(from, to)),
    readPages<Category>((from, to) => client.from('expense_categories').select('id,name', { count: 'exact' }).order('id').range(from, to)),
  ]);
  const rows = [...personal, ...shared].sort((a, b) =>
    b.occurred_on.localeCompare(a.occurred_on) || b.created_at.localeCompare(a.created_at) || a.id.localeCompare(b.id));
  return summarizeHome(rows, budgets.filter(b => b.scope === 'personal' ? b.owner_id === userId : includePair && b.space_id === spaceId),
    labels, day, scope);
}

export async function readHomeWork(client: Client, userId: string, day: string): Promise<HomeWork> {
  const { start, end } = periodBounds(day, 'week');
  const [profile, shift, vehicle, platforms, plans, ledger] = await Promise.all([
    client.from('courier_accounts').select('enabled').eq('user_id', userId).maybeSingle(),
    client.from('courier_shifts').select('status').eq('user_id', userId).in('status', ['active', 'paused']).maybeSingle(),
    client.from('courier_vehicles').select('odometer_km').eq('user_id', userId).maybeSingle(),
    readPages<StartPlatform>((a, b) => client.from('courier_platforms').select('id,name', { count: 'exact' })
      .eq('user_id', userId).eq('active', true).order('name').order('id').range(a, b)),
    client.from('courier_shift_plans').select('id,platform_id').eq('user_id', userId).eq('status', 'scheduled')
      .is('started_shift_id', null).lt('scheduled_start_at', day + 'T23:59:59-05:00')
      .gte('scheduled_end_at', new Date().toISOString()).order('scheduled_start_at').limit(1),
    readWorkLedger(client, userId, start, end),
  ]);
  if (profile.error || shift.error || vehicle.error || plans.error) throw new Error('No se pudo actualizar Reparto.');
  const result = workTargetActual({ ...ledger,
    shifts: [], pauses: [] }, start, end, new Date().toISOString());
  return { enabled: Boolean(profile.data?.enabled), state: shift.data?.status ?? null, net: result.net, platforms,
    vehicle: vehicle.data, plan: plans.data?.find(plan => platforms.some(item => item.id === plan.platform_id)) };
}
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
