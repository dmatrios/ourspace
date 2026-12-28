'use client';
import './styles/income-target.css';
import './styles/finance.css';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { connect } from '../lib/supabase';
import { allRows } from '../lib/supabase-pages';
import { cents, nextDay, periodBounds, type FinancePlan } from '../lib/finance-plan';
import { type Debt } from '../lib/finance-debt';
import { incomeTargetSummary, workTargetActual, type MonthlyTarget, type WorkTargetData } from '../lib/income-target';
import { AppInput, AppLabel } from './ui-fields';
import { LavenderMonthPicker } from './lavender-ui';
import { moneyFromCents } from './lavender-money';
import { LoadingState, LoadError } from './load-state';

type Client = NonNullable<ReturnType<typeof connect>>;
type Scope = 'personal' | 'shared';
type DebtPayment = { debt_id: string; expense_id: string };
type PaymentExpense = { id: string; space_id: string | null; entry_kind: 'income' | 'expense'; occurred_on: string; amount: string | number };
type ShiftPlan = { scheduled_start_at: string; scheduled_end_at: string; status: string; started_shift_id: string | null };
type TargetForm = { reserve_amount: string; savings_amount: string; available_assigned: string;
  fallback_net_hourly: string; weekly_hours_available: string; planned_shifts_remaining: string };
const todayLima = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const initialForm = (): TargetForm => ({ reserve_amount: '0', savings_amount: '0', available_assigned: '0',
  fallback_net_hourly: '', weekly_hours_available: '', planned_shifts_remaining: '' });
const formFromTarget = (target: MonthlyTarget | null): TargetForm => target ? {
  reserve_amount: String(target.reserve_amount), savings_amount: String(target.savings_amount),
  available_assigned: String(target.available_assigned), fallback_net_hourly: target.fallback_net_hourly === null ? '' : String(target.fallback_net_hourly),
  weekly_hours_available: target.weekly_hours_available === null ? '' : String(target.weekly_hours_available),
  planned_shifts_remaining: target.planned_shifts_remaining === null ? '' : String(target.planned_shifts_remaining),
} : initialForm();
const validMoney = (value: string) => /^\d{1,10}(?:\.\d{1,2})?$/.test(value);

export default function IncomeTarget({ client, userId, spaceId, canShare, onPlans, onDebts }: {
  client: Client; userId: string; spaceId: string | null; canShare: boolean; onPlans: () => void; onDebts: () => void;
}) {
  const [scope, setScope] = useState<Scope>('personal');
  const [month, setMonth] = useState(() => todayLima().slice(0, 7));
  const [plans, setPlans] = useState<FinancePlan[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [payments, setPayments] = useState<DebtPayment[]>([]);
  const [paymentExpenses, setPaymentExpenses] = useState<PaymentExpense[]>([]);
  const [targets, setTargets] = useState<MonthlyTarget[]>([]);
  const [work, setWork] = useState<WorkTargetData>({ earnings: [], confirmations: [], expenses: [], fuel: [], categories: [], shifts: [], pauses: [] });
  const [shiftPlans, setShiftPlans] = useState<ShiftPlan[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [form, setForm] = useState<TargetForm>(initialForm);
  const refresh = useCallback(async () => {
    try {
      const [nextPlans, nextDebts, nextPayments, nextExpenses, nextTargets, earnings, confirmations,
        workExpenses, fuel, categories, shifts, pauses, scheduled] = await Promise.all([
        allRows<FinancePlan>(client, 'finance_plans', 'id,owner_id,space_id,scope,kind,variability,name,category_key,expected_amount,low_amount,high_amount,frequency,starts_on,ends_on,active'),
        allRows<Debt>(client, 'finance_debts', 'id,owner_id,space_id,scope,creditor,concept,principal_amount,interest_amount,fee_amount,installment_amount,installment_count,first_due_on,reprogrammed,active'),
        allRows<DebtPayment>(client, 'finance_debt_payments', 'debt_id,expense_id'),
        allRows<PaymentExpense>(client, 'expenses', 'id,space_id,entry_kind,occurred_on,amount'),
        allRows<MonthlyTarget>(client, 'finance_monthly_targets', 'id,owner_id,space_id,scope,month_start,reserve_amount,savings_amount,available_assigned,fallback_net_hourly,weekly_hours_available,planned_shifts_remaining'),
        allRows<WorkTargetData['earnings'][number]>(client, 'courier_earnings', 'platform_id,earned_on,reported_amount,tips,bonuses,tips_included,bonuses_included'),
        allRows<WorkTargetData['confirmations'][number]>(client, 'courier_daily_confirmations', 'platform_id,earned_on,confirmed_amount'),
        allRows<WorkTargetData['expenses'][number]>(client, 'courier_expenses', 'category_id,occurred_at,amount'),
        allRows<WorkTargetData['fuel'][number]>(client, 'courier_fuel', 'occurred_at,amount'),
        allRows<WorkTargetData['categories'][number]>(client, 'courier_categories', 'id,kind'),
        allRows<WorkTargetData['shifts'][number]>(client, 'courier_shifts', 'id,started_at,ended_at'),
        allRows<WorkTargetData['pauses'][number]>(client, 'courier_pauses', 'shift_id,started_at,ended_at'),
        allRows<ShiftPlan>(client, 'courier_shift_plans', 'scheduled_start_at,scheduled_end_at,status,started_shift_id'),
      ]);
      setPlans(nextPlans); setDebts(nextDebts); setPayments(nextPayments); setPaymentExpenses(nextExpenses); setTargets(nextTargets);
      setWork({ earnings, confirmations, expenses: workExpenses, fuel, categories, shifts, pauses }); setShiftPlans(scheduled);
      setError(false);
    } catch { setError(true); } finally { setLoaded(true); }
  }, [client]);
  useEffect(() => { const timer = window.setTimeout(() => { void refresh(); }, 0); return () => window.clearTimeout(timer); }, [refresh]);
  const target = targets.find((item) => item.month_start === `${month}-01` && item.scope === scope &&
    (scope === 'shared' ? item.space_id === spaceId : item.owner_id === userId)) ?? null;
  useEffect(() => { const timer = window.setTimeout(() => setForm(formFromTarget(target)), 0); return () => window.clearTimeout(timer); }, [target]);
  const currentPlans = plans.filter((item) => item.scope === scope && (scope === 'shared' ? item.space_id === spaceId : item.owner_id === userId));
  const currentDebts = debts.filter((item) => item.scope === scope && (scope === 'shared' ? item.space_id === spaceId : item.owner_id === userId));
  const paymentAmounts = payments.flatMap((item) => { const expense = paymentExpenses.find((row) => row.id === item.expense_id);
    return expense ? [{ debt_id: item.debt_id, paid_on: expense.occurred_on, amount: cents(expense.amount) }] : []; });
  const { start, end } = periodBounds(`${month}-01`, 'month');
  const today = todayLima();
  const historyStart = nextDay(today, -60);
  const history = useMemo(() => workTargetActual(work, historyStart, nextDay(today, 1), new Date().toISOString()), [work, historyStart, today]);
  const currentWork = useMemo(() => workTargetActual(work, start, end, new Date().toISOString()), [work, start, end]);
  const sharedIncome = paymentExpenses.filter((item) => scope === 'shared' && item.space_id === spaceId
    && item.entry_kind === 'income' && item.occurred_on >= start && item.occurred_on < end)
    .reduce((sum, item) => sum + cents(item.amount), 0);
  const futureShifts = shiftPlans.filter((item) => item.status === 'scheduled' && !item.started_shift_id
    && item.scheduled_start_at >= new Date().toISOString() && item.scheduled_start_at < `${end}T00:00:00-05:00`);
  const scheduledHours = futureShifts.reduce((sum, item) => sum + Math.max(0, Date.parse(item.scheduled_end_at) - Date.parse(item.scheduled_start_at)) / 3600000, 0);
  const summary = incomeTargetSummary({ plans: currentPlans, debts: currentDebts, payments: paymentAmounts, target, month, today,
    workNetEarned: scope === 'personal' ? currentWork.net : 0,
    historicalNetHourly: history.hours ? history.net / history.hours : 0,
    historicalHours: history.hours, historicalShifts: history.workedShifts, scheduledHours, scheduledShifts: futureShifts.length });
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (saving) return;
    if (!validMoney(form.reserve_amount) || !validMoney(form.savings_amount) || !validMoney(form.available_assigned)
      || (form.fallback_net_hourly && (!validMoney(form.fallback_net_hourly) || Number(form.fallback_net_hourly) <= 0))
      || (form.weekly_hours_available && (Number(form.weekly_hours_available) < 0 || Number(form.weekly_hours_available) > 168))
      || (form.planned_shifts_remaining && (!/^\d{1,3}$/.test(form.planned_shifts_remaining) || Number(form.planned_shifts_remaining) > 100))) {
      setMessage('Revisa los importes y las horas disponibles.'); return;
    }
    setSaving(true); setMessage('');
    const values = { reserve_amount: form.reserve_amount, savings_amount: form.savings_amount, available_assigned: form.available_assigned,
      fallback_net_hourly: form.fallback_net_hourly || null, weekly_hours_available: form.weekly_hours_available || null,
      planned_shifts_remaining: form.planned_shifts_remaining || null };
    try {
      const query = target ? client.from('finance_monthly_targets').update(values).eq('id', target.id)
        : client.from('finance_monthly_targets').insert({ ...values, owner_id: userId, space_id: scope === 'shared' ? spaceId : null,
          scope, month_start: `${month}-01` });
      const { data, error: saveError } = await query.select('id').maybeSingle();
      if (saveError || !data) throw saveError ?? new Error('Target unavailable');
      await refresh(); setMessage('Plan mensual guardado.');
    } catch { setMessage('No se pudo guardar el plan mensual.'); } finally { setSaving(false); }
  }
  return <section className="finance-page income-target-page">
    <div className="lav-page-heading"><h1>Cuánto necesito generar</h1><p>Organiza lo que quieres cubrir este mes y cuánto te falta.</p></div>
    <nav className="lav-scope-tabs" aria-label="Plan de ingresos"><button type="button" aria-current={scope === 'personal' ? 'page' : undefined} onClick={() => setScope('personal')}>Personal</button>
      {canShare && <button type="button" aria-current={scope === 'shared' ? 'page' : undefined} onClick={() => setScope('shared')}>Pareja</button>}</nav>
    <LavenderMonthPicker month={month} onMonth={setMonth} />
    {message && <p className="lav-inline-status" role="status">{message}</p>}
    {!loaded ? <LoadingState label="Preparando tu plan…" /> : error ? <LoadError onRetry={() => void refresh()} /> : <>
      <div className="finance-summary-grid">
        <div className="finance-summary-card"><small>Ingreso variable necesario</small><strong>{moneyFromCents(summary.variableNeeded)}</strong><span>Después de ingresos previstos y saldo asignado</span></div>
        <div className="finance-summary-card"><small>{scope === 'personal' ? 'Generado en Reparto' : 'Ingresos compartidos registrados'}</small><strong>{moneyFromCents(scope === 'personal' ? summary.workNetEarned : sharedIncome)}</strong><span>{scope === 'personal' ? 'Neto estimado del mes' : 'Se comparan aparte del plan'}</span></div>
        <div className="finance-summary-card"><small>Por generar</small><strong>{moneyFromCents(summary.remaining)}</strong><span>Para completar este objetivo</span></div>
      </div>
      <div className="finance-list income-target-breakdown">
        {([['Gastos previstos', summary.expenses], ['Cuotas pendientes del período', summary.debtDue], ['Reserva', summary.reserves],
          ['Ahorro deseado', summary.savings], ['Ingresos fijos previstos', -summary.fixedIncome],
          ['Otros ingresos previstos', -summary.otherIncome], ['Saldo disponible asignado', -summary.availableAssigned]] as const).map(([label, amount]) =>
          <div className="finance-row" key={label}><span>{label}</span><strong>{moneyFromCents(amount)}</strong></div>)}
      </div>
      <p className="finance-note">El saldo asignado lo indicas tú; no se toma automáticamente de una cuenta bancaria. Las cuotas vinculadas a un gasto previsto se cuentan una sola vez.{scope === 'shared' ? ' Los ingresos compartidos registrados se muestran aparte para no descontarlos dos veces de los ingresos previstos.' : ''}</p>
      {scope === 'personal' && <div className="finance-summary-grid">
        <div className="finance-summary-card"><small>Por semana restante</small><strong>{summary.weeklyNeeded === null ? '—' : moneyFromCents(summary.weeklyNeeded)}</strong></div>
        <div className="finance-summary-card"><small>Por jornada restante</small><strong>{summary.shiftNeeded === null ? '—' : moneyFromCents(summary.shiftNeeded)}</strong><span>{summary.shiftsRemaining} previstas</span></div>
        <div className="finance-summary-card"><small>Horas estimadas</small><strong>{summary.hoursNeeded === null ? '—' : `${Math.ceil(summary.hoursNeeded)} h`}</strong><span>{summary.rateSource === 'historical' ? 'Según tu resultado neto reciente' : summary.rateSource === 'configured' ? 'Según tu estimación' : 'Indica una estimación por hora'}</span></div>
      </div>}
      {scope === 'personal' && summary.fitsAvailability === false && <p className="lav-inline-status" role="status">Con tus horas disponibles, esta meta no parece alcanzable este mes. Puedes revisar gastos, ahorro o el plazo; tus turnos no cambiarán solos.</p>}
      {scope === 'personal' && <p className="finance-note">Reparto este mes: {moneyFromCents(currentWork.gross)} brutos − {moneyFromCents(currentWork.operational + currentWork.fuel)} de trabajo = {moneyFromCents(currentWork.net)} netos estimados. Los cobros no se suman como ingreso adicional.</p>}
      <form className="income-target-form" onSubmit={(event) => void save(event)}>
        <h2>Ajusta tu objetivo</h2><div className="income-target-fields">
          <AppLabel>Para reserva (S/)<AppInput type="number" min="0" step="0.01" value={form.reserve_amount} onChange={(event) => setForm({ ...form, reserve_amount: event.currentTarget.value })} required /></AppLabel>
          <AppLabel>Para ahorro (S/)<AppInput type="number" min="0" step="0.01" value={form.savings_amount} onChange={(event) => setForm({ ...form, savings_amount: event.currentTarget.value })} required /></AppLabel>
          <AppLabel>Saldo disponible que asignarás (S/)<AppInput type="number" min="0" step="0.01" value={form.available_assigned} onChange={(event) => setForm({ ...form, available_assigned: event.currentTarget.value })} required /></AppLabel>
          {scope === 'personal' && <><AppLabel>Horas disponibles por semana<AppInput type="number" min="0" max="168" step="0.5" value={form.weekly_hours_available} onChange={(event) => setForm({ ...form, weekly_hours_available: event.currentTarget.value })} placeholder="Opcional" /></AppLabel>
            <AppLabel>Jornadas que planeas hacer<AppInput type="number" min="0" max="100" step="1" value={form.planned_shifts_remaining} onChange={(event) => setForm({ ...form, planned_shifts_remaining: event.currentTarget.value })} placeholder="Usar turnos agendados" /></AppLabel>
            {summary.rateSource !== 'historical' && <AppLabel>Estimación neta por hora (S/)<AppInput type="number" min="0.01" step="0.01" value={form.fallback_net_hourly} onChange={(event) => setForm({ ...form, fallback_net_hourly: event.currentTarget.value })} placeholder="Si todavía faltan datos" /></AppLabel>}</>}
        </div><button type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Guardar objetivo'}</button>
      </form>
      <div className="finance-actions"><button type="button" className="secondary" onClick={onPlans}>Editar ingresos y gastos previstos</button>
        <button type="button" className="secondary" onClick={onDebts}>Ver deudas y fondos</button></div>
    </>}
  </section>;
}
