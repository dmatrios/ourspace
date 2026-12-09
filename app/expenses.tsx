'use client';

import { AppDateInput, AppInput, AppLabel } from './ui-fields';
import AppToast from './app-toast';
import { LavenderMonthPicker } from './lavender-ui';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import PixelSelect, { type PixelSelectOption } from './pixel-select';
import { connect } from '../lib/supabase';

type Client = NonNullable<ReturnType<typeof connect>>;
type Expense = {
  id: string; owner_id: string; space_id: string | null; paid_by: string;
  occurred_on: string; amount: string | number; category: string; description: string; entry_kind: 'expense' | 'income';
};

const categories: PixelSelectOption[] = [
  { value: 'food', label: 'Comida' }, { value: 'home', label: 'Hogar' },
  { value: 'transport', label: 'Transporte' }, { value: 'health', label: 'Salud' },
  { value: 'fun', label: 'Ocio' }, { value: 'other', label: 'Otro' },
];
const incomeCategories: PixelSelectOption[] = [
  { value: 'salary', label: 'Trabajo' }, { value: 'gift', label: 'Regalo' },
  { value: 'sale', label: 'Venta' }, { value: 'other', label: 'Otro' },
];
const scopes: PixelSelectOption[] = [{ value: 'personal', label: 'Personal' }, { value: 'shared', label: 'En pareja' }];
const money = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });
const dateFormat = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeZone: 'UTC' });

function cents(value: string | number): number {
  const [units, decimals = ''] = String(value).split('.');
  return Number(units) * 100 + Number(decimals.padEnd(2, '0').slice(0, 2));
}

function todayInLima(): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export default function Expenses({ client, userId, spaceId, canEditHome, initialKind = null, viewScope = 'all', initialScope = 'personal' }: {
  client: Client; userId: string; spaceId: string | null; canEditHome: boolean;
  initialKind?: 'expense' | 'income' | null; viewScope?: 'all' | 'personal' | 'shared'; initialScope?: 'personal' | 'shared';
}) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [members, setMembers] = useState<string[]>([userId]);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [screen, setScreen] = useState<'list' | 'new'>(initialKind ? 'new' : 'list');
  const [entryKind, setEntryKind] = useState<'expense' | 'income'>(initialKind ?? 'expense');
  const [scope, setScope] = useState(initialScope);
  const [category, setCategory] = useState(initialKind === 'income' ? 'salary' : 'food');
  const [paidBy, setPaidBy] = useState(userId);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCategory, setEditCategory] = useState('food');
  const [editPaidBy, setEditPaidBy] = useState(userId);
  const [month, setMonth] = useState(() => todayInLima().slice(0, 7));
  const [categoryFilter, setCategoryFilter] = useState('all');

  const refresh = useCallback(async () => {
    const [list, household] = await Promise.all([
      client.from('expenses').select('id,owner_id,space_id,paid_by,occurred_on,amount,category,description,entry_kind')
        .order('occurred_on', { ascending: false }),
      spaceId ? client.rpc('household_member_ids') : Promise.resolve({ data: [userId], error: null }),
    ]);
    if (list.error || household.error) throw list.error ?? household.error;
    setExpenses((list.data ?? []).filter((item) => item.space_id === null || item.space_id === spaceId));
    setMembers(household.data ?? [userId]);
    setLoaded(true);
  }, [client, spaceId, userId]);

  useEffect(() => {
    const update = () => { void refresh().catch(() => { setLoaded(true); setMessage('No se pudieron cargar los movimientos. Revisa tu conexión o la migración.'); }); };
    const first = window.setTimeout(update, 0);
    const timer = window.setInterval(() => { if (!document.hidden) update(); }, 5000);
    window.addEventListener('focus', update);
    return () => { window.clearTimeout(first); window.clearInterval(timer); window.removeEventListener('focus', update); };
  }, [refresh]);

  const payerOptions: PixelSelectOption[] = members.map((id) => ({ value: id, label: id === userId ? 'Yo (esta cuenta)' : 'Mi pareja (la otra cuenta)' }));
  const payerName = (id: string) => id === userId ? 'Yo' : members.includes(id) ? 'Mi pareja' : 'Mi expareja';
  const monthlyExpenses = expenses.filter((item) => item.occurred_on.startsWith(month));
  const totalPersonal = monthlyExpenses.filter((item) => !item.space_id).reduce((sum, item) => sum + cents(item.amount) * (item.entry_kind === 'income' ? 1 : -1), 0);
  const totalShared = monthlyExpenses.filter((item) => item.space_id).reduce((sum, item) => sum + cents(item.amount) * (item.entry_kind === 'income' ? 1 : -1), 0);
  const visibleExpenses = monthlyExpenses.filter((item) =>
    (viewScope === 'all' || (viewScope === 'personal' ? !item.space_id : Boolean(item.space_id))) &&
    (categoryFilter === 'all' || item.category === categoryFilter));
  const filterOptions: PixelSelectOption[] = [{ value: 'all', label: 'Todas las categorías' },
    ...[...categories, ...incomeCategories.filter((item) => !categories.some((category) => category.value === item.value))]];

  async function act(operation: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try { await operation(); await refresh(); }
    catch { setMessage('No se pudo guardar el movimiento. Comprueba los datos y la conexión.'); }
    finally { setBusy(false); }
  }

  function addExpense(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const amount = String(data.get('amount') ?? '');
    if (!/^\d+(\.\d{1,2})?$/.test(amount) || cents(amount) < 1) {
      setMessage('Escribe un importe positivo con hasta dos decimales.'); return;
    }
    void act(async () => {
      const { error } = await client.from('expenses').insert({
        owner_id: userId,
        space_id: scope === 'shared' && canEditHome ? spaceId : null,
        paid_by: scope === 'shared' && canEditHome ? paidBy : userId,
        occurred_on: data.get('occurred_on'), amount, category, entry_kind: entryKind,
        description: String(data.get('description') ?? '').trim(),
      });
      if (error) throw error;
      form.reset();
      setMonth(String(data.get('occurred_on')).slice(0, 7));
      setCategoryFilter('all');
      setScope(initialScope); setCategory(entryKind === 'income' ? 'salary' : 'food'); setPaidBy(userId); setScreen('list');
      setMessage(entryKind === 'income' ? 'Ingreso registrado.' : 'Gasto registrado.');
    });
  }

  function saveExpense(event: FormEvent<HTMLFormElement>, item: Expense) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const amount = String(data.get('amount') ?? '');
    if (!/^\d+(\.\d{1,2})?$/.test(amount) || cents(amount) < 1) {
      setMessage('Escribe un importe positivo con hasta dos decimales.'); return;
    }
    void act(async () => {
      const { data: saved, error } = await client.from('expenses').update({
        occurred_on: data.get('occurred_on'), amount, category: editCategory,
        paid_by: item.space_id ? editPaidBy : userId,
        description: String(data.get('description') ?? '').trim(),
      }).eq('id', item.id).select('id').maybeSingle();
      if (error || !saved) throw error ?? new Error('Expense unavailable');
      setMonth(String(data.get('occurred_on')).slice(0, 7));
      setCategoryFilter('all');
      setEditingId(null);
      setMessage('Movimiento actualizado.');
    });
  }

  return <section className="expenses-panel lav-expenses">
    <div className="lav-page-heading"><h2>Gastos e ingresos</h2><p>Consulta y corrige tus movimientos de cada mes.</p></div>
    {message && <AppToast message={message} setMessage={setMessage} />}
    <nav className="lav-switch" aria-label="Pantallas de movimientos">
      <button type="button" aria-current={screen === 'list' ? 'page' : undefined} onClick={() => setScreen('list')}>Historial</button>
      <button type="button" aria-current={screen === 'new' ? 'page' : undefined} onClick={() => setScreen('new')}>+ Registrar</button>
    </nav>
    {screen === 'list' && <>
      <LavenderMonthPicker month={month} onMonth={(next) => { setMonth(next); setEditingId(null); }} />
      <div className="lav-expense-tools"><PixelSelect label="Categoría" name="category_filter" value={categoryFilter}
        options={filterOptions} onValueChange={setCategoryFilter} /></div>
      <div className="expense-totals">
        {(viewScope === 'all' || viewScope === 'personal') && <p><strong>Balance personal del mes</strong><span>{money.format(totalPersonal / 100)}</span></p>}
        {(viewScope === 'all' || viewScope === 'shared') && <p><strong>Balance en pareja del mes</strong><span>{money.format(totalShared / 100)}</span></p>}
      </div>
    </>}
    {screen === 'new' && <><div className="entry-kind-switch" role="group" aria-label="Tipo de movimiento">
      <button type="button" className={entryKind === 'expense' ? '' : 'secondary'} aria-pressed={entryKind === 'expense'} onClick={() => { setEntryKind('expense'); setCategory('food'); }}>Gasto</button>
      <button type="button" className={entryKind === 'income' ? '' : 'secondary'} aria-pressed={entryKind === 'income'} onClick={() => { setEntryKind('income'); setCategory('salary'); }}>Ingreso</button>
    </div><form className="expense-form" onSubmit={addExpense}>
      <AppLabel>Descripción<AppInput name="description" maxLength={200} required placeholder={entryKind === 'income' ? '¿De dónde vino?' : '¿En qué gastaron?'} /></AppLabel>
      <AppLabel>Importe (PEN)<AppInput name="amount" type="number" min="0.01" step="0.01" required /></AppLabel>
      <PixelSelect label="Ámbito" name="scope" value={scope} options={viewScope === 'personal' ? scopes.slice(0, 1) : viewScope === 'shared' ? scopes.slice(1) : canEditHome ? scopes : scopes.slice(0, 1)} onValueChange={(value) => setScope(value as 'personal' | 'shared')} />
      {scope === 'shared' && canEditHome && <PixelSelect label={entryKind === 'income' ? '¿Quién recibió?' : '¿Quién pagó?'} name="paid_by" value={paidBy} options={payerOptions} onValueChange={setPaidBy} />}
      <details className="expense-more"><summary>Fecha y categoría</summary><div>
        <AppLabel>Fecha<AppDateInput name="occurred_on" defaultValue={todayInLima()} required /></AppLabel>
        <PixelSelect label="Categoría" name="category" value={category} options={entryKind === 'income' ? incomeCategories : categories} onValueChange={setCategory} />
      </div></details>
      <button disabled={busy}>Guardar {entryKind === 'income' ? 'ingreso' : 'gasto'}</button>
    </form></>}
    {screen === 'list' && (!loaded ? <div role="status" className="lav-expense-loading"><div className="lav-skeleton" /><div className="lav-skeleton" /><span className="visually-hidden">Cargando movimientos…</span></div>
      : visibleExpenses.length === 0 ? <div className="lav-expense-empty"><p>No hay movimientos {viewScope === 'shared' ? 'en pareja' : viewScope === 'personal' ? 'personales' : ''} en este mes.</p>
      <button type="button" onClick={() => setScreen('new')}>Registrar el primero</button></div> :
      <ul className="lav-expense-list">{visibleExpenses.map((item) => <li key={item.id}>
        <div className="lav-expense-row"><span className="lav-expense-icon" aria-hidden="true">{item.entry_kind === 'income' ? '+' : '−'}</span>
          <div className="lav-expense-description"><strong>{item.description}</strong><small>{dateFormat.format(new Date(`${item.occurred_on}T00:00:00Z`))} · {(item.entry_kind === 'income' ? incomeCategories : categories).find((option) => option.value === item.category)?.label ?? 'Otro'}</small>
            {item.space_id && <small>{item.entry_kind === 'income' ? 'Recibió' : 'Pagó'}: {payerName(item.paid_by)}</small>}</div>
          <strong className="lav-expense-amount">{item.entry_kind === 'income' ? '+' : '−'}{money.format(cents(item.amount) / 100)}</strong></div>
        <div className="expense-actions"><button type="button" disabled={busy || Boolean(item.space_id && !canEditHome)}
          aria-expanded={editingId === item.id} onClick={() => {
            if (editingId === item.id) setEditingId(null);
            else { setEditingId(item.id); setEditCategory(item.category); setEditPaidBy(item.paid_by); }
          }}>{editingId === item.id ? 'Cerrar edición' : 'Editar'}</button>
          <button type="button" disabled={busy || Boolean(item.space_id && !canEditHome)} onClick={() => {
            if (!window.confirm(`¿Eliminar este ${item.entry_kind === 'income' ? 'ingreso' : 'gasto'}?`)) return;
            void act(async () => {
              const { data, error } = await client.from('expenses').delete().eq('id', item.id).select('id').maybeSingle();
              if (error || !data) throw error ?? new Error('Expense unavailable');
              setMessage('Movimiento eliminado.');
            });
          }}>Eliminar</button></div>
      </li>)}</ul>)}
    {screen === 'list' && editingId && expenses.filter((item) => item.id === editingId).map((item) =>
      <section key={item.id} className="expense-edit-panel"><h2>Editar: {item.description}</h2>
        <form className="expense-form expense-edit" onSubmit={(event) => saveExpense(event, item)}>
          <AppLabel>Descripción<AppInput name="description" maxLength={200} defaultValue={item.description} required /></AppLabel>
          <AppLabel>Importe (PEN)<AppInput name="amount" type="number" min="0.01" step="0.01" defaultValue={item.amount} required /></AppLabel>
          <AppLabel>Fecha<AppDateInput name="occurred_on" defaultValue={item.occurred_on} required /></AppLabel>
          <PixelSelect label="Categoría" name="category" value={editCategory} options={item.entry_kind === 'income' ? incomeCategories : categories} onValueChange={setEditCategory} />
          {item.space_id && <PixelSelect label={item.entry_kind === 'income' ? '¿Quién recibió?' : '¿Quién pagó?'} name="paid_by" value={editPaidBy}
            options={members.includes(item.paid_by) ? payerOptions : [...payerOptions, { value: item.paid_by, label: 'Mi expareja' }]}
            onValueChange={setEditPaidBy} />}
          <button disabled={busy}>Guardar cambios</button>
        </form></section>)}
  </section>;
}
