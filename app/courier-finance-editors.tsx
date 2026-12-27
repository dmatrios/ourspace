'use client';

import { useState } from 'react';
import { confirmAction } from './confirm-action';
import { AppCheckbox, AppDateInput, AppDateTimeInput, AppInput, AppLabel, AppSelect } from './ui-fields';
import { dateTime, methods, limaDateTime, shiftAt, type Shift, type Category, type Receipt, type Expense, type Fuel } from './courier-finance-model';

export function ExpenseEditor({ expanded, item, categories, ruc, busy, onSave }: {
  expanded?: boolean; item: Expense; categories: Category[]; ruc: string | null; busy: boolean;
  onSave: (values: FormData, categoryId: string, paymentMethod: string) => void;
}) {
  const [categoryId, setCategoryId] = useState(item.category_id);
  const [paymentMethod, setPaymentMethod] = useState(item.payment_method ?? 'cash');
  return <details open={expanded}><summary>Editar gasto</summary>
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

export function ReceiptEditor({ expanded, item, shifts, busy, onSave }: {
  expanded?: boolean; item: Receipt; shifts: Shift[]; busy: boolean;
  onSave: (values: FormData, method: string, shiftId: string) => void;
}) {
  const [method, setMethod] = useState(item.payment_method);
  const [shiftId, setShiftId] = useState(item.shift_id ?? '');
  return <details open={expanded}><summary>Editar cobro</summary>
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

export function FuelEditor({ expanded, item, busy, onSave }: { expanded?: boolean; item: Fuel; busy: boolean; onSave: (values: FormData, method: string) => void }) {
  const [method, setMethod] = useState(item.payment_method ?? 'cash');
  return <details open={expanded}><summary>Editar recarga</summary>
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

export function CategoryRemoval({ item, categories, busy, onRemove }: {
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
