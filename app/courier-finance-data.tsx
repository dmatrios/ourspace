'use client';

import { dateTime, limaDateTime, type Shift, type Category, type Receipt, type Expense, type Fuel } from './courier-finance-model';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { connect } from '../lib/supabase';
import { readCourierDraft } from '../lib/courier-draft';
import { allRows, readPages } from '../lib/supabase-pages';
import { moneyInput, type Recurring } from './courier-finance-values';

type Client = NonNullable<ReturnType<typeof connect>>;
type Platform = { id: string; name: string; active: boolean };
type Earning = { id: string; platform_id: string; shift_id: string | null; earned_on: string; mode: 'daily' | 'shift';
  reported_amount: string; tips: string; bonuses: string; tips_included: boolean; bonuses_included: boolean; orders: number; notes: string; revision: number };
type History = { id: number; earning_id: string; before_value: Earning; after_value: Earning; changed_at: string };

export function useCourierFinance({ client, userId, platforms, shifts, earningMode, ruc, initialSection = 'earnings', initialShiftId = '', forceDailyEarning = false, onSaved, onBusy, initialRecord, quick = false, cashMargin }: {
  client: Client; userId: string; platforms: Platform[]; shifts: Shift[]; earningMode: 'daily' | 'shift'; ruc: string | null;
  quick?: boolean; cashMargin?: number | null;
  initialRecord?: string; onBusy?: (busy: boolean) => void;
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
  const [receiptDraft, setReceiptDraft] = useState(() => readCourierDraft(userId, 'receipt'));
  const [expenseDraft] = useState(() => readCourierDraft(userId, 'expense'));
  const [receiptVersion, setReceiptVersion] = useState(0);
  const expenseForm = useRef<HTMLFormElement>(null);
  const [section, setSection] = useState<'earnings' | 'receipts' | 'expenses' | 'fuel'>(initialSection);
  const [financeScreen, setFinanceScreen] = useState<'register' | 'history'>(initialRecord ? 'history' : 'register');
  const [expenseScreen, setExpenseScreen] = useState<'register' | 'history' | 'rules' | 'categories'>(initialRecord ? 'history' : 'register');
  const [platformId, setPlatformId] = useState('');
  const [shiftId, setShiftId] = useState(initialShiftId);
  const [expenseCategoryId, setExpenseCategoryId] = useState(expenseDraft?.category ?? '');
  const [expenseShiftId, setExpenseShiftId] = useState(initialShiftId || expenseDraft?.shift || '');
  const [expenseMethod, setExpenseMethod] = useState(expenseDraft?.method ?? 'cash');
  const [fuelShiftId, setFuelShiftId] = useState(initialShiftId);
  const [fuelMethod, setFuelMethod] = useState('cash');
  const [categoryKind, setCategoryKind] = useState('operational');
  const [recurringCategoryId, setRecurringCategoryId] = useState('');
  const [recurringCadence, setRecurringCadence] = useState('monthly');

  const refresh = useCallback(async () => {
    const read = <T,>(table: string, columns: string, needed: boolean): Promise<T[]> => {
      if (!quick) return allRows<T>(client, table, columns);
      if (!needed) return Promise.resolve([]);
      return readPages<T>((from, to) => {
        const query = client.from(table).select(columns, { count: 'exact' }).eq('user_id', userId);
        if (initialRecord && table !== 'courier_categories') query.eq('id', initialRecord);
        return query.order('id').range(from, to);
      });
    };
    const [categoriesList, earningsList, receiptsList, expensesList, fuelList, recurringList, historyList] = await Promise.all([
      read<Category>('courier_categories', 'id,name,kind,active', section === 'expenses'),
      read<Earning>('courier_earnings', 'id,platform_id,shift_id,earned_on,mode,reported_amount,tips,bonuses,tips_included,bonuses_included,orders,notes,revision', section === 'earnings' && !!initialRecord),
      read<Receipt>('courier_receipts', 'id,platform_id,shift_id,amount,payment_method,cash_received,description,occurred_at,entered_by', section === 'receipts' && !!initialRecord),
      read<Expense>('courier_expenses', 'id,category_id,shift_id,amount,description,occurred_at,payment_method,cash_paid,ruc,notes,recurring_id,due_date,entered_by,paid_with_ruc', section === 'expenses'),
      read<Fuel>('courier_fuel', 'id,shift_id,amount,liters,odometer_km,full_tank,occurred_at,payment_method,cash_paid,notes', section === 'fuel' && !!initialRecord),
      read<Recurring>('courier_recurring', 'id,category_id,description,amount,cadence,anchor_date,active', section === 'expenses' && !initialRecord),
      read<History>('courier_earnings_history', 'id,earning_id,before_value,after_value,changed_at', false),
    ]);
    setCategories(categoriesList.sort((a, b) => a.name.localeCompare(b.name)));
    setEarnings(earningsList.sort((a, b) => b.earned_on.localeCompare(a.earned_on)));
    setReceipts(receiptsList.sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)));
    setExpenses(expensesList.sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)));
    setFuel(fuelList.sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)));
    setRecurring(recurringList.sort((a, b) => a.anchor_date.localeCompare(b.anchor_date)));
    setHistory(historyList.sort((a, b) => b.changed_at.localeCompare(a.changed_at))); setLoaded(true); setLoadError(false);
  }, [client, userId, quick, initialRecord, section]);

  useEffect(() => {
    const update = () => { void refresh().catch(() => { setLoadError(true); setMessage('No se pudieron cargar los movimientos.'); }); };
    const first = window.setTimeout(update, 0);
    if (quick) return () => window.clearTimeout(first);
    const timer = window.setInterval(() => { if (!document.hidden) update(); }, 60000);
    window.addEventListener('focus', update);
    return () => { window.clearTimeout(first); window.clearInterval(timer); window.removeEventListener('focus', update); };
  }, [refresh, quick]);

  async function act(operation: () => Promise<void>, success: string) {
    if (operationRunning.current) return;
    operationRunning.current = true;
    setBusy(true); onBusy?.(true); setMessage('');
    try {
      await operation();
      if (!onBusy) await Promise.all([refresh(), onSaved()]);
      else if (section === 'expenses' && (expenseScreen === 'categories' || expenseScreen === 'rules')) await refresh();
      else await onSaved();
      setMessage(success);
    }
    catch (error) { setMessage(error instanceof Error ? error.message : 'No se pudo guardar. Comprueba los datos.'); }
    finally { operationRunning.current = false; setBusy(false); onBusy?.(false); }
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
        mode: formEarningMode, earned_on: formEarningMode === 'shift' ? limaDateTime(new Date(selectedShift!.started_at)).slice(0, 10) : data.get('earned_on'),
        reported_amount: moneyInput(data.get('reported_amount')), tips: moneyInput(data.get('tips')),
        bonuses: moneyInput(data.get('bonuses')), tips_included: data.get('tips_included') === 'on',
        bonuses_included: data.get('bonuses_included') === 'on', orders: Number(data.get('orders') ?? 0), notes: String(data.get('notes') ?? ''),
      }); if (error) throw error; form.reset();
    }, 'Ganancia registrada. Los cobros de pedidos no se suman dos veces.');
  }

  const activeCategories = categories.filter((item) => item.active);
  const shiftOptions = [{ value: '', label: 'Sin jornada' }, ...shifts.map((item) => ({ value: item.id,
    label: `${platforms.find((platform) => platform.id === item.platform_id)?.name ?? 'Plataforma'} · ${dateTime.format(new Date(item.started_at))}` }))];
  const registerHistoryTabs = <nav className="section-tabs" aria-label="Registro e historial">
    <button type="button" className="secondary" aria-current={financeScreen === 'register' ? 'page' : undefined}
      onClick={() => setFinanceScreen('register')}>+ Registrar</button>
    <button type="button" className="secondary" aria-current={financeScreen === 'history' ? 'page' : undefined}
      onClick={() => setFinanceScreen('history')}>Historial</button>
  </nav>;
  return {
    client, userId, platforms, shifts, earningMode, ruc, initialShiftId, forceDailyEarning,
    initialRecord, quick, cashMargin, act, activeCategories, shiftOptions, registerHistoryTabs,
    addEarning, categories, earnings, receipts, expenses, fuel, recurring, history, busy, loaded,
    loadError, setLoadError, retrying, setRetrying, message, setMessage, receiptDraft,
    setReceiptDraft, expenseDraft, receiptVersion, setReceiptVersion, section, setSection,
    financeScreen, setFinanceScreen, expenseScreen, setExpenseScreen, platformId, setPlatformId,
    shiftId, setShiftId, expenseCategoryId, setExpenseCategoryId, expenseShiftId, setExpenseShiftId,
    expenseMethod, setExpenseMethod, fuelShiftId, setFuelShiftId, fuelMethod, setFuelMethod,
    categoryKind, setCategoryKind, recurringCategoryId, setRecurringCategoryId, recurringCadence,
    setRecurringCadence, expenseForm, refresh
  };
}

export type CourierFinanceState = ReturnType<typeof useCourierFinance>;
