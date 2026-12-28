'use client';

import { useRef, useState, type FormEvent } from 'react';
import { cents } from '../lib/finance-plan';
import { GlassButton, GlassSelector } from './design/components';
import { moneyFromCents as money } from './lavender-money';
import { AppDateTimeInput, AppInput, AppLabel, AppSelect } from './ui-fields';
import { limaDateTime, methods, shiftAt, type Shift } from './courier-finance-model';
import styles from './courier-actions.module.css';

type Option = { value: string; label: string };
export function CourierReceipt({ platforms, shifts, shiftOptions, initialShiftId, draft, margin, onSave, onDraft, busy }: {
  platforms: { id: string; name: string }[]; shifts: Shift[]; shiftOptions: Option[];
  initialShiftId?: string; draft?: Record<string, string> | null; margin?: number | null; busy?: boolean;
  onSave: (form: HTMLFormElement, timestamp: string) => void; onDraft?: (form: HTMLFormElement) => void;
}) {
  const initial = shifts.find(item => item.id === initialShiftId);
  const [platform, setPlatform] = useState(initial?.platform_id ?? platforms.find(item => item.id === draft?.platform)?.id ?? platforms[0]?.id);
  const [shiftId, setShift] = useState(initial?.id ?? draft?.shift ?? '');
  const [method, setMethod] = useState(methods.find(item => item.value === draft?.method)?.value ?? 'cash');
  const [date, setDate] = useState(initial ? '' : draft?.occurred_at ?? '');
  const [amount, setAmount] = useState(draft?.amount ?? '');
  const [received, setReceived] = useState(draft?.cash_received ?? '');
  const [message, setMessage] = useState('');
  const form = useRef<HTMLFormElement>(null);
  const cash = method === 'cash';
  const [openedAt] = useState(() => Date.now());
  const parsed = date ? Date.parse(date + ':00-05:00') : openedAt;
  const timestamp = Number.isFinite(parsed) ? new Date(parsed).toISOString() : '';
  const compatible = shifts.filter(item => item.platform_id === platform && shiftAt(item, timestamp));
  const options = shiftOptions.filter(item => !item.value || compatible.some(shift => shift.id === item.value));
  const showMargin = cash && margin != null && shiftId === initial?.id;
  const change = cents(received) - cents(amount);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!timestamp) {
      setMessage('Revisa la fecha y hora del cobro.');
      return;
    }
    if (shiftId && !compatible.some(item => item.id === shiftId)) {
      setMessage('Revisa la fecha y la jornada del cobro.');
      return;
    }
    if (cash && received && change < 0) {
      setMessage('El efectivo recibido debe cubrir el importe.');
      return;
    }
    onSave(event.currentTarget, date ? timestamp : new Date().toISOString());
  }
  return <form className={styles.receipt} ref={form} onSubmit={submit}>
    <AppInput name="amount" className={styles.amount} label="Importe" type="number" min="0.01" step="0.01"
      inputMode="decimal" value={amount} onChange={event => setAmount(event.target.value)} leftSection="S/" placeholder="0.00" required />
    <GlassSelector label="Método de cobro" value={cash ? 'cash' : 'online'}
      options={[{ value: 'cash', label: 'Efectivo' }, { value: 'online', label: 'Online' }]}
      onChange={value => setMethod(value === 'cash' ? 'cash' : 'yape')} />
    {showMargin && <p className={styles.margin} data-alert={margin <= 0 || cents(amount) > margin}>
      {margin < 0 ? 'Exceso actual ' + money(-margin) : 'Disponible para efectivo ' + money(margin)}
      {cents(amount) > Math.max(margin, 0) && ' · El cobro supera el límite'}
    </p>}
    {!cash && <AppSelect label="Método online" name="method" value={method} options={methods.filter(item => item.value !== 'cash')} onValueChange={setMethod} />}
    {cash && <input type="hidden" name="method" value="cash" />}
    <AppInput name="description" label="Descripción (opcional)" maxLength={200} defaultValue={draft?.description ?? ''} placeholder="Ej. Pedido #1234" />
    <details>
      <summary>Plataforma, jornada y hora{cash && ' · Vuelto'}</summary>
      <div className={styles.stack}>
        <AppSelect label="Plataforma" name="platform" value={platform} options={platforms.map(item => ({ value: item.id, label: item.name }))}
          onValueChange={value => { setPlatform(value); setShift(''); }} />
        <AppSelect label="Jornada" name="shift" value={shiftId} options={options} onValueChange={setShift} />
        <AppLabel>Fecha y hora<AppDateTimeInput value={date || limaDateTime(new Date(openedAt))}
          onValueChange={value => { setDate(value); setShift(''); }} /></AppLabel>
        <input type="hidden" name="occurred_at" value={date || limaDateTime(new Date(openedAt))} />
        {cash && <AppInput label="Efectivo recibido" name="cash_received" type="number" step="0.01" min="0" value={received}
          onChange={event => setReceived(event.target.value)} />}
        {cash && received && change >= 0 && <strong>Vuelto {money(change)}</strong>}
      </div>
    </details>
    {message && <p role="alert">{message}</p>}
    <GlassButton type="submit" disabled={busy || !platform}>Guardar cobro</GlassButton>
    {onDraft && <GlassButton variant="secondary" onClick={() => { if (form.current) onDraft(form.current); }}>Guardar borrador</GlassButton>}
  </form>;
}
