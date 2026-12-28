'use client';

import { useEffect, useState } from 'react';
import type { connect } from '../lib/supabase';
import { allRows } from '../lib/supabase-pages';
import { cents } from '../lib/finance-plan';
import { BottomSheet } from './design/bottom-sheet';
import { GlassButton, GlassCard, GlassSelector } from './design/components';
import { moneyFromCents } from './lavender-money';
import { AppInput, AppSelect } from './ui-fields';
import { LoadError, LoadingState } from './load-state';
import styles from './shopping-receipts.module.css';

type Client = NonNullable<ReturnType<typeof connect>>;
type Line = { title: string; unit: string; amount: string; quantity: string };
type Receipt = { id: string; store: string; purchased_on: string; lines: Line[]; expense_id: string | null };
export const units = ['unidad', 'kg', 'g', 'l', 'ml'].map(value => ({ value, label: value }));
const total = (lines: Line[]) => lines.reduce((sum, line) => sum + cents(line.amount), 0);
const normalize = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');
const price = (line: Line) => cents(line.amount) / Number(line.quantity);

export function PurchaseForm({ client, spaceId, item, today, categories, onSaved, onClose }: {
  client: Client; spaceId: string | null; item?: { id: string; title: string; estimated_amount: string };
  today: string; categories: { value: string; label: string }[]; onSaved: () => void; onClose: () => void;
}) {
  const [id] = useState(() => crypto.randomUUID());
  const [category, setCategory] = useState('food');
  const [lines, setLines] = useState<Line[]>([{ title: item?.title ?? '', unit: 'unidad', amount: item?.estimated_amount ?? '', quantity: '1' }]);
  const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState('');
  function change(index: number, values: Partial<Line>) {
    setLines(current => current.map((line, i) => i === index ? { ...line, ...values } : line));
  }
  return <BottomSheet title="Registrar compra" busy={busy} closing={closing} onClose={onClose}>
    <form className={styles.stack} onSubmit={async event => {
      event.preventDefault();
      if (busy || closing) return;
      const data = new FormData(event.currentTarget);
      const store = String(data.get('store')).trim();
      if (!store || lines.some(line => !line.title.trim())) return setError('Completa el lugar y los nombres de los productos.');
      setBusy(true);
      setError('');
      try {
        const { error } = await client.rpc('record_purchase', {
          p_id: id, p_space: spaceId, p_store: store, p_day: data.get('date'), p_lines: lines,
          p_category: category, p_item: item?.id ?? null,
        });
        if (error) throw error;
        setClosing(true);
        onSaved();
      } catch { setError('No se pudo registrar la compra. Revisa los datos y vuelve a intentar.'); }
      finally { setBusy(false); }
    }}>
      <AppInput label="Lugar de compra" placeholder="Mercado, tienda o supermercado" name="store" maxLength={120} required />
      <AppInput label="Fecha" name="date" type="date" defaultValue={today} max={today} required />
      {lines.map((line, index) => <GlassCard key={index}>
        <AppInput label="Producto" maxLength={160} required value={line.title} readOnly={!!item}
          onChange={e => change(index, { title: e.target.value })} />
        <div className={styles.fields}>
          <AppInput label="Cantidad" type="number" min=".001" step=".001" max="1000000" required value={line.quantity}
            onChange={e => change(index, { quantity: e.target.value })} />
          <AppSelect label="Unidad" name={'unit-' + index} value={line.unit} options={units} onValueChange={unit => change(index, { unit })} />
        </div>
        <AppInput label="Subtotal pagado (S/)" type="number" min=".01" step=".01" required value={line.amount}
          onChange={e => change(index, { amount: e.target.value })} />
        {Number(line.quantity) > 0 && <small>{moneyFromCents(price(line))} por {line.unit}</small>}
        {lines.length > 1 && <GlassButton variant="secondary" onClick={() => setLines(lines.filter((_, i) => i !== index))}>Quitar producto</GlassButton>}
      </GlassCard>)}
      {!item && <GlassButton variant="secondary" disabled={lines.length >= 100}
        onClick={() => setLines([...lines, { title: '', unit: 'unidad', amount: '', quantity: '1' }])}>+ Añadir producto</GlassButton>}
      <AppSelect label="Categoría del gasto" name="category" value={category} options={categories} onValueChange={setCategory} />
      <strong>Total · {moneyFromCents(total(lines))}</strong>
      {error && <p role="alert">{error}</p>}
      <GlassButton type="submit" disabled={busy || closing}>Guardar compra y gasto</GlassButton>
    </form>
  </BottomSheet>;
}

export function PurchaseHistory({ client, spaceId }: { client: Client; spaceId: string | null }) {
  const [history, setHistory] = useState<Receipt[]>();
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [view, setView] = useState<'history' | 'prices'>('history');
  const [product, setProduct] = useState('');
  useEffect(() => {
    let active = true;
    void allRows<Receipt & { space_id: string | null }>(client, 'shopping_receipts', 'id,space_id,store,purchased_on,lines,expense_id')
      .then(rows => { if (active) setHistory(rows.filter(row => row.space_id === spaceId).sort((a,b) => b.purchased_on.localeCompare(a.purchased_on))); },
        () => { if (active) setError(true); });
    return () => { active = false; };
  }, [client, revision, spaceId]);
  if (error) return <LoadError onRetry={() => { setError(false); setRevision(n => n + 1); }} />;
  if (!history) return <LoadingState label="Cargando historial…" />;
  if (!history.length) return <p>Registra una compra para comparar precios por tienda.</p>;
  const rows = history.flatMap(receipt => receipt.lines.map(line => ({ ...line, store: receipt.store, date: receipt.purchased_on })));
  const products = [...new Set(rows.map(line => normalize(line.title) + ' · ' + line.unit))];
  const selected = product || products[0];
  const latest = new Map<string, typeof rows[number]>();
  for (const entry of rows) {
    if (normalize(entry.title) + ' · ' + entry.unit !== selected) continue;
    const key = normalize(entry.store);
    if (!latest.has(key)) latest.set(key, entry);
  }
  return <div className={styles.stack}>
    <GlassSelector label="Consulta de compras" value={view} onChange={setView}
      options={[{ value: 'history', label: 'Historial' }, { value: 'prices', label: 'Comparar precios' }]} />
    {view === 'history' ? history.map(row => <GlassCard key={row.id}>
      <details><summary>{row.store} · {moneyFromCents(total(row.lines))}</summary>
        <small>{row.purchased_on}{!row.expense_id && ' · Gasto eliminado'}</small>
        {row.lines.map((line, i) => <p key={i}>{line.title} · {line.quantity} {line.unit} · {moneyFromCents(cents(line.amount))}</p>)}
      </details>
    </GlassCard>) : <>
      <AppSelect label="Producto y unidad" name="product" value={selected} onValueChange={setProduct}
        options={products.map(value => ({ value, label: value }))} />
      <small>Último precio registrado por tienda, del menor al mayor.</small>
      {[...latest.values()].sort((a,b) => price(a) - price(b)).map(line => <GlassCard key={line.store}>
        <strong>{line.store} · {moneyFromCents(price(line))} por {line.unit}</strong><small>{line.date}</small>
      </GlassCard>)}
    </>}
  </div>;
}
