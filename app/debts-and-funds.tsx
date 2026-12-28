'use client';
import './styles/debts-funds.css';
import './styles/finance.css';

import { Modal } from '@mantine/core';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { connect } from '../lib/supabase';
import { allRows } from '../lib/supabase-pages';
import { cents } from '../lib/finance-plan';
import { debtProgress, fundBalance, installmentDay, type Debt, type Fund, type FundEntry } from '../lib/finance-debt';
import { AppCheckbox, AppInput, AppLabel, AppSelect, type AppSelectOption } from './ui-fields';
import { moneyFromCents } from './lavender-money';
import { LoadingState, LoadError } from './load-state';

type Client = NonNullable<ReturnType<typeof connect>>;
type Scope = 'personal' | 'shared';
type Expense = { id: string; space_id: string | null; occurred_on: string; amount: string | number; description: string; entry_kind: string };
type Payment = { id: string; debt_id: string; expense_id: string; created_at: string; note: string | null };
type DebtForm = { creditor: string; concept: string; principal_amount: string; interest_amount: string;
  fee_amount: string; installment_amount: string; installment_count: string; first_due_on: string; reprogrammed: boolean };
type FundForm = { name: string; target_amount: string };
const todayLima = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const timestampDay = (timestamp: string) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(timestamp));
const dateLabel = (day: string) => new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  .format(new Date(`${day}T12:00:00Z`));
const validMoney = (value: string, allowZero = false) => /^\d{1,10}(?:\.\d{1,2})?$/.test(value) && (allowZero || Number(value) > 0);
const freshDebt = (): DebtForm => ({ creditor: '', concept: '', principal_amount: '', interest_amount: '0', fee_amount: '0',
  installment_amount: '', installment_count: '1', first_due_on: todayLima(), reprogrammed: false });

export default function DebtsAndFunds({ client, userId, spaceId, canShare, onNewExpense, revision = 0 }: {
  revision?: number;
  client: Client; userId: string; spaceId: string | null; canShare: boolean; onNewExpense: (scope: Scope) => void;
}) {
  const [scope, setScope] = useState<Scope>('personal');
  const [section, setSection] = useState<'debts' | 'funds'>('debts');
  const [debts, setDebts] = useState<Debt[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [funds, setFunds] = useState<Fund[]>([]);
  const [entries, setEntries] = useState<FundEntry[]>([]);
  const [selectedDebtId, setSelectedDebtId] = useState<string | null>(null);
  const [selectedFundId, setSelectedFundId] = useState<string | null>(null);
  const [selectedExpenseId, setSelectedExpenseId] = useState('');
  const [fundDirection, setFundDirection] = useState<'add' | 'release'>('add');
  const [fundAmount, setFundAmount] = useState('');
  const [fundNote, setFundNote] = useState('');
  const [debtForm, setDebtForm] = useState<DebtForm | null>(null);
  const [debtId, setDebtId] = useState<string | null>(null);
  const [fundForm, setFundForm] = useState<FundForm | null>(null);
  const [fundId, setFundId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const refresh = useCallback(async () => {
    try {
      const [nextDebts, nextPayments, nextExpenses, nextFunds, nextEntries] = await Promise.all([
        allRows<Debt>(client, 'finance_debts', 'id,owner_id,space_id,scope,creditor,concept,principal_amount,interest_amount,fee_amount,installment_amount,installment_count,first_due_on,reprogrammed,active'),
        allRows<Payment>(client, 'finance_debt_payments', 'id,debt_id,expense_id,created_at,note'),
        allRows<Expense>(client, 'expenses', 'id,space_id,occurred_on,amount,description,entry_kind'),
        allRows<Fund>(client, 'finance_funds', 'id,owner_id,space_id,scope,name,target_amount,active'),
        allRows<FundEntry>(client, 'finance_fund_entries', 'id,fund_id,author_id,amount,note,created_at'),
      ]);
      setDebts(nextDebts); setPayments(nextPayments); setExpenses(nextExpenses); setFunds(nextFunds); setEntries(nextEntries);
      setError(false);
    } catch { setError(true); } finally { setLoaded(true); }
  }, [client]);
  useEffect(() => { const timer = window.setTimeout(() => { void refresh(); }, 0); return () => window.clearTimeout(timer); }, [refresh, revision]);
  const visibleDebts = debts.filter((item) => item.scope === scope && (scope === 'shared' ? item.space_id === spaceId : item.owner_id === userId));
  const visibleFunds = funds.filter((item) => item.scope === scope && (scope === 'shared' ? item.space_id === spaceId : item.owner_id === userId));
  const selectedDebt = visibleDebts.find((item) => item.id === selectedDebtId);
  const selectedFund = visibleFunds.find((item) => item.id === selectedFundId);
  const debtPayments = (id: string) => payments.filter((item) => item.debt_id === id);
  const paidCents = (id: string) => debtPayments(id).reduce((sum, item) => sum + cents(expenses.find((expense) => expense.id === item.expense_id)?.amount), 0);
  const availableExpenses = selectedDebt?.active ? expenses.filter((item) => item.entry_kind === 'expense'
    && item.space_id === selectedDebt.space_id && !payments.some((payment) => payment.expense_id === item.id)
    && cents(item.amount) <= debtProgress(selectedDebt, paidCents(selectedDebt.id), todayLima()).remaining) : [];
  const expenseOptions: AppSelectOption[] = availableExpenses.map((item) => ({ value: item.id,
    label: `${dateLabel(item.occurred_on)} · ${item.description} · ${moneyFromCents(cents(item.amount))}` }));
  function openDebt(item?: Debt) {
    setDebtId(item?.id ?? null);
    setDebtForm(item ? { creditor: item.creditor, concept: item.concept, principal_amount: String(item.principal_amount),
      interest_amount: String(item.interest_amount), fee_amount: String(item.fee_amount), installment_amount: String(item.installment_amount),
      installment_count: String(item.installment_count), first_due_on: item.first_due_on, reprogrammed: item.reprogrammed } : freshDebt());
  }
  function openFund(item?: Fund) {
    setFundId(item?.id ?? null); setFundForm(item ? { name: item.name, target_amount: String(item.target_amount) } : { name: '', target_amount: '' });
  }
  async function saveDebt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!debtForm || busy) return;
    const total = cents(debtForm.principal_amount) + cents(debtForm.interest_amount) + cents(debtForm.fee_amount);
    if (!debtForm.creditor.trim() || !debtForm.concept.trim() || !validMoney(debtForm.principal_amount)
      || !validMoney(debtForm.interest_amount, true) || !validMoney(debtForm.fee_amount, true)
      || !validMoney(debtForm.installment_amount) || !/^\d{1,3}$/.test(debtForm.installment_count)
      || Number(debtForm.installment_count) < 1 || Number(debtForm.installment_count) > 600
      || cents(debtForm.installment_amount) * Number(debtForm.installment_count) < total
      || !debtForm.first_due_on || (debtId && total < paidCents(debtId))) {
      setMessage('Revisa los importes: las cuotas deben cubrir el total, incluido lo ya pagado.'); return;
    }
    setBusy(true); setMessage('');
    try {
      const values = { creditor: debtForm.creditor.trim(), concept: debtForm.concept.trim(),
        principal_amount: debtForm.principal_amount, interest_amount: debtForm.interest_amount,
        fee_amount: debtForm.fee_amount, installment_amount: debtForm.installment_amount,
        installment_count: Number(debtForm.installment_count), first_due_on: debtForm.first_due_on,
        reprogrammed: debtForm.reprogrammed };
      const { data, error: saveError } = debtId
        ? await client.from('finance_debts').update(values).eq('id', debtId).select('id').maybeSingle()
        : await client.from('finance_debts').insert({ ...values, owner_id: userId, space_id: scope === 'shared' ? spaceId : null,
          scope }).select('id').maybeSingle();
      if (saveError || !data) throw saveError ?? new Error('Debt unavailable');
      setDebtForm(null); await refresh(); setMessage('Deuda guardada. Registra un gasto para marcar cada pago.');
    } catch { setMessage('No se pudo guardar la deuda.'); } finally { setBusy(false); }
  }
  async function saveFund(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!fundForm || busy) return;
    if (!fundForm.name.trim() || !validMoney(fundForm.target_amount)) { setMessage('Escribe un nombre y una meta mayor a cero.'); return; }
    setBusy(true); setMessage('');
    try {
      const values = { name: fundForm.name.trim(), target_amount: fundForm.target_amount };
      const { data, error: saveError } = fundId
        ? await client.from('finance_funds').update(values).eq('id', fundId).select('id').maybeSingle()
        : await client.from('finance_funds').insert({ ...values, owner_id: userId,
          space_id: scope === 'shared' ? spaceId : null, scope }).select('id').maybeSingle();
      if (saveError || !data) throw saveError ?? new Error('Fund unavailable');
      setFundForm(null); await refresh(); setMessage('Fondo guardado.');
    } catch { setMessage('No se pudo guardar el fondo.'); } finally { setBusy(false); }
  }
  async function linkPayment() {
    if (!selectedDebt || !selectedExpenseId || busy || !availableExpenses.some((item) => item.id === selectedExpenseId)) return;
    setBusy(true); setMessage('');
    try {
      const { data, error: saveError } = await client.from('finance_debt_payments').insert({ debt_id: selectedDebt.id,
        expense_id: selectedExpenseId, author_id: userId }).select('id').maybeSingle();
      if (saveError || !data) throw saveError ?? new Error('Payment unavailable');
      setSelectedExpenseId(''); await refresh(); setMessage('Pago vinculado al gasto. No se sumó otro gasto.');
    } catch { setMessage('No se pudo vincular ese gasto.'); } finally { setBusy(false); }
  }
  async function unlinkPayment(id: string) {
    if (busy) return; setBusy(true); setMessage('');
    try {
      const { data, error: removeError } = await client.from('finance_debt_payments').delete().eq('id', id).select('id').maybeSingle();
      if (removeError || !data) throw removeError ?? new Error('Payment unavailable');
      await refresh(); setMessage('Vínculo quitado. El gasto real se conserva.');
    } catch { setMessage('No se pudo corregir el vínculo.'); } finally { setBusy(false); }
  }
  async function adjustFund(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selectedFund || busy || !validMoney(fundAmount)) return;
    const amount = cents(fundAmount) * (fundDirection === 'release' ? -1 : 1);
    if (fundBalance(entries, selectedFund.id) + amount < 0) { setMessage('No puedes liberar más de lo apartado en este fondo.'); return; }
    setBusy(true); setMessage('');
    try {
      const { data, error: saveError } = await client.from('finance_fund_entries').insert({ fund_id: selectedFund.id,
        author_id: userId, amount: (amount / 100).toFixed(2), note: fundNote.trim() || null }).select('id').maybeSingle();
      if (saveError || !data) throw saveError ?? new Error('Allocation unavailable');
      setFundAmount(''); setFundNote(''); await refresh(); setMessage('Fondo actualizado. Tu balance real no cambió.');
    } catch { setMessage('No se pudo actualizar el fondo. Revisa el saldo apartado.'); } finally { setBusy(false); }
  }
  async function toggleActive(kind: 'debt' | 'fund', id: string, active: boolean) {
    if (busy) return; setBusy(true); setMessage('');
    try {
      const { data, error: saveError } = await client.from(kind === 'debt' ? 'finance_debts' : 'finance_funds')
        .update({ active: !active }).eq('id', id).select('id').maybeSingle();
      if (saveError || !data) throw saveError ?? new Error('Record unavailable'); await refresh();
    } catch { setMessage('No se pudo cambiar el estado.'); } finally { setBusy(false); }
  }
  return <section className="debt-fund-page planner-page lav-child">
    <div className="lav-page-heading"><h1>Deudas y fondos</h1><p>Consulta cuotas pendientes y apartados virtuales sin duplicar tus gastos.</p></div>
    <nav className="lav-scope-tabs" aria-label="Ámbito de deudas y fondos"><button type="button" aria-current={scope === 'personal' ? 'page' : undefined}
      onClick={() => { setScope('personal'); setSelectedDebtId(null); setSelectedFundId(null); }}>Personal</button>
      {canShare && <button type="button" aria-current={scope === 'shared' ? 'page' : undefined}
        onClick={() => { setScope('shared'); setSelectedDebtId(null); setSelectedFundId(null); }}>Pareja</button>}</nav>
    <nav className="section-tabs" aria-label="Deudas o fondos"><button type="button" aria-current={section === 'debts' ? 'page' : undefined}
      onClick={() => { setSection('debts'); setSelectedFundId(null); }}>Deudas</button>
      <button type="button" aria-current={section === 'funds' ? 'page' : undefined} onClick={() => { setSection('funds'); setSelectedDebtId(null); }}>Fondos</button></nav>
    {message && <p role="status" className="lav-inline-status">{message}</p>}
    {!loaded ? <LoadingState label="Cargando deudas y fondos…" /> : error ? <LoadError onRetry={() => void refresh()} /> : section === 'debts' ? selectedDebt ? <>
      <button type="button" className="secondary debt-back" onClick={() => setSelectedDebtId(null)}>‹ Todas las deudas</button>
      {(() => { const progress = debtProgress(selectedDebt, paidCents(selectedDebt.id), todayLima()); return <>
        <div className="debt-hero"><small>{selectedDebt.creditor}</small><h2>{selectedDebt.concept}</h2>
          <strong>{moneyFromCents(progress.remaining)} pendiente</strong><span data-state={progress.status}>{progress.status}</span>
          <p>{progress.overdue ? `${moneyFromCents(progress.overdue)} vencidos` : 'Cuotas al día'} · Última cuota prevista: {dateLabel(progress.lastDueOn)}</p></div>
        <div className="finance-summary-grid"><div className="finance-summary-card"><small>Total de la deuda</small><strong>{moneyFromCents(progress.total)}</strong></div>
          <div className="finance-summary-card"><small>Pagado</small><strong>{moneyFromCents(progress.paid)}</strong></div>
          <div className="finance-summary-card"><small>Cuotas por cubrir</small><strong>{progress.remainingInstallments}</strong></div></div>
        <p className="finance-note">Al terminar las cuotas y pagar el saldo, podrías disponer de {moneyFromCents(cents(selectedDebt.installment_amount))} más al mes desde {dateLabel(installmentDay(selectedDebt.first_due_on, selectedDebt.installment_count))}. Si queda algo pendiente, la deuda seguirá visible.</p>
        <div className="finance-actions"><button type="button" className="secondary" onClick={() => openDebt(selectedDebt)}>Editar deuda</button>
          <button type="button" className="secondary" disabled={busy} onClick={() => void toggleActive('debt', selectedDebt.id, selectedDebt.active)}>{selectedDebt.active ? 'Archivar' : 'Reactivar'}</button></div>
        <section className="debt-detail-section"><h3>Próximas cuotas previstas</h3><div className="finance-list">
          {Array.from({ length: selectedDebt.installment_count }, (_, index) => {
            const installment = cents(selectedDebt.installment_amount);
            const scheduled = Math.min(installment, Math.max(0, progress.total - index * installment));
            return { index, day: installmentDay(selectedDebt.first_due_on, index), remaining: Math.max(0, scheduled - Math.max(0, progress.paid - index * installment)) };
          }).filter((item) => item.remaining > 0).slice(0, 6).map(({ index, day, remaining }) =>
              <div key={index} className="finance-row"><span>Cuota {index + 1} · {dateLabel(day)}</span><strong>{moneyFromCents(remaining)}</strong></div>)}
          {progress.remaining === 0 && <p>Todas las cuotas están cubiertas.</p>}</div></section>
        <section className="debt-detail-section"><h3>Vincular un pago</h3><p>Elige un gasto ya registrado. También puedes registrar un gasto ahora y vincularlo al volver.</p>
          {expenseOptions.length > 0 && <div className="debt-link-form"><AppSelect label="Gasto disponible" name="expense" value={selectedExpenseId} options={expenseOptions}
            onValueChange={setSelectedExpenseId} /><button type="button" disabled={busy || !selectedExpenseId} onClick={() => void linkPayment()}>Vincular pago</button></div>}
          <button type="button" className="secondary" disabled={!selectedDebt.active} onClick={() => onNewExpense(scope)}>+ Registrar gasto</button>
          {!expenseOptions.length && <p>No hay gastos sin vincular que encajen con el importe pendiente.</p>}</section>
        <section className="debt-detail-section"><h3>Historial de pagos</h3><div className="finance-list">{debtPayments(selectedDebt.id).map((payment) => {
          const expense = expenses.find((item) => item.id === payment.expense_id); return <div className="finance-row" key={payment.id}>
            <div><strong>{expense?.description ?? 'Gasto eliminado'}</strong><small>{expense && dateLabel(expense.occurred_on)}</small></div>
            <b>{moneyFromCents(cents(expense?.amount))}</b><button type="button" className="text-button" disabled={busy} onClick={() => void unlinkPayment(payment.id)}>Desvincular</button></div>; })}
          {!debtPayments(selectedDebt.id).length && <p>Aún no hay pagos vinculados.</p>}</div></section>
      </>; })()}</> : <><div className="finance-section-head"><div><h2>Deudas</h2><p>Las cuotas previstas siguen pendientes hasta que vincules un gasto.</p></div>
        <button type="button" onClick={() => openDebt()}>+ Añadir deuda</button></div><div className="finance-list">{visibleDebts.map((item) => {
          const progress = debtProgress(item, paidCents(item.id), todayLima()); return <button key={item.id} type="button"
            className="debt-list-button" data-inactive={!item.active} onClick={() => setSelectedDebtId(item.id)}><span><strong>{item.concept}</strong><small>{item.creditor} · {progress.status}</small></span>
            <b>{moneyFromCents(progress.remaining)}</b><span aria-hidden="true">›</span></button>; })}
          {!visibleDebts.length && <p>Aún no registraste deudas en este ámbito.</p>}</div></> : selectedFund ? <>
      <button type="button" className="secondary debt-back" onClick={() => setSelectedFundId(null)}>‹ Todos los fondos</button>
      {(() => { const allocated = fundBalance(entries, selectedFund.id); return <><div className="debt-hero"><small>Fondo virtual</small><h2>{selectedFund.name}</h2>
        <strong>{moneyFromCents(allocated)} apartados</strong><p>Meta: {moneyFromCents(cents(selectedFund.target_amount))} · {Math.min(100, Math.round(allocated / cents(selectedFund.target_amount) * 100))}%</p>
        <progress value={Math.min(allocated, cents(selectedFund.target_amount))} max={cents(selectedFund.target_amount)} aria-label="Avance del fondo" /></div>
        <p className="finance-note">Este apartado organiza tu dinero; no verifica el saldo de tu banco ni crea un gasto.</p>
        <div className="finance-actions"><button type="button" className="secondary" onClick={() => openFund(selectedFund)}>Editar fondo</button>
          <button type="button" className="secondary" disabled={busy} onClick={() => void toggleActive('fund', selectedFund.id, selectedFund.active)}>{selectedFund.active ? 'Archivar' : 'Reactivar'}</button></div>
        <form className="finance-modal-form debt-detail-section" onSubmit={(event) => void adjustFund(event)}><h3>Actualizar apartado</h3>
          <AppSelect label="Acción" name="direction" value={fundDirection} options={[{ value: 'add', label: 'Apartar' }, { value: 'release', label: 'Liberar' }]}
            onValueChange={(value) => setFundDirection(value as typeof fundDirection)} />
          <AppLabel>Importe (S/)<AppInput type="number" min="0.01" step="0.01" required value={fundAmount} onChange={(event) => setFundAmount(event.currentTarget.value)} /></AppLabel>
          <AppLabel>Nota (opcional)<AppInput maxLength={250} value={fundNote} onChange={(event) => setFundNote(event.currentTarget.value)} /></AppLabel>
          <button type="submit" disabled={busy || !selectedFund.active}>Guardar movimiento del fondo</button></form>
        <section className="debt-detail-section"><h3>Historial</h3><div className="finance-list">{entries.filter((entry) => entry.fund_id === selectedFund.id)
          .sort((a, b) => b.created_at.localeCompare(a.created_at)).map((entry) => <div key={entry.id} className="finance-row"><div>
            <strong>{cents(entry.amount) >= 0 ? 'Apartado' : 'Liberado'}</strong><small>{dateLabel(timestampDay(entry.created_at))} · {entry.note || 'Sin nota'}</small></div>
            <b>{cents(entry.amount) >= 0 ? '+' : '−'}{moneyFromCents(Math.abs(cents(entry.amount)))}</b></div>)}
          {!entries.some((entry) => entry.fund_id === selectedFund.id) && <p>Aún no hay importes apartados.</p>}</div></section>
      </>; })()}</> : <><div className="finance-section-head"><div><h2>Fondos</h2><p>Separa metas de ahorro y reservas sin alterar el balance real.</p></div>
        <button type="button" onClick={() => openFund()}>+ Añadir fondo</button></div><div className="finance-list">{visibleFunds.map((item) =>
          <button type="button" key={item.id} className="debt-list-button" data-inactive={!item.active} onClick={() => setSelectedFundId(item.id)}>
            <span><strong>{item.name}</strong><small>Meta {moneyFromCents(cents(item.target_amount))}</small></span>
            <b>{moneyFromCents(fundBalance(entries, item.id))}</b><span aria-hidden="true">›</span></button>)}
          {!visibleFunds.length && <p>Aún no tienes fondos. Puedes crear uno para una meta o reserva.</p>}</div></>}
    <Modal opened={debtForm !== null} onClose={() => { if (!busy) setDebtForm(null); }} title={debtId ? 'Editar deuda' : 'Nueva deuda'} centered>
      {debtForm && <form className="finance-modal-form" onSubmit={(event) => void saveDebt(event)}>
        <AppLabel>Acreedor<AppInput required maxLength={120} value={debtForm.creditor} onChange={(event) => setDebtForm({ ...debtForm, creditor: event.currentTarget.value })} /></AppLabel>
        <AppLabel>Concepto<AppInput required maxLength={160} value={debtForm.concept} onChange={(event) => setDebtForm({ ...debtForm, concept: event.currentTarget.value })} /></AppLabel>
        <div className="planner-time-row"><AppLabel>Importe original (S/)<AppInput type="number" min="0.01" step="0.01" required value={debtForm.principal_amount}
          onChange={(event) => setDebtForm({ ...debtForm, principal_amount: event.currentTarget.value })} /></AppLabel>
          <AppLabel>Cuota prevista (S/)<AppInput type="number" min="0.01" step="0.01" required value={debtForm.installment_amount}
            onChange={(event) => setDebtForm({ ...debtForm, installment_amount: event.currentTarget.value })} /></AppLabel></div>
        <div className="planner-time-row"><AppLabel>Intereses (S/)<AppInput type="number" min="0" step="0.01" required value={debtForm.interest_amount}
          onChange={(event) => setDebtForm({ ...debtForm, interest_amount: event.currentTarget.value })} /></AppLabel>
          <AppLabel>Comisiones (S/)<AppInput type="number" min="0" step="0.01" required value={debtForm.fee_amount}
            onChange={(event) => setDebtForm({ ...debtForm, fee_amount: event.currentTarget.value })} /></AppLabel></div>
        <div className="planner-time-row"><AppLabel>Número de cuotas<AppInput type="number" min="1" max="600" step="1" required value={debtForm.installment_count}
          onChange={(event) => setDebtForm({ ...debtForm, installment_count: event.currentTarget.value })} /></AppLabel>
          <AppLabel>Primer vencimiento<AppInput type="date" required value={debtForm.first_due_on}
            onChange={(event) => setDebtForm({ ...debtForm, first_due_on: event.currentTarget.value })} /></AppLabel></div>
        <AppCheckbox label="Reprogramación acordada" checked={debtForm.reprogrammed}
          onChange={(event) => setDebtForm({ ...debtForm, reprogrammed: event.currentTarget.checked })} />
        <button type="submit" disabled={busy}>Guardar deuda</button></form>}
    </Modal>
    <Modal opened={fundForm !== null} onClose={() => { if (!busy) setFundForm(null); }} title={fundId ? 'Editar fondo' : 'Nuevo fondo'} centered>
      {fundForm && <form className="finance-modal-form" onSubmit={(event) => void saveFund(event)}>
        <AppLabel>Nombre<AppInput required maxLength={120} value={fundForm.name} onChange={(event) => setFundForm({ ...fundForm, name: event.currentTarget.value })} placeholder="Ej. Mudanza" /></AppLabel>
        <AppLabel>Meta (S/)<AppInput type="number" min="0.01" step="0.01" required value={fundForm.target_amount}
          onChange={(event) => setFundForm({ ...fundForm, target_amount: event.currentTarget.value })} /></AppLabel>
        <button type="submit" disabled={busy}>Guardar fondo</button></form>}
    </Modal>
  </section>;
}
