'use client';
import './styles/shopping.css';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { connect } from '../lib/supabase';
import { allRows } from '../lib/supabase-pages';
import { moneyFromCents } from './lavender-money';
import { AppInput, AppLabel, AppSelect } from './ui-fields';
import { LavenderIcon } from './lavender-ui';
import { LoadingState, LoadError } from './load-state';

type Client = NonNullable<ReturnType<typeof connect>>;
type Plan = { id: string; owner_id: string; space_id: string | null; cadence: 'fortnightly' | 'monthly'; starts_on: string; budget: string };
type Item = { id: string; plan_id: string; title: string; estimated_amount: string; expense_id: string | null };
type Movement = { space_id: string | null; amount: string; entry_kind: 'income' | 'expense'; occurred_on: string };
const categories = [{ value: 'food', label: 'Alimentos' }, { value: 'home', label: 'Hogar' }, { value: 'transport', label: 'Transporte' },
  { value: 'health', label: 'Salud' }, { value: 'fun', label: 'Ocio' }, { value: 'other', label: 'Otro' }];
function cents(value: string | number) { return Math.round(Number(value) * 100); }
function todayLima() { return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
function periodEnd(plan: Pick<Plan, 'starts_on' | 'cadence'>) {
  const date = new Date(`${plan.starts_on}T00:00:00Z`);
  if (plan.cadence === 'monthly') {
    const day = date.getUTCDate();
    date.setUTCDate(1); date.setUTCMonth(date.getUTCMonth() + 1);
    const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
    date.setUTCDate(Math.min(day, lastDay));
  }
  else date.setUTCDate(date.getUTCDate() + 15);
  return date.toISOString().slice(0, 10);
}
function validAmount(value: string, allowZero = false) { return /^\d+(\.\d{1,2})?$/.test(value) && (allowZero ? Number(value) >= 0 : Number(value) > 0); }
function lastIncludedDay(end: string) { const date = new Date(`${end}T00:00:00Z`); date.setUTCDate(date.getUTCDate() - 1); return date.toISOString().slice(0, 10); }

export default function Shopping({ client, userId, spaceId, canShare, initialScope = 'personal' }: {
  client: Client; userId: string; spaceId: string | null; canShare: boolean; initialScope?: 'personal' | 'shared';
}) {
  const [scope, setScope] = useState<'personal' | 'shared'>(initialScope);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [selected, setSelected] = useState('');
  const [cadence, setCadence] = useState<'fortnightly' | 'monthly'>('fortnightly');
  const [category, setCategory] = useState('food');
  const [buying, setBuying] = useState<Item | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const refresh = useCallback(async () => {
    try {
      const [nextPlans, nextItems, nextMovements] = await Promise.all([
        allRows<Plan>(client, 'shopping_plans', 'id,owner_id,space_id,cadence,starts_on,budget'),
        allRows<Item>(client, 'shopping_items', 'id,plan_id,title,estimated_amount,expense_id'),
        allRows<Movement>(client, 'expenses', 'space_id,amount,entry_kind,occurred_on'),
      ]);
      setPlans(nextPlans.sort((a, b) => b.starts_on.localeCompare(a.starts_on)));
      setItems(nextItems); setMovements(nextMovements); setError(false);
    } catch { setError(true); } finally { setLoaded(true); }
  }, [client]);
  useEffect(() => { const timer = window.setTimeout(() => { void refresh(); }, 0); return () => window.clearTimeout(timer); }, [refresh]);
  const visible = plans.filter((plan) => scope === 'shared' ? plan.space_id === spaceId && Boolean(spaceId) : plan.space_id === null && plan.owner_id === userId);
  const plan = visible.find((entry) => entry.id === selected) ?? visible[0];
  const end = plan ? periodEnd(plan) : '';
  const related = items.filter((item) => item.plan_id === plan?.id);
  const income = plan ? movements.filter((item) => item.space_id === plan.space_id && item.entry_kind === 'income' && item.occurred_on >= plan.starts_on && item.occurred_on < end).reduce((sum, item) => sum + cents(item.amount), 0) : 0;
  const spent = plan ? movements.filter((item) => item.space_id === plan.space_id && item.entry_kind === 'expense' && item.occurred_on >= plan.starts_on && item.occurred_on < end).reduce((sum, item) => sum + cents(item.amount), 0) : 0;
  const planned = related.filter((item) => !item.expense_id).reduce((sum, item) => sum + cents(item.estimated_amount), 0);
  async function mutate(work: () => Promise<void>, success: string) {
    if (busy) return;
    setBusy(true); setMessage('');
    try { await work(); await refresh(); setMessage(success); }
    catch { setMessage('No se pudo guardar. Revisa tu conexión e inténtalo de nuevo.'); }
    finally { setBusy(false); }
  }
  function addPlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form);
    const budget = String(data.get('budget') ?? '');
    if (!validAmount(budget, true)) { setMessage('Escribe un presupuesto válido.'); return; }
    void mutate(async () => {
      const { data: created, error: saveError } = await client.from('shopping_plans').insert({
        owner_id: userId, space_id: scope === 'shared' ? spaceId : null, cadence,
        starts_on: String(data.get('starts_on')), budget,
      }).select('id').single();
      if (saveError || !created) throw saveError ?? Error('No plan');
      setSelected(created.id); form.reset();
    }, 'Período de compras creado.');
  }
  function addItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!plan) return;
    const form = event.currentTarget; const data = new FormData(form); const amount = String(data.get('estimated_amount') ?? '');
    const title = String(data.get('title') ?? '').trim();
    if (!validAmount(amount) || !title) { setMessage('Escribe el artículo y un precio estimado válido.'); return; }
    void mutate(async () => {
      const { error: saveError } = await client.from('shopping_items').insert({ plan_id: plan.id, title, estimated_amount: amount });
      if (saveError) throw saveError; form.reset();
    }, 'Artículo añadido a la lista.');
  }
  function purchase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!buying) return;
    const amount = String(new FormData(event.currentTarget).get('actual_amount') ?? '');
    if (!validAmount(amount)) { setMessage('Escribe el importe pagado.'); return; }
    void mutate(async () => {
      const { error: saveError } = await client.rpc('purchase_shopping_item', { p_item_id: buying.id, p_amount: amount, p_category: category });
      if (saveError) throw saveError; setBuying(null);
    }, 'Compra registrada como gasto.');
  }
  return <section className="shopping-page">
    <div className="lav-page-heading"><h1>Compras</h1><p>Organiza lo que necesitas y decide cuánto puedes gastar.</p></div>
    <nav className="section-tabs" aria-label="Compras de"><button type="button" aria-current={scope === 'personal' ? 'page' : undefined} onClick={() => { setScope('personal'); setSelected(''); setBuying(null); }}>Personal</button>
      {canShare && <button type="button" aria-current={scope === 'shared' ? 'page' : undefined} onClick={() => { setScope('shared'); setSelected(''); setBuying(null); }}>Pareja</button>}</nav>
    {message && <p role="status" className="lav-inline-status">{message}</p>}
    {!loaded ? <LoadingState label="Cargando compras…" /> : error ? <LoadError onRetry={() => void refresh()} /> : <>
      <form className="shopping-form" onSubmit={addPlan}><h2>Nuevo período</h2>
        <AppSelect label="Frecuencia" name="cadence" value={cadence} options={[{ value: 'fortnightly', label: 'Quincenal · 15 días' }, { value: 'monthly', label: 'Mensual' }]} onValueChange={(value) => setCadence(value as typeof cadence)} />
        <AppLabel>Comienza el<AppInput type="date" name="starts_on" defaultValue={todayLima()} required /></AppLabel>
        <AppLabel>Presupuesto (S/)<AppInput type="number" name="budget" min="0" step="0.01" required /></AppLabel>
        <button disabled={busy || (scope === 'shared' && !canShare)}>Crear período</button>
      </form>
      {visible.length > 0 && <AppSelect label="Período" name="shopping_period" value={plan?.id ?? ''}
        options={visible.map((entry) => ({ value: entry.id, label: `${entry.cadence === 'monthly' ? 'Mensual' : 'Quincenal'} · ${entry.starts_on} al ${lastIncludedDay(periodEnd(entry))}` }))}
        onValueChange={setSelected} />}
      {plan ? <div className="shopping-summary">
        <h2>{plan.cadence === 'monthly' ? 'Compra mensual' : 'Compra quincenal'}</h2><p>{plan.starts_on} al {lastIncludedDay(end)} · {scope === 'shared' ? 'Pareja' : 'Personal'}</p>
        <div className="shopping-figures"><div><span>Presupuesto</span><strong>{moneyFromCents(cents(plan.budget))}</strong></div>
          <div><span>Por comprar</span><strong>{moneyFromCents(planned)}</strong></div>
          <div><span>Sin asignar</span><strong>{moneyFromCents(cents(plan.budget) - planned)}</strong></div></div>
        {income > 0 ? <p className="shopping-available">Según ingresos y gastos registrados en este período, quedan {moneyFromCents(Math.max(0, income - spent))} disponibles. Puedes ajustar tu presupuesto.</p>
          : <p className="shopping-available">Aún no hay ingresos registrados en este período para sugerir un monto.</p>}
        <form className="shopping-form" onSubmit={(event) => { event.preventDefault(); const value = String(new FormData(event.currentTarget).get('budget') ?? '');
          if (!validAmount(value, true)) { setMessage('Escribe un presupuesto válido.'); return; }
          void mutate(async () => { const { error: saveError } = await client.from('shopping_plans').update({ budget: value }).eq('id', plan.id); if (saveError) throw saveError; }, 'Presupuesto actualizado.'); }}>
          <AppLabel>Ajustar presupuesto (S/)<AppInput key={plan.id + plan.budget} type="number" name="budget" min="0" step="0.01" defaultValue={plan.budget} required /></AppLabel><button disabled={busy}>Guardar límite</button>
        </form>
        <h3>Lista de compras</h3>
        {related.length ? <ul className="shopping-items">{related.map((item) => <li key={item.id}><span><strong>{item.title}</strong><small>{item.expense_id ? 'Pagado · gasto registrado' : `Estimado ${moneyFromCents(cents(item.estimated_amount))}`}</small></span>
          {!item.expense_id && <div className="shopping-actions"><button type="button" className="secondary" onClick={() => { setBuying(item); setCategory('food'); }}>Registrar compra</button>
            <button type="button" className="secondary" disabled={busy} onClick={() => void mutate(async () => {
              const { error: saveError } = await client.from('shopping_items').delete().eq('id', item.id); if (saveError) throw saveError;
            }, 'Artículo quitado de la lista.')}>Quitar</button></div>}</li>)}</ul> : <p>Agrega lo que planeas comprar.</p>}
        {buying && <form className="shopping-form" onSubmit={purchase}><h3>Registrar {buying.title}</h3><p>Confirma el importe que pagaste; se añadirá una sola vez a tus gastos.</p>
          <AppLabel>Importe pagado (S/)<AppInput type="number" name="actual_amount" min="0.01" step="0.01" defaultValue={buying.estimated_amount} required /></AppLabel>
          <AppSelect label="Categoría del gasto" name="category" value={category} options={categories} onValueChange={setCategory} />
          <div className="shopping-actions"><button disabled={busy}>Guardar gasto</button><button type="button" className="secondary" onClick={() => setBuying(null)}>Cancelar</button></div></form>}
        <form className="shopping-form" onSubmit={addItem}><h3>Añadir artículo</h3><AppLabel>Nombre<AppInput name="title" maxLength={160} required /></AppLabel>
          <AppLabel>Precio estimado (S/)<AppInput type="number" name="estimated_amount" min="0.01" step="0.01" required /></AppLabel><button disabled={busy}>Añadir a la lista</button></form>
      </div> : <p className="lav-inline-status">Crea tu primer período de compras para comenzar.</p>}
    </>}
  </section>;
}

export function ShoppingHomeSummary({ client, userId, onOpen }: { client: Client; userId: string; onOpen: () => void }) {
  const [summary, setSummary] = useState<{ starts: string; remaining: number; count: number } | null>(null);
  useEffect(() => {
    let active = true;
    void Promise.all([
      allRows<Plan>(client, 'shopping_plans', 'id,owner_id,space_id,cadence,starts_on,budget'),
      allRows<Item>(client, 'shopping_items', 'id,plan_id,title,estimated_amount,expense_id'),
    ]).then(([plans, items]) => {
      if (!active) return;
      const today = todayLima();
      const choice = plans.filter((plan) => plan.owner_id === userId && plan.space_id === null && periodEnd(plan) > today)
        .sort((a, b) => a.starts_on.localeCompare(b.starts_on))[0];
      if (!choice) { setSummary(null); return; }
      const pending = items.filter((item) => item.plan_id === choice.id && !item.expense_id);
      setSummary({ starts: choice.starts_on, remaining: cents(choice.budget) - pending.reduce((sum, item) => sum + cents(item.estimated_amount), 0), count: pending.length });
    }).catch(() => { if (active) setSummary(null); });
    return () => { active = false; };
  }, [client, userId]);
  return <button type="button" className="shopping-home-card" onClick={onOpen}>
    <span><strong>Mis compras</strong><small>{summary ? `${summary.count} por comprar · ${moneyFromCents(summary.remaining)} sin asignar` : 'Organiza tu próxima compra'}</small></span>
    <LavenderIcon name="chevron" size={24} />
  </button>;
}
