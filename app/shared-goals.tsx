'use client';

import { useEffect, useState } from 'react';
import { fundBalance, type Fund, type FundEntry } from '../lib/finance-debt';
import { cents } from '../lib/finance-plan';
import { allRows } from '../lib/supabase-pages';
import { confirmAction } from './confirm-action';
import { BottomSheet } from './design/bottom-sheet';
import { EmptyState, GlassButton, GlassCard, GlassSelector, GlassSkeleton } from './design/components';
import { GoalCard } from './goal-card';
import { goalPercent, goalType, kinds, type GoalClient, type GoalEvent, type GoalFund, type SharedGoal } from './goal-data';
import { GoalDetail } from './goal-detail';
import { GoalForm } from './goal-form';
import { moneyFromCents } from './lavender-money';
import { LavenderIcon } from './lavender-ui';
import { AppInput, AppSelect } from './ui-fields';
import styles from './goals.module.css';

type Props = {
  client?: GoalClient; userId: string; spaceId: string | null; canEdit: boolean; goals: SharedGoal[];
  onSaved: () => Promise<void>; readError: boolean; startNew?: boolean; initialId?: string;
  onBack: () => void; names?: string[]; sample?: GoalEvent[];
};
type Panel = 'new' | 'edit' | 'advance' | 'filter';

export default function SharedGoals({ client, userId, spaceId, canEdit, goals, onSaved, readError, startNew,
  initialId, onBack, names = [], sample }: Props) {
  const [selected, setSelected] = useState(initialId);
  const goal = goals.find(item => item.id === selected);
  const [scope, setScope] = useState<'personal' | 'shared'>(canEdit && (!goal || goal.space_id) ? 'shared' : 'personal');
  const [panel, setPanel] = useState<Panel | null>(startNew ? 'new' : null);
  const [closing, setClosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [state, setState] = useState('all');
  const [type, setType] = useState('all');
  const [funds, setFunds] = useState<GoalFund[] | null>(null);
  const [fundError, setFundError] = useState(false);
  const [draftId, setDraftId] = useState('');
  const [advance, setAdvance] = useState('');
  const visible = goals.filter(item => item.space_id === (scope === 'shared' ? spaceId : null));
  const active = visible.filter(item => goalPercent(item) < 100);
  const saved = visible.reduce((sum, item) => sum + (item.unit === 'soles' ? cents(item.current_value) : 0), 0);
  const filtered = visible.filter(item => (state === 'all' || (state === 'done') === (goalPercent(item) === 100))
    && (type === 'all' || goalType(item) === type))
    .sort((a, b) => Number(goalPercent(a) === 100) - Number(goalPercent(b) === 100)
      || (a.due_on ?? '9999').localeCompare(b.due_on ?? '9999') || a.created_at.localeCompare(b.created_at));

  useEffect(() => {
    if (panel !== 'new' && panel !== 'edit') return;
    if (!client) return;
    let activeRequest = true;
    void Promise.all([
      allRows<Fund>(client, 'finance_funds', 'id,name,space_id,active'),
      allRows<FundEntry>(client, 'finance_fund_entries', 'id,fund_id,amount'),
    ]).then(([items, entries]) => {
      if (activeRequest) setFunds(items.map(item => ({ ...item, balance: fundBalance(entries, item.id) / 100 })));
    }, () => { if (activeRequest) setFundError(true); });
    return () => { activeRequest = false; };
  }, [client, panel]);

  function open(next: Panel) {
    setError('');
    setFunds(null);
    setFundError(false);
    setAdvance('');
    setDraftId(next === 'new' ? crypto.randomUUID() : '');
    setPanel(next);
  }
  function select(id?: string) {
    setSelected(id);
    setError('');
    window.scrollTo(0, 0);
  }
  async function save(item: SharedGoal, delta?: number) {
    if (busy) return;
    if (!client) return setError('Entra a OurSpace para guardar la meta y sus avances.');
    setBusy(true);
    setError('');
    const id = item.id || crypto.randomUUID();
    try {
      const { error: failure } = await client.rpc('save_goal', {
        payload: { ...item, id, kind: goalType(item), steps: item.steps ?? [], fund_id: item.fund_id ?? null },
        expected_revision: item.created_at ? item.revision : null, advance: delta ?? null,
      });
      if (failure) throw failure;
      setClosing(Boolean(panel));
      setScope(item.space_id ? 'shared' : 'personal');
      await onSaved();
      select(id);
    } catch (err) {
      const message = (err as { message?: string }).message;
      setError(message?.includes('duplicate key') ? 'La meta o el fondo ya están registrados. Actualiza la lista.'
        : message || 'No se pudo guardar. Revisa tu conexión.');
    } finally { setBusy(false); }
  }
  async function remove(item: SharedGoal) {
    if (busy || !client) return setError('Entra a OurSpace para eliminar una meta.');
    if (!await confirmAction('¿Eliminar la meta «' + item.title + '» y su historial? El fondo vinculado se conserva.')) return;
    setBusy(true);
    try {
      const { data, error: failure } = await client.from('shared_goals').delete().eq('id', item.id)
        .eq('revision', item.revision).select('id').maybeSingle();
      if (failure || !data) throw new Error('La meta cambió. Actualiza antes de eliminarla.');
      await onSaved();
      select();
    } catch { setError('No se pudo eliminar. Actualiza la lista.'); }
    finally { setBusy(false); }
  }
  const initial: SharedGoal = panel === 'edit' && goal ? goal : {
    id: draftId, space_id: scope === 'shared' ? spaceId : null, title: '', unit: 'soles', description: '',
    target_value: 0, current_value: 0, due_on: null, revision: 0, created_at: '', kind: 'savings', steps: [],
  };
  const message = error && <p role="alert" className={styles.error}>{error}</p>;
  const back = () => goal ? select() : onBack();
  return <section className={styles.goals}>
    <header>
      <GlassButton variant="icon" onClick={back} aria-label="Volver"><LavenderIcon name="back" /></GlassButton>
      <h1>{goal ? 'Detalle de meta' : 'Metas'}</h1>
      <GlassButton variant="icon" onClick={() => open(goal ? 'edit' : 'filter')} aria-label={goal ? 'Editar meta' : 'Filtros'}>
        <LavenderIcon name={goal ? 'more' : 'filter'} />
      </GlassButton>
    </header>
    {!panel && message}
    {readError ? <GlassButton variant="secondary" onClick={() => void onSaved()}>Reintentar carga de metas</GlassButton>
      : goal ? <GoalDetail key={goal.id} goal={goal} busy={busy} client={client}
        sample={sample?.filter(event => event.goal_id === goal.id)}
        author={id => id === userId ? names[0] || 'Tú' : id ? names[1] || 'Tu pareja' : 'Integrante anterior'}
        onEdit={() => open('edit')} onDelete={() => void remove(goal)}
        onAdvance={value => value ? void save(goal, value) : open('advance')}
        onToggle={index => void save({ ...goal, steps: goal.steps?.map((step, i) => index === i ? { ...step, done: !step.done } : step) })} />
      : <>
        <GlassSelector label="Ámbito" value={scope} onChange={setScope} options={[
          { value: 'personal', label: 'Mis metas' }, { value: 'shared', label: 'En pareja', disabled: !canEdit },
        ]} />
        <GlassCard className={styles.summary}>
          <span><LavenderIcon name="wallet" /><strong>{moneyFromCents(saved)}</strong><small>ahorrados</small></span>
          <span><LavenderIcon name="goal" /><strong>{active.length}</strong><small>metas activas</small></span>
        </GlassCard>
        {(state !== 'all' || type !== 'all') && <GlassButton variant="secondary" onClick={() => { setState('all'); setType('all'); }}>Quitar filtros</GlassButton>}
        {filtered.map(item => <GoalCard key={item.id} goal={item} onOpen={() => select(item.id)} />)}
        {!filtered.length && <EmptyState>{visible.length ? 'Ninguna meta coincide con estos filtros.' : 'Crea tu primera meta.'}</EmptyState>}
        <GlassButton onClick={() => open('new')}><LavenderIcon name="plus" />Nueva meta</GlassButton>
      </>}
    {panel && <BottomSheet title={{ new: 'Nueva meta', edit: 'Editar meta', advance: 'Registrar avance', filter: 'Filtros' }[panel]}
      closing={closing} busy={busy} onClose={() => { setClosing(false); setPanel(null); setError(''); }}>
      {message}
      {panel === 'filter' ? <div className={styles.stack}>
        <AppSelect name="state" label="Estado" value={state} onValueChange={setState} options={[
          { value: 'all', label: 'Todas' }, { value: 'active', label: 'Activas' }, { value: 'done', label: 'Completadas' },
        ]} />
        <AppSelect name="kind" label="Tipo" value={type} onValueChange={setType} options={[{ value: 'all', label: 'Todos' }, ...kinds]} />
        <GlassButton onClick={() => setClosing(true)}>Ver metas</GlassButton>
      </div> : panel === 'advance' && goal ? <form className={styles.stack} onSubmit={event => {
        event.preventDefault();
        void save(goal, Number(advance));
      }}>
        <AppInput label={goal.unit === 'soles' ? 'Importe (S/)' : 'Avance en ' + goal.unit} required type="number" min="0.01"
          step="0.01" max={Math.max(0, (cents(goal.target_value) - cents(goal.current_value)) / 100)} value={advance}
          onChange={event => setAdvance(event.target.value)} />
        <GlassButton type="submit" disabled={busy}>Guardar avance</GlassButton>
      </form> : client && !funds && !fundError ? <GlassSkeleton label="Cargando fondos" rows={[[100, 100], [42, 100], [48, 50, 50]]} />
        : <>
          {fundError && <p role="status">No se pudieron consultar los fondos.</p>}
          <GoalForm initial={initial} funds={funds ?? []} goals={goals} spaceId={canEdit ? spaceId : null} busy={busy}
            onSave={item => void save(item)} />
        </>}
    </BottomSheet>}
  </section>;
}
