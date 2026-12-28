import type { connect } from '../lib/supabase';
import { readPages } from '../lib/supabase-pages';
import { cents } from '../lib/finance-plan';
import { earningGross, limaDay, recognizedEarnings } from '../lib/income-target';
import { readWorkLedger } from './courier-data';
import type { HomeMovement, HomeScope } from './home-data';

export type Client = NonNullable<ReturnType<typeof connect>>;
export type Scope = HomeScope | 'work';
export type Kind = 'expense' | 'income';
export type Expense = HomeMovement & { owner_id: string; paid_by: string };
export type CustomCategory = { id: string; owner_id: string; space_id: string | null; entry_kind: Kind; name: string; active: boolean };
export type WorkSource = 'earnings' | 'expenses' | 'receipts' | 'fuel' | 'confirmation';
export type Movement = {
  id: string; day: string; description: string; category: string; label: string; amount: number;
  order: string; kind: Kind | 'cash'; personalCost?: boolean;
} & ({ scope: 'personal' | 'shared'; expense: Expense } | { scope: 'work'; source: WorkSource });
export type Period = { start: string; end: string };

export const scopes = [
  { value: 'personal', label: 'Personal' }, { value: 'shared', label: 'Pareja' },
  { value: 'work', label: 'Reparto' }, { value: 'all', label: 'Todo' },
] as const;
export const categories = {
  expense: [
    { value: 'food', label: 'Alimentación' }, { value: 'home', label: 'Hogar' },
    { value: 'transport', label: 'Transporte' }, { value: 'health', label: 'Salud' },
    { value: 'fun', label: 'Ocio' }, { value: 'other', label: 'Otro' },
  ],
  income: [
    { value: 'salary', label: 'Trabajo' }, { value: 'gift', label: 'Regalo' },
    { value: 'sale', label: 'Venta' }, { value: 'other', label: 'Otro' },
  ],
};

export function expenseRow(item: Expense, custom: CustomCategory[]): Movement {
  const label = categories[item.entry_kind].find(option => option.value === item.category)?.label
    ?? custom.find(option => 'custom:' + option.id === item.category)?.name ?? 'Categoría archivada';
  return {
    id: 'expenses:' + item.id, day: item.occurred_on, description: item.description, category: item.category,
    label, amount: cents(item.amount), order: item.created_at, kind: item.entry_kind,
    scope: item.space_id ? 'shared' : 'personal', expense: item,
  };
}

export async function readCategories(client: Client, userId: string, spaceId: string | null) {
  const rows = await readPages<CustomCategory>((from, to) => client.from('expense_categories')
    .select('id,owner_id,space_id,entry_kind,name,active', { count: 'exact' }).order('id').range(from, to));
  return rows.filter(row => row.space_id ? row.space_id === spaceId : row.owner_id === userId);
}

async function readExpenses(client: Client, userId: string, spaceId: string | null, scope: Scope, period: Period) {
  const read = (shared: boolean) => readPages<Expense>((from, to) => {
    const query = client.from('expenses').select('id,owner_id,space_id,paid_by,occurred_on,amount,category,description,entry_kind,created_at', { count: 'exact' })
      .gte('occurred_on', period.start).lt('occurred_on', period.end).order('id').range(from, to);
    return shared ? query.eq('space_id', spaceId) : query.eq('owner_id', userId).is('space_id', null);
  });
  const [personal, shared, custom] = await Promise.all([
    scope !== 'shared' ? read(false) : [],
    spaceId && scope !== 'personal' ? read(true) : [],
    readCategories(client, userId, spaceId),
  ]);
  return [...personal, ...shared].map(item => expenseRow(item, custom));
}

async function readWork(client: Client, userId: string, { start, end }: Period): Promise<Movement[]> {
  const [ledger, platforms, receipts] = await Promise.all([
    readWorkLedger(client, userId, start, end),
    readPages<{ id: string; name: string }>((from, to) => client.from('courier_platforms').select('id,name', { count: 'exact' })
      .eq('user_id', userId).order('id').range(from, to)),
    readPages<{ id: string; description: string; amount: string; occurred_at: string; payment_method: string }>((from, to) =>
      client.from('courier_receipts').select('id,description,amount,occurred_at,payment_method', { count: 'exact' })
        .eq('user_id', userId).gte('occurred_at', start + 'T00:00:00-05:00').lt('occurred_at', end + 'T00:00:00-05:00')
        .order('id').range(from, to)),
  ]);
  const platform = new Map(platforms.map(item => [item.id, item.name]));
  const categories = new Map(ledger.categories.map(item => [item.id, item]));
  const recognized = recognizedEarnings(ledger);
  const rows: Movement[] = [];
  for (const item of recognized.earnings) {
    rows.push({ scope: 'work', source: 'earnings', id: 'earnings:' + item.id, day: item.earned_on, order: '',
      kind: 'income', amount: earningGross(item), description: platform.get(item.platform_id) ?? 'Ganancia',
      category: 'earning', label: 'Ganancia estimada' });
  }
  for (const item of recognized.confirmations) {
    rows.push({ scope: 'work', source: 'confirmation', id: 'confirmation:' + item.id, day: item.earned_on, order: '',
      kind: 'income', amount: cents(item.confirmed_amount), description: platform.get(item.platform_id) ?? 'Ganancia',
      category: 'earning', label: 'Ganancia confirmada' });
  }
  for (const item of ledger.expenses) {
    const category = categories.get(item.category_id);
    rows.push({ scope: 'work', source: 'expenses', id: 'work-expense:' + item.id, day: limaDay(item.occurred_at),
      order: item.occurred_at, kind: 'expense', amount: cents(item.amount), description: item.description,
      category: 'work:' + item.category_id, label: category?.name ?? 'Gasto de reparto', personalCost: category?.kind !== 'operational' });
  }
  for (const item of ledger.fuel) {
    rows.push({ scope: 'work', source: 'fuel', id: 'fuel:' + item.id, day: limaDay(item.occurred_at),
      order: item.occurred_at, kind: 'expense', amount: cents(item.amount), description: 'Combustible', category: 'fuel', label: 'Combustible' });
  }
  for (const item of receipts) {
    rows.push({ scope: 'work', source: 'receipts', id: 'receipts:' + item.id, day: limaDay(item.occurred_at),
      order: item.occurred_at, kind: 'cash', amount: cents(item.amount), description: item.description || 'Cobro',
      category: 'receipt', label: item.payment_method === 'cash' ? 'Cobro en efectivo' : 'Cobro online' });
  }
  return rows;
}

export async function readMovements(client: Client, userId: string, spaceId: string | null, scope: Scope, period: Period) {
  const [expenses, work] = await Promise.all([
    scope !== 'work' ? readExpenses(client, userId, spaceId, scope, period) : [],
    scope === 'work' || scope === 'all' ? readWork(client, userId, period) : [],
  ]);
  return [...expenses, ...work].sort((a, b) => b.day.localeCompare(a.day) || b.order.localeCompare(a.order) || a.id.localeCompare(b.id));
}

export async function ensureUnlinked(client: Client, id: string) {
  const [purchase, debt] = await Promise.all([
    client.from('shopping_items').select('id').eq('expense_id', id).maybeSingle(),
    client.from('finance_debt_payments').select('id').eq('expense_id', id).maybeSingle(),
  ]);
  if (purchase.error || debt.error) throw new Error('No pudimos comprobar los vínculos de este movimiento.');
  if (purchase.data) throw new Error('Este gasto está vinculado a una compra. Revísalo en Compras.');
  if (debt.data) throw new Error('Este gasto está vinculado a una cuota. Revísalo en Deudas y fondos.');
}
