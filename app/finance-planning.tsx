'use client';

import { Modal } from '@mantine/core';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { connect } from '../lib/supabase';
import { allRows } from '../lib/supabase-pages';
import { budgetStatus, cents, nextDay, periodBounds, planDates, plannedTotals, type FinanceBudget, type FinancePlan, type FinanceScope } from '../lib/finance-plan';
import type { Debt } from '../lib/finance-debt';
import { AppInput, AppLabel, AppSelect, type AppSelectOption } from './ui-fields';
import { LavenderMonthPicker } from './lavender-ui';
import { moneyFromCents } from './lavender-money';
import { LoadingState, LoadError } from './load-state';
import { confirmAction } from './confirm-action';

type Client = NonNullable<ReturnType<typeof connect>>;
type Movement = { id: string; space_id: string | null; occurred_on: string; amount: string | number; entry_kind: 'income' | 'expense'; category: string };
type WorkEarning = { id: string; platform_id: string; earned_on: string; reported_amount: string | number;
  tips: string | number; bonuses: string | number; tips_included: boolean; bonuses_included: boolean };
type WorkConfirmation = { platform_id: string; earned_on: string; confirmed_amount: string | number };
type WorkExpense = { category_id: string; occurred_at: string; amount: string | number };
type WorkFuel = { occurred_at: string; amount: string | number };
type WorkCategory = { id: string; name: string };
type CustomCategory = { id: string; space_id: string | null; entry_kind: string; name: string; active: boolean };
type Actual = { day: string; kind: 'income' | 'expense'; category: string; amount: number };
type PlanForm = Pick<FinancePlan, 'kind' | 'variability' | 'name' | 'category_key' | 'frequency' | 'starts_on' | 'ends_on'> &
  { expected_amount: string; low_amount: string; high_amount: string };
type BudgetForm = Pick<FinanceBudget, 'category_key' | 'cadence' | 'alert_percent'> & { limit_amount: string };
const baseExpenses: AppSelectOption[] = [
  { value: 'food', label: 'Comida' }, { value: 'home', label: 'Hogar' }, { value: 'transport', label: 'Transporte' },
  { value: 'health', label: 'Salud' }, { value: 'fun', label: 'Ocio' }, { value: 'other', label: 'Otro' },
];
const incomeKinds = [{ value: 'income', label: 'Ingreso' }, { value: 'expense', label: 'Gasto u obligación' }];
const frequencyOptions = [{ value: 'once', label: 'Una vez' }, { value: 'weekly', label: 'Cada semana' }, { value: 'monthly', label: 'Cada mes' }];
const cadenceOptions = [{ value: 'month', label: 'Mensual' }, { value: 'week', label: 'Semanal' }, { value: 'day', label: 'Diario' }];
const todayLima = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const eventDay = (timestamp: string) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(timestamp));
const freshPlan = (): PlanForm => ({ kind: 'expense', variability: 'fixed', name: '', category_key: 'home', expected_amount: '', low_amount: '',
  high_amount: '', frequency: 'monthly', starts_on: todayLima(), ends_on: null });
const freshBudget = (): BudgetForm => ({ category_key: 'food', cadence: 'month', limit_amount: '', alert_percent: 80 });
function validMoney(value: string, allowZero = true) {
  return /^\d{1,10}(?:\.\d{1,2})?$/.test(value) && (allowZero || Number(value) > 0);
}

export default function FinancePlanning({ client, userId, spaceId, canShare, onNewMovement, onWorkReports, onIncomeTarget, initialBudgets = false, initialScope = 'personal', newBudget = false }: {
  initialBudgets?: boolean; initialScope?: 'personal' | 'shared'; newBudget?: boolean;
  client: Client; userId: string; spaceId: string | null; canShare: boolean;
  onNewMovement: (scope: FinanceScope, kind: 'income' | 'expense') => void;
  onWorkReports: () => void;
  onIncomeTarget: () => void;
}) {
  const [scope, setScope] = useState<FinanceScope>(initialBudgets && canShare ? initialScope : 'personal');
  const [month, setMonth] = useState(() => todayLima().slice(0, 7));
  const [budgetDay, setBudgetDay] = useState(todayLima);
  const [section, setSection] = useState<'overview' | 'plans' | 'budgets'>(initialBudgets ? 'budgets' : 'overview');
  const [plans, setPlans] = useState<FinancePlan[]>([]);
  const [budgets, setBudgets] = useState<FinanceBudget[]>([]);
  const [actual, setActual] = useState<Record<FinanceScope, Actual[]>>({ personal: [], shared: [], work: [] });
  const [customCategories, setCustomCategories] = useState<CustomCategory[]>([]);
  const [workCategories, setWorkCategories] = useState<WorkCategory[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [planForm, setPlanForm] = useState<PlanForm | null>(null);
  const [planId, setPlanId] = useState<string | null>(null);
  const [budgetForm, setBudgetForm] = useState<BudgetForm | null>(() => newBudget ? freshBudget() : null);
  const [budgetId, setBudgetId] = useState<string | null>(null);
  const refresh = useCallback(async () => {
    try {
      const [nextPlans, nextBudgets, movements, earnings, confirmations, workExpenses, fuel, categories, workCats, nextDebts] = await Promise.all([
        allRows<FinancePlan>(client, 'finance_plans', 'id,owner_id,space_id,scope,kind,variability,name,category_key,expected_amount,low_amount,high_amount,frequency,starts_on,ends_on,active'),
        allRows<FinanceBudget>(client, 'finance_budgets', 'id,owner_id,space_id,scope,category_key,cadence,limit_amount,alert_percent,active'),
        allRows<Movement>(client, 'expenses', 'id,space_id,occurred_on,amount,entry_kind,category'),
        allRows<WorkEarning>(client, 'courier_earnings', 'id,platform_id,earned_on,reported_amount,tips,bonuses,tips_included,bonuses_included'),
        allRows<WorkConfirmation>(client, 'courier_daily_confirmations', 'platform_id,earned_on,confirmed_amount'),
        allRows<WorkExpense>(client, 'courier_expenses', 'category_id,occurred_at,amount'),
        allRows<WorkFuel>(client, 'courier_fuel', 'occurred_at,amount'),
        allRows<CustomCategory>(client, 'expense_categories', 'id,space_id,entry_kind,name,active'),
        allRows<WorkCategory>(client, 'courier_categories', 'id,name'),
        allRows<Debt>(client, 'finance_debts', 'id,owner_id,space_id,scope,creditor,concept,principal_amount,interest_amount,fee_amount,installment_amount,installment_count,first_due_on,reprogrammed,active'),
      ]);
      const real: Record<FinanceScope, Actual[]> = { personal: [], shared: [], work: [] };
      for (const movement of movements) {
        const target: FinanceScope = movement.space_id ? 'shared' : 'personal';
        if (target === 'shared' && movement.space_id !== spaceId) continue;
        real[target].push({ day: movement.occurred_on, kind: movement.entry_kind, category: movement.category, amount: cents(movement.amount) });
      }
      const confirmed = new Set(confirmations.map((item) => `${item.platform_id}:${item.earned_on}`));
      for (const item of confirmations) real.work.push({ day: item.earned_on, kind: 'income', category: 'work-income', amount: cents(item.confirmed_amount) });
      for (const item of earnings) if (!confirmed.has(`${item.platform_id}:${item.earned_on}`)) real.work.push({
        day: item.earned_on, kind: 'income', category: 'work-income', amount: cents(item.reported_amount)
          + (item.tips_included ? 0 : cents(item.tips)) + (item.bonuses_included ? 0 : cents(item.bonuses)),
      });
      for (const item of workExpenses) real.work.push({ day: eventDay(item.occurred_at), kind: 'expense',
        category: `work:${item.category_id}`, amount: cents(item.amount) });
      for (const item of fuel) real.work.push({ day: eventDay(item.occurred_at), kind: 'expense', category: 'fuel', amount: cents(item.amount) });
      setPlans(nextPlans); setBudgets(nextBudgets); setActual(real); setCustomCategories(categories); setWorkCategories(workCats); setDebts(nextDebts);
      setError(false);
    } catch { setError(true); } finally { setLoaded(true); }
  }, [client, spaceId]);
  useEffect(() => { const timer = window.setTimeout(() => { void refresh(); }, 0); return () => window.clearTimeout(timer); }, [refresh]);
  const categories = useMemo(() => scope === 'work'
    ? [{ value: 'fuel', label: 'Combustible' }, ...workCategories.map((item) => ({ value: `work:${item.id}`, label: item.name }))]
    : [...baseExpenses, ...customCategories.filter((item) => item.active && item.entry_kind === 'expense'
      && item.space_id === (scope === 'shared' ? spaceId : null)).map((item) => ({ value: `custom:${item.id}`, label: item.name })),
      ...debts.filter((item) => item.active && item.scope === scope && (scope === 'shared' ? item.space_id === spaceId : item.owner_id === userId))
        .map((item) => ({ value: `debt:${item.id}`, label: `Cuota ya registrada: ${item.concept}` }))],
  [scope, customCategories, spaceId, workCategories, debts, userId]);
  const currentPlans = plans.filter((item) => item.scope === scope && (scope === 'shared' ? item.space_id === spaceId : item.owner_id === userId));
  const currentBudgets = budgets.filter((item) => item.scope === scope && (scope === 'shared' ? item.space_id === spaceId : item.owner_id === userId));
  const { start, end } = periodBounds(`${month}-01`, 'month');
  const projected = plannedTotals(currentPlans, start, end);
  const periodActual = actual[scope].filter((item) => item.day >= start && item.day < end);
  const realIncome = periodActual.filter((item) => item.kind === 'income').reduce((sum, item) => sum + item.amount, 0);
  const realExpense = periodActual.filter((item) => item.kind === 'expense').reduce((sum, item) => sum + item.amount, 0);
  const categoryLabel = (value: string | null) => categories.find((item) => item.value === value)?.label ?? 'Sin categoría';
  const budgetSpent = (budget: FinanceBudget) => {
    const bounds = periodBounds(budgetDay, budget.cadence);
    return actual[scope].filter((item) => item.kind === 'expense' && item.category === budget.category_key
      && item.day >= bounds.start && item.day < bounds.end).reduce((sum, item) => sum + item.amount, 0);
  };
  async function savePlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!planForm || busy) return;
    if (!planForm.name.trim() || !validMoney(planForm.expected_amount) || !planForm.starts_on ||
      (planForm.ends_on && planForm.ends_on < planForm.starts_on) ||
      (planForm.variability === 'variable' && (!validMoney(planForm.low_amount) || !validMoney(planForm.high_amount)
        || Number(planForm.low_amount) > Number(planForm.expected_amount) || Number(planForm.high_amount) < Number(planForm.expected_amount)))) {
      setMessage('Revisa el nombre, las fechas y los importes previstos.'); return;
    }
    setBusy(true); setMessage('');
    const values = { kind: planForm.kind, variability: planForm.variability, name: planForm.name.trim(),
      category_key: planForm.kind === 'expense' ? planForm.category_key : null,
      expected_amount: planForm.expected_amount, low_amount: planForm.variability === 'variable' ? planForm.low_amount : null,
      high_amount: planForm.variability === 'variable' ? planForm.high_amount : null,
      frequency: planForm.frequency, starts_on: planForm.starts_on,
      ends_on: planForm.frequency === 'once' ? null : planForm.ends_on || null };
    try {
      const { data, error: saveError } = planId
        ? await client.from('finance_plans').update(values).eq('id', planId).select('id').maybeSingle()
        : await client.from('finance_plans').insert({ ...values, owner_id: userId, space_id: scope === 'shared' ? spaceId : null, scope }).select('id').maybeSingle();
      if (saveError || !data) throw saveError ?? new Error('Plan unavailable');
      setPlanForm(null); await refresh(); setMessage('Plan guardado. Aún no afecta el saldo real.');
    } catch { setMessage('No se pudo guardar el plan. Revisa la conexión.'); } finally { setBusy(false); }
  }
  async function saveBudget(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!budgetForm || busy) return;
    if (!budgetForm.category_key || !validMoney(budgetForm.limit_amount, false)) { setMessage('Elige una categoría y un límite mayor a cero.'); return; }
    setBusy(true); setMessage('');
    try {
      const values = { category_key: budgetForm.category_key, cadence: budgetForm.cadence,
        limit_amount: budgetForm.limit_amount, alert_percent: budgetForm.alert_percent };
      const { data, error: saveError } = budgetId
        ? await client.from('finance_budgets').update(values).eq('id', budgetId).select('id').maybeSingle()
        : await client.from('finance_budgets').insert({ ...values, owner_id: userId, space_id: scope === 'shared' ? spaceId : null, scope }).select('id').maybeSingle();
      if (saveError || !data) throw saveError ?? new Error('Budget unavailable');
      setBudgetForm(null); await refresh(); setMessage('Presupuesto guardado.');
    } catch { setMessage('No se pudo guardar. Puede que ya exista un límite para esa categoría y período.'); } finally { setBusy(false); }
  }
  async function togglePlan(item: FinancePlan) {
    if (busy) return; setBusy(true); setMessage('');
    try { const { data, error: saveError } = await client.from('finance_plans').update({ active: !item.active }).eq('id', item.id).select('id').maybeSingle();
      if (saveError || !data) throw saveError ?? new Error('Plan unavailable'); await refresh();
    } catch { setMessage('No se pudo cambiar el estado del plan.'); } finally { setBusy(false); }
  }
  async function remove(kind: 'finance_plans' | 'finance_budgets', id: string, name: string) {
    if (busy || !await confirmAction(`¿Quitar «${name}»? Los movimientos reales se conservarán.`)) return;
    setBusy(true); setMessage('');
    try { const { data, error: removeError } = await client.from(kind).delete().eq('id', id).select('id').maybeSingle();
      if (removeError || !data) throw removeError ?? new Error('Record unavailable'); await refresh(); setMessage('Plan quitado.');
    } catch { setMessage('No se pudo quitar el plan.'); } finally { setBusy(false); }
  }
  function openPlan(item?: FinancePlan) {
    setPlanId(item?.id ?? null); setPlanForm(item ? { kind: item.kind, variability: item.variability, name: item.name,
      category_key: item.category_key, expected_amount: String(item.expected_amount), low_amount: item.low_amount === null ? '' : String(item.low_amount),
      high_amount: item.high_amount === null ? '' : String(item.high_amount), frequency: item.frequency, starts_on: item.starts_on, ends_on: item.ends_on }
      : { ...freshPlan(), category_key: categories[0]?.value ?? null });
  }
  function openBudget(item?: FinanceBudget) {
    setBudgetId(item?.id ?? null); setBudgetForm(item ? { category_key: item.category_key, cadence: item.cadence,
      limit_amount: String(item.limit_amount), alert_percent: item.alert_percent }
      : { ...freshBudget(), category_key: categories[0]?.value ?? '' });
  }
  return <section className="finance-planning planner-page lav-child">
    <div className="lav-page-heading"><h1>Mis finanzas</h1><p>Compara lo que planeas con lo que ya registraste.</p></div>
    <nav className="lav-scope-tabs" aria-label="Finanzas de"><button type="button" aria-current={scope === 'personal' ? 'page' : undefined} onClick={() => setScope('personal')}>Personal</button>
      {canShare && <button type="button" aria-current={scope === 'shared' ? 'page' : undefined} onClick={() => setScope('shared')}>Pareja</button>}
      <button type="button" aria-current={scope === 'work' ? 'page' : undefined} onClick={() => setScope('work')}>Reparto</button></nav>
    <LavenderMonthPicker month={month} onMonth={(next) => { setMonth(next); setBudgetDay(next === todayLima().slice(0, 7) ? todayLima() : `${next}-01`); }} />
    <nav className="section-tabs" aria-label="Secciones de finanzas">{([{ id: 'overview', label: 'Resumen' }, { id: 'plans', label: 'Planes' }, { id: 'budgets', label: 'Presupuestos' }] as const).map((item) =>
      <button key={item.id} type="button" aria-current={section === item.id ? 'page' : undefined} onClick={() => setSection(item.id)}>{item.label}</button>)}</nav>
    {message && <p className="lav-inline-status" role="status">{message}</p>}
    {!loaded ? <LoadingState label="Cargando tus finanzas…" /> : error ? <LoadError onRetry={() => void refresh()} /> : <>
      {section === 'overview' && <><div className="finance-summary-grid">
        <div className="finance-summary-card"><small>Ingresos previstos</small><strong>{moneyFromCents(projected.income)}</strong><span>Recibidos: {moneyFromCents(realIncome)}</span></div>
        <div className="finance-summary-card"><small>Gastos previstos</small><strong>{moneyFromCents(projected.expense)}</strong><span>Registrados: {moneyFromCents(realExpense)}</span></div>
        <div className="finance-summary-card"><small>Balance previsto</small><strong>{moneyFromCents(projected.income - projected.expense)}</strong><span>Balance registrado: {moneyFromCents(realIncome - realExpense)}</span></div>
      </div><p className="finance-note">Los importes previstos no se suman al dinero disponible. {scope === 'work' ? 'Los cobros recibidos no se cuentan como ganancia adicional.' : 'Cada ingreso o gasto real se cuenta una sola vez.'}</p>
      <div className="finance-actions"><button type="button" onClick={() => onNewMovement(scope, 'income')}>+ Registrar ingreso</button>
        <button type="button" className="secondary" onClick={() => onNewMovement(scope, 'expense')}>− Registrar gasto</button></div>
      {scope !== 'work' && <button type="button" className="text-button" onClick={onIncomeTarget}>Ver cuánto necesito generar</button>}
      {scope === 'work' && <button type="button" className="text-button" onClick={onWorkReports}>Abrir Reparto</button>}
      <h2>Próximas fechas</h2><div className="finance-list">{currentPlans.filter((item) => item.active).flatMap((item) =>
        planDates(item, start, end).map((day) => ({ item, day }))).sort((a, b) => a.day.localeCompare(b.day)).slice(0, 8).map(({ item, day }) =>
        <div key={`${item.id}:${day}`} className="finance-row"><div><strong>{item.name}</strong><small>{day} · {item.kind === 'income' ? 'Ingreso' : 'Gasto'} previsto</small></div><b>{moneyFromCents(cents(item.expected_amount))}</b></div>)}
        {!currentPlans.some((item) => planDates(item, start, end).length) && <p>Aún no tienes importes previstos para este mes.</p>}</div></>}
      {section === 'plans' && <><div className="finance-section-head"><div><h2>Ingresos y obligaciones</h2><p>Define un importe esperado. La fecha no marca un pago como realizado.</p></div>
        <button type="button" onClick={() => openPlan()}>+ Añadir plan</button></div><div className="finance-list">{currentPlans.map((item) =>
        <div key={item.id} className="finance-row" data-inactive={!item.active}><div><strong>{item.name}</strong><small>{item.kind === 'income' ? 'Ingreso' : 'Gasto'} {item.variability === 'fixed' ? 'fijo' : 'variable'} · {frequencyOptions.find((option) => option.value === item.frequency)?.label} · {item.starts_on}</small>
          {item.category_key && <small>{categoryLabel(item.category_key)}</small>}</div><b>{moneyFromCents(cents(item.expected_amount))}</b>
          <div className="finance-row-actions"><button type="button" className="secondary" onClick={() => openPlan(item)}>Editar</button>
            <button type="button" className="secondary" disabled={busy} onClick={() => void togglePlan(item)}>{item.active ? 'Pausar' : 'Activar'}</button>
            <button type="button" className="text-button" disabled={busy} onClick={() => void remove('finance_plans', item.id, item.name)}>Quitar</button></div></div>)}
        {!currentPlans.length && <p>Aún no tienes planes. Puedes empezar con un ingreso o una obligación frecuente.</p>}</div></>}
      {section === 'budgets' && <><div className="finance-section-head"><div><h2>Límites por categoría</h2><p>Compara el límite con gastos que ya registraste.</p></div>
        <button type="button" onClick={() => openBudget()} disabled={!categories.length}>+ Añadir límite</button></div><div className="finance-list">{currentBudgets.filter((item) => item.active).map((item) => {
          const status = budgetStatus(item, budgetSpent(item)); const bounds = periodBounds(budgetDay, item.cadence);
          return <div key={item.id} className="finance-budget-row" data-alert={status.alert}>
            <div className="finance-row"><div><strong>{categoryLabel(item.category_key)}</strong><small>{cadenceOptions.find((option) => option.value === item.cadence)?.label} · {bounds.start} a {nextDay(bounds.end, -1)} · aviso desde {item.alert_percent}%</small></div>
              <b>{moneyFromCents(status.spent)} / {moneyFromCents(cents(item.limit_amount))}</b></div>
            <progress value={Math.min(status.percent, 100)} max={100} aria-label={`${status.percent}% del presupuesto usado`} />
            <div className="finance-budget-foot"><span>{status.exceeded ? 'Límite superado' : status.alert ? 'Cerca del límite' : `${moneyFromCents(status.remaining)} disponibles en este límite`}</span>
              <button type="button" className="secondary" onClick={() => openBudget(item)}>Editar</button>
              <button type="button" className="text-button" disabled={busy} onClick={() => void remove('finance_budgets', item.id, categoryLabel(item.category_key))}>Quitar</button></div>
          </div>; })}{!currentBudgets.length && <p>Define un límite diario, semanal o mensual para ver cuánto llevas gastado.</p>}</div>
        <AppLabel>Ver presupuestos del día<AppInput type="date" value={budgetDay} onChange={(event) => {
          const next = event.currentTarget.value || todayLima(); setBudgetDay(next); setMonth(next.slice(0, 7));
        }} /></AppLabel></>}
    </>}
    <Modal opened={planForm !== null} onClose={() => { if (!busy) setPlanForm(null); }} title={planId ? 'Editar plan' : 'Nuevo plan'} centered>
      {planForm && <form className="finance-modal-form" onSubmit={(event) => void savePlan(event)}>
        <AppSelect label="Tipo" name="kind" value={planForm.kind} options={incomeKinds} onValueChange={(value) => setPlanForm({ ...planForm, kind: value as PlanForm['kind'] })} />
        <AppLabel>Nombre<AppInput value={planForm.name} maxLength={120} required onChange={(event) => setPlanForm({ ...planForm, name: event.currentTarget.value })} placeholder="Ej. Internet o sueldo" /></AppLabel>
        <AppSelect label="Importe" name="variability" value={planForm.variability} options={[{ value: 'fixed', label: 'Fijo' }, { value: 'variable', label: 'Variable' }]}
          onValueChange={(value) => setPlanForm({ ...planForm, variability: value as PlanForm['variability'] })} />
        <AppLabel>{planForm.variability === 'fixed' ? 'Importe previsto (S/)' : 'Importe esperado (S/)'}<AppInput type="number" min="0" step="0.01" required value={planForm.expected_amount}
          onChange={(event) => setPlanForm({ ...planForm, expected_amount: event.currentTarget.value })} /></AppLabel>
        {planForm.variability === 'variable' && <div className="planner-time-row"><AppLabel>Conservador (S/)<AppInput type="number" min="0" step="0.01" required value={planForm.low_amount}
          onChange={(event) => setPlanForm({ ...planForm, low_amount: event.currentTarget.value })} /></AppLabel>
          <AppLabel>Favorable (S/)<AppInput type="number" min="0" step="0.01" required value={planForm.high_amount}
            onChange={(event) => setPlanForm({ ...planForm, high_amount: event.currentTarget.value })} /></AppLabel></div>}
        {planForm.kind === 'expense' && <AppSelect label="Categoría" name="category" value={planForm.category_key ?? ''} options={categories}
          onValueChange={(value) => setPlanForm({ ...planForm, category_key: value })} />}
        <AppSelect label="Se repite" name="frequency" value={planForm.frequency} options={frequencyOptions}
          onValueChange={(value) => setPlanForm({ ...planForm, frequency: value as PlanForm['frequency'] })} />
        <div className="planner-time-row"><AppLabel>{planForm.frequency === 'once' ? 'Fecha prevista' : 'Primera fecha'}<AppInput type="date" required value={planForm.starts_on}
          onChange={(event) => setPlanForm({ ...planForm, starts_on: event.currentTarget.value })} /></AppLabel>
          {planForm.frequency !== 'once' && <AppLabel>Última fecha (opcional)<AppInput type="date" value={planForm.ends_on ?? ''}
            onChange={(event) => setPlanForm({ ...planForm, ends_on: event.currentTarget.value || null })} /></AppLabel>}</div>
        <button type="submit" disabled={busy}>Guardar plan</button></form>}
    </Modal>
    <Modal opened={loaded && !error && budgetForm !== null} onClose={() => { if (!busy) setBudgetForm(null); }} title={budgetId ? 'Editar límite' : 'Nuevo límite'} centered>
      {budgetForm && <form className="finance-modal-form" onSubmit={(event) => void saveBudget(event)}>
        <AppSelect label="Categoría" name="category" value={budgetForm.category_key} options={categories}
          onValueChange={(value) => setBudgetForm({ ...budgetForm, category_key: value })} />
        <AppSelect label="Período" name="cadence" value={budgetForm.cadence} options={cadenceOptions}
          onValueChange={(value) => setBudgetForm({ ...budgetForm, cadence: value as BudgetForm['cadence'] })} />
        <AppLabel>Límite (S/)<AppInput type="number" min="0.01" step="0.01" required value={budgetForm.limit_amount}
          onChange={(event) => setBudgetForm({ ...budgetForm, limit_amount: event.currentTarget.value })} /></AppLabel>
        <AppSelect label="Avisarme al llegar a" name="alert" value={String(budgetForm.alert_percent)}
          options={[50, 80, 90, 100].map((number) => ({ value: String(number), label: `${number}%` }))}
          onValueChange={(value) => setBudgetForm({ ...budgetForm, alert_percent: Number(value) as BudgetForm['alert_percent'] })} />
        <button type="submit" disabled={busy}>Guardar límite</button></form>}
    </Modal>
  </section>;
}
