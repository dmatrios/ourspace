'use client';

import { confirmAction } from './confirm-action';
import { AppCheckbox, AppDateInput, AppInput, AppLabel, AppSelect } from './ui-fields';
import { CategoryRemoval, ExpenseEditor } from './courier-finance-editors';
import { dateTime, methods } from './courier-finance-model';
import { clearCourierDraft, saveCourierDraft } from '../lib/courier-draft';
import type { CourierFinanceState } from './courier-finance-data';
import { asMoney, moneyInput, today, paidDate, nextDue } from './courier-finance-values';

export function CourierExpenses({ finance }: { finance: CourierFinanceState }) {
  const {
    initialRecord, quick, expenseScreen, setExpenseScreen
  } = finance;
  return <>
    {!quick && <h2>Gastos de reparto</h2>}
    {!initialRecord && <nav className="section-tabs" aria-label="Pantallas de gastos de reparto">
      {([{ key: 'register', label: '+ Registrar' }, { key: 'history', label: 'Historial' },
        { key: 'rules', label: 'Recurrentes' }, { key: 'categories', label: 'Categorías' }] as const).filter(item => !quick || item.key === 'register' || item.key === 'categories').map((item) =>
        <button key={item.key} type="button" className="secondary" aria-current={expenseScreen === item.key ? 'page' : undefined}
          onClick={() => setExpenseScreen(item.key)}>{item.label}</button>)}
    </nav>}
    {expenseScreen === 'categories' && <ExpenseCategories finance={finance} />}
    {expenseScreen === 'register' && <ExpenseRegistration finance={finance} />}
    {expenseScreen === 'rules' && <RecurringExpenses finance={finance} />}
    {expenseScreen === 'history' && <ExpenseHistory finance={finance} />}
  </>;
}

function ExpenseCategories({ finance }: { finance: CourierFinanceState }) {
  const {
    client, userId, act, categories, busy, categoryKind, setCategoryKind
  } = finance;
  return <>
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
  </>;
}

function ExpenseRegistration({ finance }: { finance: CourierFinanceState }) {
  const {
    client, userId, ruc, act, activeCategories, shiftOptions, expenses, busy, setMessage, expenseDraft,
    setExpenseScreen, expenseCategoryId, setExpenseCategoryId, expenseShiftId, setExpenseShiftId,
    expenseMethod, setExpenseMethod, expenseForm
  } = finance;
  return <>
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
  </>;
}

function RecurringExpenses({ finance }: { finance: CourierFinanceState }) {
  const {
    client, userId, act, activeCategories, expenses, recurring, busy, recurringCategoryId,
    setRecurringCategoryId, recurringCadence, setRecurringCadence
  } = finance;
  return <>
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
  </>;
}

function ExpenseHistory({ finance }: { finance: CourierFinanceState }) {
  const {
    client, userId, ruc, initialRecord, act, categories, expenses, busy, setExpenseScreen
  } = finance;
  return <>
    <h2>Historial de gastos</h2>
    {expenses.length === 0 ? <div className="empty-state"><p>Aún no hay gastos.</p>
      <button type="button" onClick={() => setExpenseScreen('register')}>Registrar el primero</button></div> : <ul className="courier-list">{expenses.filter(item => !initialRecord || item.id === initialRecord).map((item) => <li key={item.id}>
      <strong>{item.description} · {asMoney(item.amount)}</strong>
      <p>{dateTime.format(new Date(item.occurred_at))} · {categories.find((cat) => cat.id === item.category_id)?.name}
        {item.shift_id ? ' · Jornada' : ''} {item.ruc ? ` · RUC ${item.ruc}` : ''}
        {item.entered_by && item.entered_by !== userId ? ' · Registrado por tu pareja' : ''}</p>
      <ExpenseEditor expanded={!!initialRecord} item={item} categories={categories} ruc={ruc} busy={busy} onSave={(data, categoryId, paymentMethod) => void act(async () => {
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
  </>;
}
