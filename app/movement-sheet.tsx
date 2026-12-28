'use client';

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { cents } from '../lib/finance-plan';
import { BottomSheet } from './design/bottom-sheet';
import { GlassButton, GlassSelector, GlassSkeleton } from './design/components';
import { confirmAction } from './confirm-action';
import { LoadError } from './load-state';
import { moneyFromCents } from './lavender-money';
import { MovementCategories } from './movement-categories';
import { categories, ensureUnlinked, readCategories, scopes, type Client, type CustomCategory, type Kind, type Movement, type Scope } from './movement-data';
import { AppInput, AppSelect } from './ui-fields';
import { useMovementDraft } from './use-movement-draft';
import styles from './movement-sheet.module.css';

const CourierWork = dynamic(() => import('./courier-work'), { ssr: false, loading: () => <FormSkeleton /> });
type Owner = 'personal' | 'shared';
type FormScope = Exclude<Scope, 'all'>;
type Metadata = { members: string[]; categories: CustomCategory[]; shift: string; work: boolean };
export type SheetRequest = { kind: Kind; scope: FormScope } | { row: Movement };
type Props = {
  request: SheetRequest; today: string; client?: Client; userId: string; spaceId: string | null;
  onClose: () => void; onSaved: (message: string) => void; onReports: () => void;
};

function FormSkeleton() {
  return <GlassSkeleton label="Preparando registro" rows={[[45, 100], [54, 60], [50, 100], [45, 100], [50, 55, 45], [54, 100]]} />;
}

async function readMetadata(client: Client, userId: string, spaceId: string | null): Promise<Metadata> {
  const [members, custom, account, shift] = await Promise.all([
    spaceId ? client.rpc('household_member_ids') : { data: [userId], error: null },
    readCategories(client, userId, spaceId),
    client.from('courier_accounts').select('enabled').eq('user_id', userId).maybeSingle(),
    client.from('courier_shifts').select('id').eq('user_id', userId).in('status', ['active', 'paused'])
      .order('started_at', { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (members.error || account.error || shift.error) throw new Error('Error al leer los ámbitos');
  return { members: members.data ?? [userId], categories: custom, shift: shift.data?.id ?? '', work: !!account.data?.enabled };
}

function EntryForm({ client, userId, spaceId, today, row, kind, scope, meta, scopePicker, onCategory, onBusy, onSaved }: {
  client?: Client; userId: string; spaceId: string | null; today: string; row?: Movement;
  kind: Kind; scope: Owner; meta: Metadata; scopePicker: ReactNode; onCategory: (item: CustomCategory, select: boolean) => void;
  onBusy: (busy: boolean) => void; onSaved: (message: string) => void;
}) {
  const expense = row && row.scope !== 'work' ? row.expense : undefined;
  const key = 'ourspace:movement:' + userId + ':' + (scope === 'shared' ? spaceId : 'personal') + ':' + kind;
  const draft = useMovementDraft(key);
  const [manager, setManager] = useState(false);
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState(expense?.category ?? '');
  const [payer, setPayer] = useState(expense?.paid_by ?? '');
  const running = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const custom = meta.categories.filter(item => item.entry_kind === kind && item.space_id === (scope === 'shared' ? spaceId : null)
    && (item.active || expense?.category === 'custom:' + item.id));
  const options = [...categories[kind], ...custom.map(item => ({ value: 'custom:' + item.id, label: item.name }))];
  if (expense && !options.some(item => item.value === expense.category)) options.push({ value: expense.category, label: row?.label ?? 'Archivada' });
  const selected = category || draft.values.category;
  const current = options.find(item => item.value === selected)?.value ?? options[0].value;
  const memberIds = [...new Set([userId, ...meta.members])];
  if (expense && !memberIds.includes(expense.paid_by)) memberIds.push(expense.paid_by);
  const paidBy = memberIds.find(id => id === (payer || draft.values.paid_by)) ?? userId;
  const saveDraft = (changes: Record<string, string> = {}) => {
    if (!form.current || expense || !client) return;
    const fields = Object.fromEntries(Array.from(new FormData(form.current), ([key, value]) => [key, String(value)]));
    draft.save({ ...fields, scope, category: current, paid_by: paidBy, ...changes });
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (running.current) return;
    if (!client) { setMessage('Entra a tu cuenta para guardar movimientos.'); return; }
    const data = new FormData(event.currentTarget);
    const amount = String(data.get('amount') ?? '');
    const description = String(data.get('description') ?? '').trim();
    const date = String(data.get('occurred_on') ?? '');
    if (!/^\d+(\.\d{1,2})?$/.test(amount) || cents(amount) < 1) {
      setMessage('Escribe un importe positivo con hasta dos decimales.');
      return;
    }
    if (!description || !date || (scope === 'shared' && !spaceId)) {
      setMessage('Revisa la descripción, la fecha y el ámbito.');
      return;
    }
    running.current = true;
    onBusy(true);
    setMessage('');
    try {
      const values = { amount, description, occurred_on: date, category: current, paid_by: scope === 'shared' ? paidBy : userId };
      if (expense) {
        await ensureUnlinked(client, expense.id);
        const result = await client.from('expenses').update(values).eq('id', expense.id).select('id').maybeSingle();
        if (result.error || !result.data) throw new Error('No se pudo actualizar el movimiento.');
      } else {
        const result = await client.from('expenses').insert({ ...values, owner_id: userId,
          space_id: scope === 'shared' ? spaceId : null, entry_kind: kind });
        if (result.error) throw new Error('No se pudo registrar el movimiento. Revisa los datos y tu conexión.');
        draft.clear();
      }
      onSaved(expense ? 'Movimiento actualizado.' : kind === 'expense' ? 'Gasto registrado.' : 'Ingreso registrado.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Revisa tu conexión y vuelve a intentarlo.');
    } finally {
      running.current = false;
      onBusy(false);
    }
  }

  if (!expense && !draft.ready) return <FormSkeleton />;
  return <>
    <form ref={form} className={styles.form} hidden={manager} onSubmit={submit} onChange={() => saveDraft()}>
      <AppInput className={styles.amount} name="amount" aria-label="Importe en soles" type="number" inputMode="decimal"
        min="0.01" step="0.01" placeholder="0.00" leftSection="S/" defaultValue={expense?.amount ?? draft.values.amount ?? ''} required />
      <AppInput name="description" label="Descripción" maxLength={200} defaultValue={expense?.description ?? draft.values.description ?? ''}
        required placeholder={kind === 'income' ? '¿De dónde vino?' : '¿En qué gastaste?'} />
      {scopePicker}
      {scope === 'shared' && <AppSelect label={kind === 'income' ? '¿Quién recibió?' : '¿Quién pagó?'} name="paid_by"
        value={paidBy} options={memberIds.map(id => ({ value: id, label: id === userId ? 'Yo' : meta.members.includes(id) ? 'Mi pareja' : 'Mi expareja' }))}
        onValueChange={value => { setPayer(value); saveDraft({ paid_by: value }); }} />}
      <div className={styles.fields}>
        <AppSelect label="Categoría" name="category" value={current} options={options}
          onValueChange={value => { setCategory(value); saveDraft({ category: value }); }} />
        <AppInput label="Fecha" name="occurred_on" type="date" defaultValue={expense?.occurred_on ?? draft.values.occurred_on ?? today} required />
      </div>
      {client && !expense && <button className={styles.link} type="button" onClick={() => setManager(true)}>Administrar categorías</button>}
      {message && <p role="alert">{message}</p>}
      <GlassButton type="submit">{expense ? 'Guardar cambios' : kind === 'income' ? 'Guardar ingreso' : 'Guardar gasto'}</GlassButton>
    </form>
    {manager && client && <MovementCategories client={client} userId={userId} spaceId={spaceId} initialKind={kind} initialScope={scope}
      items={meta.categories} onBack={() => setManager(false)} onBusy={onBusy} onChange={(item, select) => {
        onCategory(item, select);
        if (select && item.entry_kind === kind && item.space_id === (scope === 'shared' ? spaceId : null)) {
          setCategory('custom:' + item.id);
          saveDraft({ category: 'custom:' + item.id });
          setManager(false);
        }
      }} />}
  </>;
}

export default function MovementSheet({ request, today, client, userId, spaceId, onClose, onSaved, onReports }: Props) {
  const row = 'row' in request ? request.row : undefined;
  const [kind, setKind] = useState<Kind>('kind' in request ? request.kind : request.row.kind === 'income' ? 'income' : 'expense');
  const [scope, setScope] = useState<FormScope>('scope' in request ? request.scope : request.row.scope);
  const [meta, setMeta] = useState<Metadata | 'error' | null>(client ? null : { members: [userId], categories: [], work: true, shift: '' });
  const [retry, setRetry] = useState(0);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState('');
  const [error, setError] = useState('');
  const [reports, setReports] = useState(false);
  const workSource = row?.scope === 'work' ? row.source : kind === 'income' ? 'earnings' : 'expenses';
  useEffect(() => {
    if (!client) return;
    let active = true;
    void readMetadata(client, userId, spaceId).then(data => { if (active) setMeta(data); },
      () => { if (active) setMeta('error'); });
    return () => { active = false; };
  }, [client, userId, spaceId, retry]);

  async function remove() {
    if (!client || !row || row.scope === 'work' || busy) return;
    if (!await confirmAction('¿Eliminar este movimiento?')) return;
    setBusy(true);
    try {
      await ensureUnlinked(client, row.expense.id);
      const { data, error } = await client.from('expenses').delete().eq('id', row.expense.id).select('id').maybeSingle();
      if (error || !data) throw new Error('No pudimos eliminar el movimiento.');
      setSaved('Movimiento eliminado.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Revisa tu conexión.');
    } finally {
      setBusy(false);
    }
  }

  const workEnabled = meta !== null && meta !== 'error' && meta.work;
  const scopePicker = !row && <div className={styles.scope}>
    <strong>Ámbito</strong>
    <GlassSelector<FormScope> label="Ámbito" value={scope} onChange={setScope}
      options={scopes.filter((item): item is typeof scopes[0 | 1 | 2] =>
        item.value !== 'all' && (item.value !== 'shared' || !!spaceId) && (item.value !== 'work' || workEnabled))} />
  </div>;

  return <BottomSheet title={editing ? 'Editar movimiento' : row ? 'Movimiento' : 'Nuevo movimiento'} busy={busy}
    closing={!!saved || reports} onClose={() => {
      onClose();
      if (saved) onSaved(saved);
      if (reports) onReports();
    }}>
    {meta === 'error' ? <LoadError onRetry={() => { setMeta(null); setRetry(retry + 1); }} /> : !meta ? <FormSkeleton /> :
      <div className={styles.stack} inert={busy || !!saved}>
        {row && !editing ? <>
          <strong className={styles.value}>{row.kind === 'expense' ? '−' : row.kind === 'income' ? '+' : ''}{moneyFromCents(row.amount)}</strong>
          <h3>{row.description}</h3>
          <p>{row.day.split('-').reverse().join('/')} · {scopes.find(item => item.value === row.scope)?.label} · {row.label}</p>
          {row.scope === 'shared' && <p>{kind === 'income' ? 'Recibió' : 'Pagó'} · {row.expense.paid_by === userId ? 'Yo' : meta.members.includes(row.expense.paid_by) ? 'Mi pareja' : 'Mi expareja'}</p>}
          {row.kind === 'cash' && <p>Este cobro se registra en caja y queda fuera del saldo.</p>}
          {error && <p role="alert">{error}</p>}
          {workSource === 'confirmation' ? <GlassButton onClick={() => setReports(true)}>Revisar en reportes</GlassButton> :
            <div className={styles.actions}>
              <GlassButton onClick={() => setEditing(true)}>Editar</GlassButton>
              {row.scope !== 'work' && client && <GlassButton variant="danger" onClick={remove}>Eliminar</GlassButton>}
            </div>}
        </> : <>
          {!row && <GlassSelector label="Tipo de movimiento" value={kind} onChange={setKind}
            options={[{ value: 'expense', label: 'Gasto' }, { value: 'income', label: 'Ingreso' }]} />}
          {scope === 'work' && !row && scopePicker}
          {scope === 'shared' && !spaceId ? <p>Vincula tu espacio para registrar movimientos en pareja.</p>
            : scope === 'work' ? client && workSource !== 'confirmation' ? <CourierWork key={workSource} client={client} userId={userId}
            paired={!!spaceId} onRoleChange={async () => {}} initialSection="finanzas" initialFinanceEntry={workSource}
            initialShiftId={row ? '' : meta.shift} forceDailyEarning={!meta.shift && !row}
            embedded onMovementSaved={() => setSaved('Movimiento de reparto guardado.')} initialRecord={row?.id.split(':')[1]} onMovementBusy={setBusy} />
            : <p>Entra a tu cuenta para registrar movimientos de reparto.</p>
            : <EntryForm key={scope + kind} client={client} userId={userId} spaceId={spaceId} today={today} row={row}
              kind={kind} scope={scope} meta={meta} scopePicker={scopePicker} onBusy={setBusy} onSaved={setSaved} onCategory={item => {
                setMeta({ ...meta, categories: [...meta.categories.filter(existing => existing.id !== item.id), item] });
              }} />}
        </>}
      </div>}
  </BottomSheet>;
}
