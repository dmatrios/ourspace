'use client';
import { LoadingState, LoadError } from './load-state';
import { confirmAction } from './confirm-action';

import { AppCheckbox, AppDateInput, AppDateTimeInput, AppInput, AppLabel, AppSelect } from './ui-fields';

import AppToast from './app-toast';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { connect } from '../lib/supabase';
import { clearCourierDraft, readCourierDraft, saveCourierDraft } from '../lib/courier-draft';
import { allRows } from '../lib/supabase-pages';

type Client = NonNullable<ReturnType<typeof connect>>;
type Platform = { id: string; name: string; active: boolean };
type Shift = { id: string; platform_id: string; started_at: string; ended_at: string | null; status: string };
type Category = { id: string; name: string; kind: 'operational' | 'personal'; active: boolean };
type Earning = { id: string; platform_id: string; shift_id: string | null; earned_on: string; mode: 'daily' | 'shift';
  reported_amount: string; tips: string; bonuses: string; tips_included: boolean; bonuses_included: boolean; orders: number; notes: string; revision: number };
type Receipt = { id: string; platform_id: string; shift_id: string | null; amount: string; payment_method: string;
  cash_received: string | null; description: string; occurred_at: string; entered_by: string | null };
type Expense = { id: string; category_id: string; shift_id: string | null; amount: string; description: string;
  occurred_at: string; payment_method: string | null; cash_paid: string | null; ruc: string | null; notes: string;
  recurring_id: string | null; due_date: string | null; entered_by: string | null; paid_with_ruc: boolean };
type Fuel = { id: string; shift_id: string | null; amount: string; liters: string | null; odometer_km: string | null;
  full_tank: boolean; occurred_at: string; payment_method: string | null; cash_paid: string | null; notes: string };
type Recurring = { id: string; category_id: string; description: string; amount: string; cadence: 'weekly' | 'monthly'; anchor_date: string; active: boolean };
type History = { id: number; earning_id: string; before_value: Earning; after_value: Earning; changed_at: string };
const currency = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });
const dateTime = new Intl.DateTimeFormat('es-PE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Lima' });
const methods = [{ value: 'cash', label: 'Efectivo' }, { value: 'yape', label: 'Yape' },
  { value: 'plin', label: 'Plin' }, { value: 'card', label: 'Tarjeta' }];
const asMoney = (value: string | number | null) => currency.format(Number(value ?? 0));
const cents = (value: string | number) => { const [whole, fraction = ''] = String(value).split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0').slice(0, 2)); };
const moneyInput = (value: FormDataEntryValue | null, optional = false) => {
  const raw = String(value ?? '').trim();
  if (optional && !raw) return null;
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(raw)) throw new Error('Escribe un importe válido con hasta dos decimales.');
  return raw;
};
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const paidDate = (value: string) => new Date(`${value}T12:00:00-05:00`).toISOString();
const limaDateTime = (value: Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit',
  day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(value).replace(' ', 'T').slice(0, 16);
const fromLimaDateTime = (value: string) => {
  const date = new Date(`${value}:00-05:00`);
  return Number.isFinite(date.getTime()) ? date.toISOString() : '';
};
const shiftAt = (shift: Shift, occurredAt: string) => new Date(occurredAt).getTime() >= new Date(shift.started_at).getTime()
  && new Date(occurredAt).getTime() <= new Date(shift.ended_at ?? new Date()).getTime();

function nextDue(rule: Recurring, payments: Expense[]) {
  let date = new Date(`${rule.anchor_date}T12:00:00Z`);
  for (let count = 0; count < 1200; count++) {
    if (!payments.some((payment) => payment.recurring_id === rule.id && payment.due_date === date.toISOString().slice(0, 10)))
      return date.toISOString().slice(0, 10);
    if (rule.cadence === 'weekly') date.setUTCDate(date.getUTCDate() + 7);
    else {
      const anchorDay = Number(rule.anchor_date.slice(8));
      const year = date.getUTCFullYear(); const month = date.getUTCMonth() + 1;
      date = new Date(Date.UTC(year, month, Math.min(anchorDay, new Date(Date.UTC(year, month + 1, 0)).getUTCDate()), 12));
    }
  }
  return date.toISOString().slice(0, 10);
}

function ExpenseEditor({ item, categories, ruc, busy, onSave }: {
  item: Expense; categories: Category[]; ruc: string | null; busy: boolean;
  onSave: (values: FormData, categoryId: string, paymentMethod: string) => void;
}) {
  const [categoryId, setCategoryId] = useState(item.category_id);
  const [paymentMethod, setPaymentMethod] = useState(item.payment_method ?? 'cash');
  return <details><summary>Editar gasto</summary>
    <form className="courier-form" onSubmit={(event) => { event.preventDefault(); onSave(new FormData(event.currentTarget), categoryId, paymentMethod); }}>
      <AppLabel>Descripción<AppInput name="description" defaultValue={item.description} maxLength={200} required /></AppLabel>
      <AppLabel>Importe (PEN)<AppInput name="amount" type="number" min="0.01" step="0.01" defaultValue={item.amount} required /></AppLabel>
      <AppLabel>Fecha<AppDateInput name="occurred_on" defaultValue={item.occurred_at.slice(0, 10)} required /></AppLabel>
      <AppSelect label="Categoría" name="category" value={categoryId} options={categories.map((cat) => ({ value: cat.id, label: cat.name }))}
        onValueChange={setCategoryId} />
      <AppSelect label="Método" name="method" value={paymentMethod} options={methods} onValueChange={setPaymentMethod} />
      {paymentMethod === 'cash' && <AppLabel>Efectivo entregado<AppInput name="cash_paid" type="number" min="0" step="0.01" defaultValue={item.cash_paid ?? ''} /></AppLabel>}
      <AppLabel className="courier-check"><AppCheckbox name="paid_with_ruc" defaultChecked={item.paid_with_ruc}
        disabled={!ruc && !item.paid_with_ruc} /> Se pagó con mi RUC {ruc ? `(${ruc})` : '· configúralo en Ajustes'}</AppLabel>
      <AppLabel>Nota<AppInput name="notes" defaultValue={item.notes} maxLength={500} /></AppLabel>
      <button disabled={busy}>Guardar edición</button>
    </form>
  </details>;
}

function ReceiptEditor({ item, shifts, busy, onSave }: {
  item: Receipt; shifts: Shift[]; busy: boolean;
  onSave: (values: FormData, method: string, shiftId: string) => void;
}) {
  const [method, setMethod] = useState(item.payment_method);
  const [shiftId, setShiftId] = useState(item.shift_id ?? '');
  return <details><summary>Editar cobro</summary>
    <form className="courier-form" onSubmit={(event) => { event.preventDefault(); onSave(new FormData(event.currentTarget), method, shiftId); }}>
      <AppLabel>Importe<AppInput name="amount" type="number" min="0.01" step="0.01" defaultValue={item.amount} required /></AppLabel>
      <AppSelect label="Método" name="method" value={method} options={methods} onValueChange={setMethod} />
      <AppSelect label="Jornada" name="shift" value={shiftId} options={[{ value: '', label: 'Sin jornada' },
        ...shifts.filter((shift) => shift.platform_id === item.platform_id && shiftAt(shift, item.occurred_at))
          .map((shift) => ({ value: shift.id, label: dateTime.format(new Date(shift.started_at)) }))]}
        onValueChange={setShiftId} />
      <AppLabel>Fecha y hora<AppDateTimeInput name="occurred_at" defaultValue={limaDateTime(new Date(item.occurred_at))} required /></AppLabel>
      {method === 'cash' && <AppLabel>Efectivo recibido<AppInput name="cash_received" type="number" min="0" step="0.01" defaultValue={item.cash_received ?? ''} /></AppLabel>}
      <AppLabel>Detalle<AppInput name="description" maxLength={200} defaultValue={item.description} /></AppLabel>
      <button disabled={busy}>Guardar edición</button>
    </form>
  </details>;
}

function FuelEditor({ item, busy, onSave }: { item: Fuel; busy: boolean; onSave: (values: FormData, method: string) => void }) {
  const [method, setMethod] = useState(item.payment_method ?? 'cash');
  return <details><summary>Editar recarga</summary>
    <form className="courier-form" onSubmit={(event) => { event.preventDefault(); onSave(new FormData(event.currentTarget), method); }}>
      <AppLabel>Importe<AppInput name="amount" type="number" min="0.01" step="0.01" defaultValue={item.amount} required /></AppLabel>
      <AppLabel>Litros<AppInput name="liters" type="number" min="0.001" step="0.001" defaultValue={item.liters ?? ''} /></AppLabel>
      <AppLabel>Odómetro<AppInput name="odometer_km" type="number" min="0" step="0.1" defaultValue={item.odometer_km ?? ''} /></AppLabel>
      <AppSelect label="Método" name="method" value={method} options={methods} onValueChange={setMethod} />
      {method === 'cash' && <AppLabel>Efectivo entregado<AppInput name="cash_paid" type="number" min="0" step="0.01" defaultValue={item.cash_paid ?? ''} /></AppLabel>}
      <AppLabel className="courier-check"><AppCheckbox name="full_tank" defaultChecked={item.full_tank} /> Tanque lleno</AppLabel>
      <AppLabel>Notas<AppInput name="notes" defaultValue={item.notes} maxLength={500} /></AppLabel>
      <button disabled={busy}>Guardar edición</button>
    </form>
  </details>;
}

function CategoryRemoval({ item, categories, busy, onRemove }: {
  item: Category; categories: Category[]; busy: boolean; onRemove: (replacement: string | null) => void;
}) {
  const [replacement, setReplacement] = useState('');
  const alternatives = categories.filter((candidate) => candidate.id !== item.id && candidate.kind === item.kind);
  return <details><summary>Eliminar categoría</summary>
    <p>Si ya tiene gastos o reglas, elige otra categoría del mismo tipo para conservarlos.</p>
    <AppSelect label="Reasignar registros a" name={`category-replace-${item.id}`} value={replacement}
      options={[{ value: '', label: 'No reasignar' }, ...alternatives.map((candidate) => ({ value: candidate.id, label: candidate.name }))]}
      onValueChange={setReplacement} />
    <button type="button" className="danger" disabled={busy} onClick={async () => {
      if (await confirmAction(`¿Eliminar la categoría ${item.name}?`)) onRemove(replacement || null);
    }}>Eliminar categoría</button>
  </details>;
}

export default function CourierFinance({ client, userId, platforms, shifts, earningMode, ruc, initialSection = 'earnings', initialShiftId = '', forceDailyEarning = false, onSaved }: {
  client: Client; userId: string; platforms: Platform[]; shifts: Shift[]; earningMode: 'daily' | 'shift'; ruc: string | null;
  initialSection?: 'earnings' | 'receipts' | 'expenses' | 'fuel'; initialShiftId?: string; forceDailyEarning?: boolean; onSaved: () => Promise<void>;
}) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [earnings, setEarnings] = useState<Earning[]>([]);
  const [receipts, setReceipts] = useState<Receipt[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [fuel, setFuel] = useState<Fuel[]>([]);
  const [recurring, setRecurring] = useState<Recurring[]>([]);
  const [history, setHistory] = useState<History[]>([]);
  const [busy, setBusy] = useState(false);
  const operationRunning = useRef(false);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [message, setMessage] = useState('');
  const [receiptDraft] = useState(() => readCourierDraft(userId, 'receipt'));
  const [expenseDraft] = useState(() => readCourierDraft(userId, 'expense'));
  const receiptForm = useRef<HTMLFormElement>(null);
  const expenseForm = useRef<HTMLFormElement>(null);
  const [section, setSection] = useState<'earnings' | 'receipts' | 'expenses' | 'fuel'>(initialSection);
  const [financeScreen, setFinanceScreen] = useState<'register' | 'history'>('register');
  const [expenseScreen, setExpenseScreen] = useState<'register' | 'history' | 'rules' | 'categories'>('register');
  const [platformId, setPlatformId] = useState('');
  const [shiftId, setShiftId] = useState(initialShiftId);
  const [receiptPlatformId, setReceiptPlatformId] = useState(receiptDraft?.platform ?? '');
  const [receiptShiftId, setReceiptShiftId] = useState(receiptDraft?.shift ?? '');
  const [receiptMethod, setReceiptMethod] = useState(receiptDraft?.method ?? 'cash');
  const [receiptAt, setReceiptAt] = useState(receiptDraft?.occurred_at ?? limaDateTime(new Date()));
  const [expenseCategoryId, setExpenseCategoryId] = useState(expenseDraft?.category ?? '');
  const [expenseShiftId, setExpenseShiftId] = useState(expenseDraft?.shift ?? initialShiftId);
  const [expenseMethod, setExpenseMethod] = useState(expenseDraft?.method ?? 'cash');
  const [fuelShiftId, setFuelShiftId] = useState('');
  const [fuelMethod, setFuelMethod] = useState('cash');
  const [categoryKind, setCategoryKind] = useState('operational');
  const [recurringCategoryId, setRecurringCategoryId] = useState('');
  const [recurringCadence, setRecurringCadence] = useState('monthly');

  const refresh = useCallback(async () => {
    const [categoriesList, earningsList, receiptsList, expensesList, fuelList, recurringList, historyList] = await Promise.all([
      allRows<Category>(client, 'courier_categories', 'id,name,kind,active'),
      allRows<Earning>(client, 'courier_earnings', 'id,platform_id,shift_id,earned_on,mode,reported_amount,tips,bonuses,tips_included,bonuses_included,orders,notes,revision'),
      allRows<Receipt>(client, 'courier_receipts', 'id,platform_id,shift_id,amount,payment_method,cash_received,description,occurred_at,entered_by'),
      allRows<Expense>(client, 'courier_expenses', 'id,category_id,shift_id,amount,description,occurred_at,payment_method,cash_paid,ruc,notes,recurring_id,due_date,entered_by,paid_with_ruc'),
      allRows<Fuel>(client, 'courier_fuel', 'id,shift_id,amount,liters,odometer_km,full_tank,occurred_at,payment_method,cash_paid,notes'),
      allRows<Recurring>(client, 'courier_recurring', 'id,category_id,description,amount,cadence,anchor_date,active'),
      allRows<History>(client, 'courier_earnings_history', 'id,earning_id,before_value,after_value,changed_at'),
    ]);
    setCategories(categoriesList.sort((a, b) => a.name.localeCompare(b.name)));
    setEarnings(earningsList.sort((a, b) => b.earned_on.localeCompare(a.earned_on)));
    setReceipts(receiptsList.sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)));
    setExpenses(expensesList.sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)));
    setFuel(fuelList.sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)));
    setRecurring(recurringList.sort((a, b) => a.anchor_date.localeCompare(b.anchor_date)));
    setHistory(historyList.sort((a, b) => b.changed_at.localeCompare(a.changed_at))); setLoaded(true); setLoadError(false);
  }, [client]);

  useEffect(() => {
    const update = () => { void refresh().catch(() => { setLoadError(true); setMessage('No se pudieron cargar los movimientos.'); }); };
    const first = window.setTimeout(update, 0);
    const timer = window.setInterval(() => { if (!document.hidden) update(); }, 60000);
    window.addEventListener('focus', update);
    return () => { window.clearTimeout(first); window.clearInterval(timer); window.removeEventListener('focus', update); };
  }, [refresh]);

  async function act(operation: () => Promise<void>, success: string) {
    if (operationRunning.current) return;
    operationRunning.current = true;
    setBusy(true); setMessage('');
    try { await operation(); await Promise.all([refresh(), onSaved()]); setMessage(success); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'No se pudo guardar. Comprueba los datos.'); }
    finally { operationRunning.current = false; setBusy(false); }
  }

  function addEarning(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form);
    const formEarningMode = initialShiftId ? 'shift' : forceDailyEarning ? 'daily' : earningMode;
    const selectedShift = shifts.find((item) => item.id === shiftId);
    const selectedPlatform = (selectedShift?.platform_id ?? platformId) || platforms[0]?.id;
    if (!selectedPlatform || (formEarningMode === 'shift' && !selectedShift)) { setMessage('Elige plataforma o jornada.'); return; }
    void act(async () => {
      const { error } = await client.from('courier_earnings').insert({
        user_id: userId, platform_id: selectedPlatform, shift_id: formEarningMode === 'shift' ? selectedShift?.id : null,
        mode: formEarningMode, earned_on: formEarningMode === 'shift' ? new Date(selectedShift!.started_at).toISOString().slice(0, 10) : data.get('earned_on'),
        reported_amount: moneyInput(data.get('reported_amount')), tips: moneyInput(data.get('tips')),
        bonuses: moneyInput(data.get('bonuses')), tips_included: data.get('tips_included') === 'on',
        bonuses_included: data.get('bonuses_included') === 'on', orders: Number(data.get('orders') ?? 0), notes: String(data.get('notes') ?? ''),
      }); if (error) throw error; form.reset();
    }, 'Ganancia registrada. Los cobros de pedidos no se suman dos veces.');
  }

  const earningGross = (item: Earning) => cents(item.reported_amount) +
    (item.tips_included ? 0 : cents(item.tips)) + (item.bonuses_included ? 0 : cents(item.bonuses));
  const activeCategories = categories.filter((item) => item.active);
  const shiftOptions = [{ value: '', label: 'Sin jornada' }, ...shifts.map((item) => ({ value: item.id,
    label: `${platforms.find((platform) => platform.id === item.platform_id)?.name ?? 'Plataforma'} · ${dateTime.format(new Date(item.started_at))}` }))];
  const registerHistoryTabs = <nav className="section-tabs" aria-label="Registro e historial">
    <button type="button" className="secondary" aria-current={financeScreen === 'register' ? 'page' : undefined}
      onClick={() => setFinanceScreen('register')}>+ Registrar</button>
    <button type="button" className="secondary" aria-current={financeScreen === 'history' ? 'page' : undefined}
      onClick={() => setFinanceScreen('history')}>Historial</button>
  </nav>;

  return <div className="courier-section">
    <nav className="courier-tabs" aria-label="Movimientos de reparto">
      {(['earnings', 'receipts', 'expenses', 'fuel'] as const).map((name) => <button key={name} type="button"
        className={section === name ? '' : 'secondary'} aria-pressed={section === name} onClick={() => { setSection(name); setFinanceScreen('register'); }}>
        {{ earnings: 'Ganancias', receipts: 'Cobros', expenses: 'Gastos', fuel: 'Combustible' }[name]}</button>)}
    </nav>
    {loadError && <LoadError busy={retrying} onRetry={() => { setRetrying(true); void refresh().catch(() => setLoadError(true)).finally(() => setRetrying(false)); }} />}
    {message && <AppToast message={message} setMessage={setMessage} />}
    {!loaded ? (!loadError && <LoadingState />) : section === 'earnings' ? <>
      <h2>Ganancias de plataforma</h2>
      {registerHistoryTabs}
      {financeScreen === 'register' && <>
      <p>Registra el importe que informa la plataforma. Propinas y bonos sólo se agregan al bruto cuando no están incluidos.</p>
      <form className="courier-form" onSubmit={addEarning}>
        {(earningMode === 'daily' || forceDailyEarning) && !initialShiftId ? <>
          <AppSelect label="Plataforma" name="platform" value={platformId || platforms[0]?.id || ''}
            options={platforms.map((item) => ({ value: item.id, label: item.name }))} onValueChange={setPlatformId} />
          <AppLabel>Fecha<AppDateInput name="earned_on" defaultValue={today()} required /></AppLabel>
        </> : <AppSelect label="Jornada" name="shift" value={shiftId} options={shifts.map((item) => ({ value: item.id,
          label: `${platforms.find((p) => p.id === item.platform_id)?.name} · ${dateTime.format(new Date(item.started_at))}` }))}
          onValueChange={setShiftId} />}
        <AppLabel>Importe informado (PEN)<AppInput type="number" name="reported_amount" min="0" step="0.01" required /></AppLabel>
        <AppLabel>Propinas (PEN)<AppInput type="number" name="tips" min="0" step="0.01" defaultValue="0" required /></AppLabel>
        <AppLabel>Bonos (PEN)<AppInput type="number" name="bonuses" min="0" step="0.01" defaultValue="0" required /></AppLabel>
        <AppLabel>Pedidos<AppInput type="number" name="orders" min="0" step="1" defaultValue="0" required /></AppLabel>
        <AppLabel>Notas<AppInput name="notes" maxLength={500} /></AppLabel>
        <AppLabel className="courier-check"><AppCheckbox name="tips_included" /> Propinas incluidas</AppLabel>
        <AppLabel className="courier-check"><AppCheckbox name="bonuses_included" /> Bonos incluidos</AppLabel>
        <button disabled={busy || platforms.length === 0}>Guardar ganancia</button>
      </form>
      </>}
      {financeScreen === 'history' && (earnings.length === 0 ? <div className="empty-state"><p>Aún no registraste ganancias.</p>
        <button type="button" onClick={() => setFinanceScreen('register')}>Registrar la primera</button></div> : <ul className="courier-list">{earnings.map((item) => <li key={item.id}>
        <strong>{platforms.find((platform) => platform.id === item.platform_id)?.name} · {item.earned_on} · {asMoney(earningGross(item) / 100)}</strong>
        <p>Informado {asMoney(item.reported_amount)} · Propinas {asMoney(item.tips)} · Bonos {asMoney(item.bonuses)} · {item.orders} pedidos</p>
        {history.some((change) => change.earning_id === item.id) && <details><summary>Historial de cambios</summary><ul>
          {history.filter((change) => change.earning_id === item.id).map((change) => <li key={change.id}>
            {dateTime.format(new Date(change.changed_at))}: {asMoney(change.before_value.reported_amount)} → {asMoney(change.after_value.reported_amount)}
          </li>)}</ul></details>}
        <details><summary>Editar ganancia</summary><form className="courier-form" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget);
          void act(async () => { const { data: updated, error } = await client.from('courier_earnings').update({
            reported_amount: moneyInput(data.get('reported_amount')), tips: moneyInput(data.get('tips')),
            bonuses: moneyInput(data.get('bonuses')), orders: Number(data.get('orders')), notes: String(data.get('notes') ?? ''),
            tips_included: data.get('tips_included') === 'on', bonuses_included: data.get('bonuses_included') === 'on',
            revision: item.revision + 1,
          }).eq('id', item.id).eq('revision', item.revision).select('id').maybeSingle();
          if (error || !updated) throw error ?? new Error('Este ingreso cambió. Recarga antes de editarlo.');
          }, 'Ganancia actualizada e historial guardado.'); }}>
          <AppLabel>Importe informado<AppInput name="reported_amount" type="number" min="0" step="0.01" defaultValue={item.reported_amount} required /></AppLabel>
          <AppLabel>Propinas<AppInput name="tips" type="number" min="0" step="0.01" defaultValue={item.tips} required /></AppLabel>
          <AppLabel>Bonos<AppInput name="bonuses" type="number" min="0" step="0.01" defaultValue={item.bonuses} required /></AppLabel>
          <AppLabel>Pedidos<AppInput name="orders" type="number" min="0" step="1" defaultValue={item.orders} required /></AppLabel>
          <AppLabel>Notas<AppInput name="notes" defaultValue={item.notes} /></AppLabel>
          <AppLabel className="courier-check"><AppCheckbox name="tips_included" defaultChecked={item.tips_included} /> Propinas incluidas</AppLabel>
          <AppLabel className="courier-check"><AppCheckbox name="bonuses_included" defaultChecked={item.bonuses_included} /> Bonos incluidos</AppLabel>
          <button disabled={busy}>Guardar edición</button>
        </form></details>
      </li>)}</ul>)}
    </> : section === 'receipts' ? <>
      <h2>Cobros de pedidos</h2>
      {registerHistoryTabs}
      {financeScreen === 'register' && <>
      <p>Son dinero recibido del cliente; no aumentan la ganancia informada por la plataforma.</p>
      <form ref={receiptForm} className="courier-form" onSubmit={(event) => { event.preventDefault(); const form = event.currentTarget; const data = new FormData(form);
        const selectedPlatform = receiptPlatformId || platforms[0]?.id; if (!selectedPlatform) return;
        void act(async () => { const { error } = await client.from('courier_receipts').insert({ user_id: userId,
          platform_id: selectedPlatform, shift_id: receiptShiftId || null, amount: moneyInput(data.get('amount')),
          occurred_at: fromLimaDateTime(String(data.get('occurred_at'))), payment_method: receiptMethod,
          cash_received: receiptMethod === 'cash' ? moneyInput(data.get('cash_received'), true) : null,
          description: String(data.get('description') ?? '').trim(),
        }); if (error) throw error; form.reset(); setReceiptAt(limaDateTime(new Date())); setReceiptShiftId('');
          clearCourierDraft(userId, 'receipt'); }, 'Cobro registrado.'); }}>
        <AppSelect label="Plataforma" name="platform" value={receiptPlatformId || platforms[0]?.id || ''}
          options={platforms.map((item) => ({ value: item.id, label: item.name }))} onValueChange={(value) => { setReceiptPlatformId(value); setReceiptShiftId(''); }} />
        <AppSelect label="Jornada" name="shift" value={receiptShiftId} options={shiftOptions.filter((item) => !item.value || shifts.some((s) =>
          s.id === item.value && s.platform_id === (receiptPlatformId || platforms[0]?.id) && shiftAt(s, fromLimaDateTime(receiptAt))))}
          onValueChange={setReceiptShiftId} />
        <AppLabel>Fecha y hora del cobro<AppDateTimeInput name="occurred_at" value={receiptAt}
          onValueChange={(value) => { setReceiptAt(value); setReceiptShiftId(''); }} required /></AppLabel>
        <AppLabel>Importe (PEN)<AppInput name="amount" type="number" min="0.01" step="0.01" defaultValue={receiptDraft?.amount ?? ''} required /></AppLabel>
        <AppSelect label="Método" name="method" value={receiptMethod} options={methods} onValueChange={setReceiptMethod} />
        {receiptMethod === 'cash' && <AppLabel>Efectivo recibido (para calcular vuelto)<AppInput name="cash_received" type="number" min="0" step="0.01" defaultValue={receiptDraft?.cash_received ?? ''} /></AppLabel>}
        <AppLabel>Detalle<AppInput name="description" maxLength={200} defaultValue={receiptDraft?.description ?? ''} /></AppLabel>
        <button disabled={busy || platforms.length === 0}>Registrar cobro</button>
        <button type="button" className="secondary" onClick={() => { if (receiptForm.current) { saveCourierDraft(userId, 'receipt', receiptForm.current); setMessage('Borrador del cobro guardado en este navegador por 7 días.'); } }}>Guardar borrador</button>
      </form>
      </>}
      {financeScreen === 'history' && (receipts.length === 0 ? <div className="empty-state"><p>Aún no hay cobros.</p>
        <button type="button" onClick={() => setFinanceScreen('register')}>Registrar el primero</button></div> : <ul className="courier-list">{receipts.map((item) => <li key={item.id}>
        <strong>{asMoney(item.amount)} · {methods.find((method) => method.value === item.payment_method)?.label}</strong>
        <p>{dateTime.format(new Date(item.occurred_at))} · {platforms.find((p) => p.id === item.platform_id)?.name} · {item.shift_id ? 'Vinculado a jornada' : 'Sin jornada'}
          {item.cash_received ? ` · Vuelto ${asMoney((cents(item.cash_received) - cents(item.amount)) / 100)}` : ''}
          {item.entered_by && item.entered_by !== userId ? ' · Registrado por tu pareja' : ''}</p>
        {!item.shift_id && <AppSelect label="Asociar a jornada" name={`receipt-${item.id}`} value="" options={shiftOptions.filter((option) =>
          option.value && shifts.some((s) => s.id === option.value && s.platform_id === item.platform_id && shiftAt(s, item.occurred_at)))}
          onValueChange={(value) => void act(async () => {
          const { error } = await client.from('courier_receipts').update({ shift_id: value }).eq('id', item.id); if (error) throw error;
        }, 'Cobro asociado a la jornada.')} />}
        <ReceiptEditor item={item} shifts={shifts} busy={busy} onSave={(data, method, chosenShift) => void act(async () => {
          const { error } = await client.from('courier_receipts').update({ amount: moneyInput(data.get('amount')),
            payment_method: method, shift_id: chosenShift || null,
            occurred_at: fromLimaDateTime(String(data.get('occurred_at'))),
            cash_received: method === 'cash' ? moneyInput(data.get('cash_received'), true) : null,
            description: String(data.get('description') ?? '').trim(),
          }).eq('id', item.id); if (error) throw error;
        }, 'Cobro actualizado.')} />
      </li>)}</ul>)}
    </> : section === 'expenses' ? <>
      <h2>Gastos de reparto</h2>
      <nav className="section-tabs" aria-label="Pantallas de gastos de reparto">
        {([{ key: 'register', label: '+ Registrar' }, { key: 'history', label: 'Historial' },
          { key: 'rules', label: 'Recurrentes' }, { key: 'categories', label: 'Categorías' }] as const).map((item) =>
          <button key={item.key} type="button" className="secondary" aria-current={expenseScreen === item.key ? 'page' : undefined}
            onClick={() => setExpenseScreen(item.key)}>{item.label}</button>)}
      </nav>
      {expenseScreen === 'categories' && <>
      <form className="courier-form" onSubmit={(event) => { event.preventDefault(); const form = event.currentTarget; const data = new FormData(form);
        void act(async () => { const { error } = await client.from('courier_categories').insert({
          user_id: userId, name: String(data.get('name')).trim(), kind: categoryKind,
        }); if (error) throw error; form.reset(); }, 'Categoría creada.'); }}>
        <AppLabel>Nueva categoría<AppInput name="name" maxLength={80} required /></AppLabel>
        <AppSelect label="Tipo" name="kind" value={categoryKind}
          options={[{ value: 'operational', label: 'Operativa' }, { value: 'personal', label: 'Personal' }]} onValueChange={setCategoryKind} />
        <button disabled={busy}>Añadir categoría</button>
      </form>
      {categories.length > 0 && <ul className="courier-chips">{categories.map((item) => <li key={item.id}>
        {item.name} · {item.kind === 'operational' ? 'Trabajo' : 'Personal'}
        <button className="text-button" disabled={busy} onClick={() => void act(async () => { const { error } = await client.from('courier_categories')
          .update({ active: !item.active }).eq('id', item.id); if (error) throw error; }, 'Categoría actualizada.')}>
          {item.active ? 'Archivar' : 'Activar'}</button>
        <CategoryRemoval item={item} categories={categories} busy={busy} onRemove={(replacement) => void act(async () => {
          const { data, error } = await client.rpc('courier_remove_category', { p_category_id: item.id, p_replacement_id: replacement });
          if (error || data !== 'deleted') throw error ?? new Error(data === 'in_use'
            ? 'Tiene registros. Elige otra categoría para conservarlos.' : 'No se pudo eliminar la categoría.');
        }, 'Categoría eliminada y registros conservados.')} />
      </li>)}</ul>}
      </>}
      {expenseScreen === 'register' && <>
      <form ref={expenseForm} className="courier-form" onSubmit={(event) => { event.preventDefault(); const form = event.currentTarget; const data = new FormData(form);
        if (!expenseCategoryId && !activeCategories[0]) return;
        void act(async () => { const { error } = await client.from('courier_expenses').insert({ user_id: userId,
          category_id: expenseCategoryId || activeCategories[0].id, shift_id: expenseShiftId || null,
          description: String(data.get('description')).trim(), amount: moneyInput(data.get('amount')),
          occurred_at: paidDate(String(data.get('occurred_on'))), payment_method: expenseMethod,
          cash_paid: expenseMethod === 'cash' ? moneyInput(data.get('cash_paid'), true) : null,
          paid_with_ruc: data.get('paid_with_ruc') === 'on', notes: String(data.get('notes') ?? ''),
        }); if (error) throw error; form.reset(); clearCourierDraft(userId, 'expense'); }, 'Gasto registrado.'); }}>
        <AppLabel>Descripción<AppInput name="description" maxLength={200} defaultValue={expenseDraft?.description ?? ''} required /></AppLabel>
        <AppLabel>Importe (PEN)<AppInput name="amount" type="number" min="0.01" step="0.01" defaultValue={expenseDraft?.amount ?? ''} required /></AppLabel>
        <AppLabel>Fecha<AppDateInput name="occurred_on" defaultValue={expenseDraft?.occurred_on ?? today()} required /></AppLabel>
        <AppSelect label="Categoría" name="category" value={expenseCategoryId || activeCategories[0]?.id || ''}
          options={activeCategories.map((item) => ({ value: item.id, label: `${item.name} · ${item.kind === 'operational' ? 'Trabajo' : 'Personal'}` }))}
          onValueChange={setExpenseCategoryId} />
        <AppSelect label="Jornada" name="shift" value={expenseShiftId} options={shiftOptions} onValueChange={setExpenseShiftId} />
        <AppSelect label="Método de pago" name="method" value={expenseMethod} options={methods} onValueChange={setExpenseMethod} />
        {expenseMethod === 'cash' && <AppLabel>Efectivo entregado (opcional)<AppInput name="cash_paid" type="number" min="0" step="0.01" defaultValue={expenseDraft?.cash_paid ?? ''} /></AppLabel>}
        <AppLabel className="courier-check"><AppCheckbox name="paid_with_ruc"
          defaultChecked={Boolean(ruc && expenseDraft?.paid_with_ruc === 'on')} disabled={!ruc} />
          Se pagó con mi RUC {ruc ? `(${ruc})` : '· configúralo en Ajustes'}</AppLabel>
        <AppLabel>Nota<AppInput name="notes" maxLength={500} defaultValue={expenseDraft?.notes ?? ''} /></AppLabel>
        <button disabled={busy || activeCategories.length === 0}>Guardar gasto</button>
        <button type="button" className="secondary" onClick={() => { if (expenseForm.current) { saveCourierDraft(userId, 'expense', expenseForm.current); setMessage('Borrador del gasto guardado en este navegador por 7 días.'); } }}>Guardar borrador</button>
      </form>
      {expenses.length > 0 && <><h2>Gastos frecuentes</h2><div className="courier-chips">{Array.from(new Set(expenses.map((item) => item.description.toLowerCase())))
        .filter((name) => expenses.filter((item) => item.description.toLowerCase() === name).length >= 2).slice(0, 6)
        .map((name) => <button type="button" key={name} className="secondary" onClick={() => {
          const prior = expenses.find((item) => item.description.toLowerCase() === name);
          if (!prior || !expenseForm.current) return;
          const fields = expenseForm.current.elements;
          (fields.namedItem('description') as HTMLInputElement).value = prior.description;
          (fields.namedItem('amount') as HTMLInputElement).value = prior.amount;
          setExpenseCategoryId(prior.category_id); setExpenseMethod(prior.payment_method ?? 'cash');
          setMessage('Revisa el importe y confirma el nuevo gasto con Guardar gasto.');
        }}>{name} · usar como base</button>)}</div></>}
      {activeCategories.length === 0 && <div className="empty-state"><p>Primero crea una categoría para registrar gastos.</p>
        <button type="button" onClick={() => setExpenseScreen('categories')}>Crear categoría</button></div>}
      </>}
      {expenseScreen === 'rules' && <>
      <h2>Reglas recurrentes</h2>
      <form className="courier-form" onSubmit={(event) => { event.preventDefault(); const form = event.currentTarget; const data = new FormData(form);
        if (!recurringCategoryId && !activeCategories[0]) return;
        void act(async () => { const { error } = await client.from('courier_recurring').insert({ user_id: userId,
          category_id: recurringCategoryId || activeCategories[0].id, description: String(data.get('description')).trim(),
          amount: moneyInput(data.get('amount')), cadence: recurringCadence, anchor_date: data.get('anchor_date'),
        }); if (error) throw error; form.reset(); }, 'Regla creada. Cada pago necesita tu confirmación.'); }}>
        <AppLabel>Descripción<AppInput name="description" maxLength={200} required /></AppLabel>
        <AppLabel>Importe (PEN)<AppInput name="amount" type="number" min="0.01" step="0.01" required /></AppLabel>
        <AppLabel>Primera fecha<AppDateInput name="anchor_date" defaultValue={today()} required /></AppLabel>
        <AppSelect label="Categoría" name="category" value={recurringCategoryId || activeCategories[0]?.id || ''}
          options={activeCategories.map((item) => ({ value: item.id, label: item.name }))} onValueChange={setRecurringCategoryId} />
        <AppSelect label="Frecuencia" name="cadence" value={recurringCadence}
          options={[{ value: 'weekly', label: 'Semanal' }, { value: 'monthly', label: 'Mensual' }]} onValueChange={setRecurringCadence} />
        <button disabled={busy || activeCategories.length === 0}>Crear regla</button>
      </form>
      {recurring.length > 0 && <ul className="courier-list">{recurring.map((item) => { const due = nextDue(item, expenses);
        return <li key={item.id}><strong>{item.description} · {asMoney(item.amount)}</strong>
          <p>{item.cadence === 'weekly' ? 'Semanal' : 'Mensual'} · Próxima fecha {due} · {item.active ? 'Activa' : 'Archivada'}</p>
          {item.active && <button type="button" disabled={busy} onClick={async () => {
            if (!await confirmAction(`¿Registrar el pago de ${item.description} por ${asMoney(item.amount)}?`)) return;
            void act(async () => { const { error } = await client.from('courier_expenses').insert({ user_id: userId,
              category_id: item.category_id, recurring_id: item.id, due_date: due, occurred_at: paidDate(due),
              description: item.description, amount: item.amount,
            }); if (error) throw error; }, 'Pago recurrente confirmado.');
          }}>Confirmar pago</button>}
          <button type="button" className="text-button" disabled={busy} onClick={() => void act(async () => {
            const { error } = await client.from('courier_recurring').update({ active: !item.active }).eq('id', item.id); if (error) throw error;
          }, 'Regla actualizada.')}>{item.active ? 'Archivar regla' : 'Reactivar regla'}</button>
        </li>;
      })}</ul>}
      </>}
      {expenseScreen === 'history' && <>
      <h2>Historial de gastos</h2>
      {expenses.length === 0 ? <div className="empty-state"><p>Aún no hay gastos.</p>
        <button type="button" onClick={() => setExpenseScreen('register')}>Registrar el primero</button></div> : <ul className="courier-list">{expenses.map((item) => <li key={item.id}>
        <strong>{item.description} · {asMoney(item.amount)}</strong>
        <p>{dateTime.format(new Date(item.occurred_at))} · {categories.find((cat) => cat.id === item.category_id)?.name}
          {item.shift_id ? ' · Jornada' : ''} {item.ruc ? ` · RUC ${item.ruc}` : ''}
          {item.entered_by && item.entered_by !== userId ? ' · Registrado por tu pareja' : ''}</p>
        <ExpenseEditor item={item} categories={categories} ruc={ruc} busy={busy} onSave={(data, categoryId, paymentMethod) => void act(async () => {
          const { error } = await client.from('courier_expenses').update({
            description: String(data.get('description') ?? '').trim(), amount: moneyInput(data.get('amount')),
            occurred_at: paidDate(String(data.get('occurred_on'))), category_id: categoryId,
            payment_method: paymentMethod, cash_paid: paymentMethod === 'cash' ? moneyInput(data.get('cash_paid'), true) : null,
            paid_with_ruc: data.get('paid_with_ruc') === 'on', notes: String(data.get('notes') ?? ''),
          }).eq('id', item.id); if (error) throw error;
        }, 'Gasto actualizado.')} />
        <button className="text-button" disabled={busy} onClick={async () => { if (!await confirmAction('¿Eliminar este gasto?')) return;
          void act(async () => { const { error } = await client.from('courier_expenses').delete().eq('id', item.id); if (error) throw error; }, 'Gasto eliminado.'); }}>Eliminar</button>
      </li>)}</ul>}
      </>}
    </> : <>
      <h2>Combustible</h2>
      {registerHistoryTabs}
      {financeScreen === 'register' && <>
      <p>Las recargas se registran aparte y cuentan una sola vez en los reportes.</p>
      <form className="courier-form" onSubmit={(event) => { event.preventDefault(); const form = event.currentTarget; const data = new FormData(form);
        void act(async () => { const { error } = await client.from('courier_fuel').insert({ user_id: userId,
          amount: moneyInput(data.get('amount')), liters: String(data.get('liters') ?? '') || null,
          odometer_km: String(data.get('odometer_km') ?? '') || null, full_tank: data.get('full_tank') === 'on',
          shift_id: fuelShiftId || null, payment_method: fuelMethod,
          cash_paid: fuelMethod === 'cash' ? moneyInput(data.get('cash_paid'), true) : null,
          notes: String(data.get('notes') ?? ''),
        }); if (error) throw error; form.reset(); }, 'Recarga guardada.'); }}>
        <AppLabel>Importe (PEN)<AppInput name="amount" type="number" min="0.01" step="0.01" required /></AppLabel>
        <AppLabel>Litros<AppInput name="liters" type="number" min="0.001" step="0.001" /></AppLabel>
        <AppLabel>Odómetro (km)<AppInput name="odometer_km" type="number" min="0" step="0.1" /></AppLabel>
        <AppSelect label="Jornada" name="shift" value={fuelShiftId} options={shiftOptions} onValueChange={setFuelShiftId} />
        <AppSelect label="Método" name="method" value={fuelMethod} options={methods} onValueChange={setFuelMethod} />
        {fuelMethod === 'cash' && <AppLabel>Efectivo entregado<AppInput name="cash_paid" type="number" min="0" step="0.01" /></AppLabel>}
        <AppLabel className="courier-check"><AppCheckbox name="full_tank" /> Tanque lleno</AppLabel>
        <AppLabel>Notas<AppInput name="notes" maxLength={500} /></AppLabel>
        <button disabled={busy}>Guardar recarga</button>
      </form>
      </>}
      {financeScreen === 'history' && (fuel.length === 0 ? <div className="empty-state"><p>Aún no hay recargas.</p>
        <button type="button" onClick={() => setFinanceScreen('register')}>Registrar la primera</button></div> : <ul className="courier-list">{fuel.map((item) => <li key={item.id}>
        <strong>{asMoney(item.amount)} · {item.liters ?? '—'} L</strong>
        <p>{dateTime.format(new Date(item.occurred_at))} · {item.odometer_km ?? '—'} km · {item.full_tank ? 'Tanque lleno' : 'Recarga parcial'}</p>
        <FuelEditor item={item} busy={busy} onSave={(data, method) => void act(async () => {
          const { error } = await client.from('courier_fuel').update({ amount: moneyInput(data.get('amount')),
            liters: String(data.get('liters') ?? '') || null, odometer_km: String(data.get('odometer_km') ?? '') || null,
            payment_method: method, cash_paid: method === 'cash' ? moneyInput(data.get('cash_paid'), true) : null,
            full_tank: data.get('full_tank') === 'on', notes: String(data.get('notes') ?? ''),
          }).eq('id', item.id); if (error) throw error;
        }, 'Recarga actualizada.')} />
      </li>)}</ul>)}
    </>}
  </div>;
}
