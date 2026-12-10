'use client';
import { LoadingState, LoadError } from './load-state';
import { confirmAction } from './confirm-action';

import { AppDateInput, AppInput, AppLabel, AppSelect, type AppSelectOption } from './ui-fields';

import AppToast from './app-toast';
import { LavenderMonthPicker } from './lavender-ui';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { connect } from '../lib/supabase';
import { readPages } from '../lib/supabase-pages';
import { useMovementDraft } from './use-movement-draft';

type Client = NonNullable<ReturnType<typeof connect>>;
type Expense = {
  id: string; owner_id: string; space_id: string | null; paid_by: string;
  occurred_on: string; amount: string | number; category: string; description: string; entry_kind: 'expense' | 'income';
};
type CustomCategory = { id: string; owner_id: string; space_id: string | null; entry_kind: 'expense' | 'income'; name: string; active: boolean };


const categories: AppSelectOption[] = [
  { value: 'food', label: 'Comida' }, { value: 'home', label: 'Hogar' },
  { value: 'transport', label: 'Transporte' }, { value: 'health', label: 'Salud' },
  { value: 'fun', label: 'Ocio' }, { value: 'other', label: 'Otro' },
];
const incomeCategories: AppSelectOption[] = [
  { value: 'salary', label: 'Trabajo' }, { value: 'gift', label: 'Regalo' },
  { value: 'sale', label: 'Venta' }, { value: 'other', label: 'Otro' },
];
const scopes: AppSelectOption[] = [{ value: 'personal', label: 'Personal' }, { value: 'shared', label: 'En pareja' }];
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

export default function Expenses({ client, userId, spaceId, canEditHome, initialKind = null, viewScope = 'all', initialScope = 'personal', mode = 'history', onHistory, onRegister }: {
  client: Client; userId: string; spaceId: string | null; canEditHome: boolean;
  initialKind?: 'expense' | 'income' | null; viewScope?: 'all' | 'personal' | 'shared'; initialScope?: 'personal' | 'shared';
  mode?: 'register' | 'history'; onHistory?: () => void; onRegister?: () => void;
}) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [customCategories, setCustomCategories] = useState<CustomCategory[]>([]);
  const [members, setMembers] = useState<string[]>([userId]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [busy, setBusy] = useState(false);
  const operationRunning = useRef(false);
  const [message, setMessage] = useState('');
  const [screen, setScreen] = useState<'list' | 'new' | 'categories' | 'edit'>(mode === 'register' || initialKind ? 'new' : 'list');
  const [manageKind, setManageKind] = useState<'expense' | 'income'>('expense');
  const [manageScope, setManageScope] = useState<'personal' | 'shared'>('personal');
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [editingCategoryName, setEditingCategoryName] = useState('');
  const [entryKind, setEntryKind] = useState<'expense' | 'income'>(initialKind ?? 'expense');
  const [scope, setScope] = useState(initialScope);
  const [category, setCategory] = useState(initialKind === 'income' ? 'salary' : 'food');
  const [paidBy, setPaidBy] = useState(userId);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCategory, setEditCategory] = useState('food');
  const [editPaidBy, setEditPaidBy] = useState(userId);
  const [month, setMonth] = useState(() => todayInLima().slice(0, 7));
  const [categoryFilter, setCategoryFilter] = useState('all');
  const draftKey = 'ourspace:movement:' + userId + ':' + (initialScope === 'shared' ? spaceId : 'personal') + ':' + entryKind;
  const draft = useMovementDraft(draftKey);
  const formRef = useRef<HTMLFormElement>(null);
  const saveDraft = (patch: Record<string,string> = {}) => { if (!formRef.current) return; draft.save({ ...Object.fromEntries(Array.from(new FormData(formRef.current).entries()).map(([key,value]) => [key,String(value)])), ...patch }); };
  useEffect(() => { if (!draft.ready) return; const frame=window.requestAnimationFrame(() => { setCategory(draft.values.category ?? (entryKind === 'income' ? 'salary' : 'food')); setPaidBy(draft.values.paid_by ?? userId); }); return () => window.cancelAnimationFrame(frame); },[draft.ready, draft.values, entryKind, userId]);
  const editHeading = useRef<HTMLHeadingElement>(null);
  const generation = useRef(0);
  const [loadedMonth, setLoadedMonth] = useState('');
  const [categoriesUnavailable, setCategoriesUnavailable] = useState(false);
  useEffect(() => { if (screen === 'edit') editHeading.current?.focus(); }, [screen]);

  const refresh = useCallback(async () => {
    const request = ++generation.current;
    const end = new Date(`${month}-01T12:00:00Z`); end.setUTCMonth(end.getUTCMonth() + 1);
    const [list, household, categoryList] = await Promise.all([
      readPages<Expense>((from, to) => {
        let query = client.from('expenses').select('id,owner_id,space_id,paid_by,occurred_on,amount,category,description,entry_kind', { count: 'exact' }).gte('occurred_on', `${month}-01`).lt('occurred_on', end.toISOString().slice(0, 10));
        if (viewScope === 'personal') query = query.is('space_id', null);
        if (viewScope === 'shared') query = query.eq('space_id', spaceId ?? '00000000-0000-0000-0000-000000000000');
        return query.order('occurred_on', { ascending: false }).order('id').range(from, to);
      }).then(data => ({ data, error: null })),
      spaceId ? client.rpc('household_member_ids') : Promise.resolve({ data: [userId], error: null }),
      readPages<CustomCategory>((from, to) => client.from('expense_categories').select('id,owner_id,space_id,entry_kind,name,active', { count: 'exact' }).order('id').range(from, to)).then(data => ({ data, error: null })).catch(error => ({ data: null, error })),
    ]);
    if (request !== generation.current) return;
    if (list.error || household.error) throw list.error ?? household.error;
    setCategoriesUnavailable(Boolean(categoryList.error));
    setExpenses((list.data ?? []).filter((item) => item.space_id === null || item.space_id === spaceId));
    setMembers(household.data ?? [userId]);
    if (categoryList.data) setCustomCategories(categoryList.data);
    setLoadedMonth(month);
    setLoaded(true); setLoadError(false);
  }, [client, spaceId, userId, month, viewScope]);

  useEffect(() => {
    const update = () => { void refresh().catch(() => { setLoadError(true); setMessage('No se pudieron cargar los movimientos. Revisa tu conexión e inténtalo nuevamente.'); }); };
    const first = window.setTimeout(update, 0);
    const timer = window.setInterval(() => { if (!document.hidden) update(); }, 30000);
    window.addEventListener('focus', update);
    const invalidate = () => { generation.current++; };
    return () => { invalidate(); window.clearTimeout(first); window.clearInterval(timer); window.removeEventListener('focus', update); };
  }, [refresh]);

  const payerOptions: AppSelectOption[] = members.map((id) => ({ value: id, label: id === userId ? 'Yo (esta cuenta)' : 'Mi pareja (la otra cuenta)' }));
  const payerName = (id: string) => id === userId ? 'Yo' : members.includes(id) ? 'Mi pareja' : 'Mi expareja';
  const monthlyExpenses = expenses.filter((item) => item.occurred_on.startsWith(month));
  const totalPersonal = monthlyExpenses.filter((item) => !item.space_id).reduce((sum, item) => sum + cents(item.amount) * (item.entry_kind === 'income' ? 1 : -1), 0);
  const totalShared = monthlyExpenses.filter((item) => item.space_id).reduce((sum, item) => sum + cents(item.amount) * (item.entry_kind === 'income' ? 1 : -1), 0);
  const visibleExpenses = monthlyExpenses.filter((item) =>
    (viewScope === 'all' || (viewScope === 'personal' ? !item.space_id : Boolean(item.space_id))) &&
    (categoryFilter === 'all' || item.category === categoryFilter));
  const categoryOptions = (kind: 'expense' | 'income', targetScope: 'personal' | 'shared', includeInactive = false): AppSelectOption[] => {
    const included = kind === 'income' ? incomeCategories : categories;
    const custom = customCategories.filter((item) => item.entry_kind === kind && item.space_id === (targetScope === 'shared' ? spaceId : null)
      && (includeInactive || item.active)).map((item) => ({ value: `custom:${item.id}`, label: item.name }));
    return [...included, ...custom];
  };
  const categoryLabel = (value: string, kind: 'expense' | 'income') => {
    if (value.startsWith('custom:')) return customCategories.find((item) => `custom:${item.id}` === value)?.name ?? 'Categoría archivada';
    return (kind === 'income' ? incomeCategories : categories).find((item) => item.value === value)?.label ?? 'Otro';
  };
  const filterOptions: AppSelectOption[] = [{ value: 'all', label: 'Todas las categorías' },
    ...[...categories, ...incomeCategories.filter((item) => !categories.some((category) => category.value === item.value)),
      ...customCategories.map((item) => ({ value: `custom:${item.id}`, label: item.name }))]
      .filter((item, index, list) => list.findIndex((other) => other.value === item.value) === index)];

  async function act(operation: () => Promise<void>) {
    if (operationRunning.current) return;
    operationRunning.current = true;
    setBusy(true);
    setMessage('');
    try { await operation(); await refresh(); }
    catch { setMessage('No se pudo guardar el movimiento. Comprueba los datos y la conexión.'); }
    finally { operationRunning.current = false; setBusy(false); }
  }

  function chooseScope(next: 'personal' | 'shared') {
    setScope(next);
    if (!categoryOptions(entryKind, next).some((option) => option.value === category)) {
      setCategory(entryKind === 'income' ? 'salary' : 'food');
    }
  }

  function openCategoryManager() {
    setManageKind(entryKind);
    setManageScope(scope === 'shared' && spaceId && canEditHome ? 'shared' : 'personal');
    setEditingCategoryId(null);
    setScreen('categories');
  }

  async function addCustomCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const name = String(new FormData(form).get('name') ?? '').trim();
    if (!name) return;
    setBusy(true);
    setMessage('');
    try {
      const { data, error } = await client.from('expense_categories').insert({
        owner_id: userId, space_id: manageScope === 'shared' ? spaceId : null,
        entry_kind: manageKind, name,
      }).select('id').single();
      if (error) {
        setMessage(error.code === '23505' ? 'Ya existe una categoría con ese nombre.' : 'No se pudo guardar la categoría.');
        return;
      }
      await refresh();
      setEntryKind(manageKind);
      setScope(manageScope);
      setCategory(`custom:${data.id}`);
      saveDraft({ category: `custom:${data.id}`, scope: manageScope });
      try { const targetKey='ourspace:movement:'+userId+':'+(initialScope === 'shared' ? spaceId : 'personal')+':'+manageKind; const values=formRef.current ? Object.fromEntries(Array.from(new FormData(formRef.current).entries()).map(([key,value])=>[key,String(value)])) : {}; sessionStorage.setItem(targetKey,JSON.stringify({ expires:Date.now()+7*86400000,values:{...values,category:`custom:${data.id}`,scope:manageScope} })); } catch {}
      setCategoryFilter('all');
      form.reset();
      setScreen('new');
      setMessage('Categoría agregada y seleccionada.');
    } catch {
      setMessage('No se pudo guardar la categoría. Revisa tu conexión.');
    } finally { setBusy(false); }
  }

  async function renameCustomCategory(event: FormEvent<HTMLFormElement>, item: CustomCategory) {
    event.preventDefault();
    const name = editingCategoryName.trim();
    if (!name) return;
    setBusy(true);
    setMessage('');
    try {
      const { data, error } = await client.from('expense_categories').update({ name }).eq('id', item.id).select('id').maybeSingle();
      if (error || !data) {
        setMessage(error?.code === '23505' ? 'Ya existe una categoría con ese nombre.' : 'No se pudo actualizar la categoría.');
        return;
      }
      await refresh();
      setEditingCategoryId(null);
      setMessage('Categoría actualizada.');
    } catch { setMessage('No se pudo actualizar la categoría. Revisa tu conexión.'); }
    finally { setBusy(false); }
  }

  async function toggleCustomCategory(item: CustomCategory) {
    setBusy(true);
    setMessage('');
    try {
      const { data, error } = await client.from('expense_categories').update({ active: !item.active }).eq('id', item.id).select('id').maybeSingle();
      if (error || !data) throw error ?? new Error('Category unavailable');
      await refresh();
      if (item.active && category === `custom:${item.id}`) setCategory(entryKind === 'income' ? 'salary' : 'food');
      setMessage(item.active ? 'Categoría archivada; los movimientos anteriores la conservan.' : 'Categoría restaurada.');
    } catch { setMessage('No se pudo actualizar la categoría. Revisa tu conexión.'); }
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
      form.reset(); draft.clear();
      setMonth(String(data.get('occurred_on')).slice(0, 7));
      setCategoryFilter('all');
      setScope(initialScope); setCategory(entryKind === 'income' ? 'salary' : 'food'); setPaidBy(userId); setScreen(mode === 'register' ? 'new' : 'list');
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
      setEditingId(null); setScreen('list');
      setMessage('Movimiento actualizado.');
    });
  }

  return <section className="expenses-panel lav-expenses">
    <div className="lav-page-heading"><h2>{mode === 'register' ? 'Ingreso o gasto' : 'Tu historial'}</h2><p>{mode === 'register' ? 'Registra el importe en pocos pasos.' : 'Consulta y corrige tus movimientos de cada mes.'}</p></div>
    {loadError && <LoadError busy={retrying} onRetry={() => { setRetrying(true); void refresh().catch(() => setLoadError(true)).finally(() => setRetrying(false)); }} />}
    {message && <AppToast message={message} setMessage={setMessage} />}
    <div className="expense-screen-link">{mode === 'register' ? <button type="button" className="secondary" onClick={() => onHistory ? onHistory() : setScreen('list')}>Ver historial completo →</button>
      : <button type="button" className="secondary" onClick={() => onRegister ? onRegister() : setScreen('new')}>+ Registrar movimiento</button>}</div>
    {categoriesUnavailable && <LoadError onRetry={() => { void refresh().catch(() => setLoadError(true)); }}>Tus movimientos están disponibles, pero no pudimos cargar las categorías personalizadas.</LoadError>}
    {screen === 'list' && <>
      <LavenderMonthPicker month={month} onMonth={(next) => { setMonth(next); setEditingId(null); }} />
      <div className="lav-expense-tools"><AppSelect label="Categoría" name="category_filter" value={categoryFilter}
        options={filterOptions} onValueChange={setCategoryFilter} /></div>
      <div className="expense-totals">
        {(viewScope === 'all' || viewScope === 'personal') && <p><strong>Balance personal del mes</strong><span>{!loaded || loadedMonth !== month ? '—' : money.format(totalPersonal / 100)}</span></p>}
        {(viewScope === 'all' || viewScope === 'shared') && <p><strong>Balance en pareja del mes</strong><span>{!loaded || loadedMonth !== month ? '—' : money.format(totalShared / 100)}</span></p>}
      </div>
    </>}
        {(screen === 'new' || screen === 'categories') && <>
      <div className="entry-kind-switch" role="group" aria-label="Tipo de movimiento" hidden={screen === 'categories'}>
        <button type="button" className={entryKind === 'expense' ? '' : 'secondary'} aria-pressed={entryKind === 'expense'} onClick={() => { setEntryKind('expense'); setCategory('food'); }}>Gasto</button>
        <button type="button" className={entryKind === 'income' ? '' : 'secondary'} aria-pressed={entryKind === 'income'} onClick={() => { setEntryKind('income'); setCategory('salary'); }}>Ingreso</button>
      </div>
      {!draft.ready ? <LoadingState label="Recuperando tu registro…" /> : <form key={draftKey} ref={formRef} className="expense-form" hidden={screen === 'categories'} onSubmit={addExpense} onChange={() => { window.setTimeout(() => saveDraft(), 0); }}>
        <AppLabel>Descripción<AppInput name="description" maxLength={200} defaultValue={draft.values.description ?? ''} required placeholder={entryKind === 'income' ? '¿De dónde vino?' : '¿En qué gastaron?'} /></AppLabel>
        <AppLabel>Importe (PEN)<AppInput name="amount" type="number" min="0.01" step="0.01" defaultValue={draft.values.amount ?? ''} required /></AppLabel>
        <AppSelect label="Ámbito" name="scope" value={scope} options={viewScope === 'personal' ? scopes.slice(0, 1) : viewScope === 'shared' ? scopes.slice(1) : canEditHome ? scopes : scopes.slice(0, 1)} onValueChange={(value) => chooseScope(value as 'personal' | 'shared')} />
        {scope === 'shared' && canEditHome && <AppSelect label={entryKind === 'income' ? '¿Quién recibió?' : '¿Quién pagó?'} name="paid_by" value={paidBy} options={payerOptions} onValueChange={(value) => { setPaidBy(value); saveDraft({paid_by:value}); }} />}
        <details className="expense-extras"><summary>Fecha y categoría <span>{categoryLabel(category, entryKind)}</span></summary><div className="expense-date-category" aria-label="Fecha y categoría">
          <AppLabel>Fecha<AppDateInput name="occurred_on" defaultValue={draft.values.occurred_on ?? todayInLima()} onChange={(value) => saveDraft({occurred_on: value ?? ''})} required /></AppLabel>
          <div className="expense-category-control">
            <AppSelect label="Categoría" name="category" value={category} options={categoryOptions(entryKind, scope)} onValueChange={(value) => { setCategory(value); saveDraft({category:value}); }} />
            <button type="button" className="expense-manage-categories" onClick={openCategoryManager}>+ Administrar categorías</button>
          </div>
        </div></details>
        <button disabled={busy}>Guardar {entryKind === 'income' ? 'ingreso' : 'gasto'}</button>
        <p className="app-field-description">El borrador se conserva en esta sesión del navegador hasta que guardes el movimiento.</p>
      </form>}
      {screen === 'categories' && <section className="expense-category-manager" aria-labelledby="expense-category-title">
        <button type="button" className="text-button" onClick={() => setScreen('new')}>← Volver al registro</button>
        <div><h2 id="expense-category-title">Administra tus categorías</h2><p>Crea, renombra o archiva categorías para tener tus movimientos más ordenados.</p></div>
        <div className="expense-category-kind" role="group" aria-label="Tipo de categoría">
          <button type="button" className={manageKind === 'expense' ? '' : 'secondary'} aria-pressed={manageKind === 'expense'} onClick={() => setManageKind('expense')}>Gastos</button>
          <button type="button" className={manageKind === 'income' ? '' : 'secondary'} aria-pressed={manageKind === 'income'} onClick={() => setManageKind('income')}>Ingresos</button>
        </div>
        <div className="expense-category-scopes" role="group" aria-label="Categorías para">
          <button type="button" aria-pressed={manageScope === 'personal'} onClick={() => { setManageScope('personal'); setEditingCategoryId(null); }}>Solo para mí</button>
          {canEditHome && spaceId && <button type="button" aria-pressed={manageScope === 'shared'} onClick={() => { setManageScope('shared'); setEditingCategoryId(null); }}>En pareja</button>}
        </div>
        <section className="expense-category-defaults" aria-label="Categorías incluidas">
          <h3>Categorías incluidas</h3><p>Ya puedes usarlas al registrar.</p><div className="expense-category-chips">{(manageKind === 'income' ? incomeCategories : categories).map((item) => <span key={item.value}>{item.label}</span>)}</div>
        </section>
        <form className="expense-category-add" onSubmit={addCustomCategory}>
          <AppLabel>Nueva categoría<AppInput name="name" maxLength={40} required placeholder={manageKind === 'income' ? 'Ej. Reembolso' : 'Ej. Mascotas'} /></AppLabel>
          <button disabled={busy || categoriesUnavailable}>+ Agregar</button>
        </form>
        <div className="expense-category-list-heading"><h3>{manageScope === 'shared' ? 'Creadas en pareja' : 'Creadas por ti'}</h3><span>{customCategories.filter((item) => item.entry_kind === manageKind && item.space_id === (manageScope === 'shared' ? spaceId : null)).length}</span></div>
        {customCategories.filter((item) => item.entry_kind === manageKind && item.space_id === (manageScope === 'shared' ? spaceId : null))
          .sort((a, b) => a.name.localeCompare(b.name, 'es'))
          .map((item) => <article className="expense-category-item" key={item.id}>
            {editingCategoryId === item.id ? <form className="expense-category-rename" onSubmit={(event) => renameCustomCategory(event, item)}>
              <AppLabel>Nombre<AppInput value={editingCategoryName} onChange={(event) => setEditingCategoryName(event.currentTarget.value)} maxLength={40} required /></AppLabel>
              <button disabled={busy}>Guardar</button><button type="button" className="secondary" onClick={() => setEditingCategoryId(null)}>Cancelar</button>
            </form> : <>
              <div><strong>{item.name}</strong><small>{item.active ? 'Disponible en el selector' : 'Archivada · se conserva en el historial'}</small></div>
              <div className="expense-category-item-actions">
                <button type="button" className="secondary" disabled={!item.active} onClick={() => { setEditingCategoryId(item.id); setEditingCategoryName(item.name); }}>Editar nombre</button>
                <button type="button" className="secondary" disabled={busy} onClick={() => { void toggleCustomCategory(item); }}>{item.active ? 'Archivar' : 'Restaurar'}</button>
              </div>
            </>}
          </article>)}
        {customCategories.every((item) => item.entry_kind !== manageKind || item.space_id !== (manageScope === 'shared' ? spaceId : null))
          && <p className="expense-category-empty">Aún no agregas categorías. Puedes crear la primera arriba.</p>}
      </section>}
    </>}
    {screen === 'list' && (!loaded || loadedMonth !== month ? (!loadError && <LoadingState label="Cargando movimientos…" />)
      : visibleExpenses.length === 0 ? <div className="lav-expense-empty"><p>No hay movimientos {viewScope === 'shared' ? 'en pareja' : viewScope === 'personal' ? 'personales' : ''} en este mes.</p>
      <button type="button" onClick={() => setScreen('new')}>Registrar el primero</button></div> :
      <ul className="lav-expense-list">{visibleExpenses.map((item) => <li key={item.id}>
        <div className="lav-expense-row"><span className="lav-expense-icon" aria-hidden="true">{item.entry_kind === 'income' ? '+' : '−'}</span>
          <div className="lav-expense-description"><strong>{item.description}</strong><small>{dateFormat.format(new Date(`${item.occurred_on}T00:00:00Z`))} · {categoryLabel(item.category, item.entry_kind)}</small>
            {item.space_id && <small>{item.entry_kind === 'income' ? 'Recibió' : 'Pagó'}: {payerName(item.paid_by)}</small>}</div>
          <strong className="lav-expense-amount">{item.entry_kind === 'income' ? '+' : '−'}{money.format(cents(item.amount) / 100)}</strong></div>
        <div className="expense-actions"><button type="button" disabled={busy || Boolean(item.space_id && !canEditHome)}
          aria-expanded={editingId === item.id} onClick={() => {
            if (editingId === item.id) setEditingId(null);
            else { setEditingId(item.id); setEditCategory(item.category); setEditPaidBy(item.paid_by); setScreen('edit'); window.scrollTo({ top: 0, behavior: 'auto' }); }
          }}>{editingId === item.id ? 'Cerrar edición' : 'Editar'}</button>
          <button type="button" disabled={busy || Boolean(item.space_id && !canEditHome)} onClick={async () => {
            if (!await confirmAction(`¿Eliminar este ${item.entry_kind === 'income' ? 'ingreso' : 'gasto'}?`)) return;
            void act(async () => {
              const { data, error } = await client.from('expenses').delete().eq('id', item.id).select('id').maybeSingle();
              if (error || !data) throw error ?? new Error('Expense unavailable');
              setMessage('Movimiento eliminado.');
            });
          }}>Eliminar</button></div>
      </li>)}</ul>)}
    {screen === 'edit' && editingId && expenses.filter((item) => item.id === editingId).map((item) =>
      <section key={item.id} className="expense-edit-panel"><button type="button" className="text-button" onClick={() => setScreen('list')}>← Volver al historial</button><h2 tabIndex={-1} ref={editHeading}>Editar: {item.description}</h2>
        <form className="expense-form expense-edit" onSubmit={(event) => saveExpense(event, item)}>
          <AppLabel>Descripción<AppInput name="description" maxLength={200} defaultValue={item.description} required /></AppLabel>
          <AppLabel>Importe (PEN)<AppInput name="amount" type="number" min="0.01" step="0.01" defaultValue={item.amount} required /></AppLabel>
          <AppLabel>Fecha<AppDateInput name="occurred_on" defaultValue={item.occurred_on} required /></AppLabel>
          <AppSelect label="Categoría" name="category" value={editCategory} options={categoryOptions(item.entry_kind, item.space_id ? 'shared' : 'personal', true)} onValueChange={setEditCategory} />
          {item.space_id && <AppSelect label={item.entry_kind === 'income' ? '¿Quién recibió?' : '¿Quién pagó?'} name="paid_by" value={editPaidBy}
            options={members.includes(item.paid_by) ? payerOptions : [...payerOptions, { value: item.paid_by, label: 'Mi expareja' }]}
            onValueChange={setEditPaidBy} />}
          <button disabled={busy}>Guardar cambios</button>
        </form></section>)}
  </section>;
}
