'use client';

import { useEffect, useState } from 'react';
import { readPages } from '../lib/supabase-pages';
import { GlassButton, GlassCard, GlassSkeleton } from './design/components';
import { GoalPicture, GoalProgress } from './goal-card';
import { amount, goalPercent, stepCount, type GoalClient, type GoalEvent, type SharedGoal } from './goal-data';
import { LavenderIcon } from './lavender-ui';
import styles from './goals.module.css';

const day = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Lima' });

export function GoalDetail({ goal, client, author, sample, busy, onEdit, onAdvance, onToggle, onDelete }: {
  goal: SharedGoal; client?: GoalClient; author: (id: string | null) => string; sample?: GoalEvent[]; busy: boolean;
  onEdit: () => void; onAdvance: (amount?: number) => void; onToggle: (index: number) => void; onDelete: () => void;
}) {
  const [events, setEvents] = useState<GoalEvent[] | null>(sample ?? null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [ledger, setLedger] = useState(false);
  useEffect(() => {
    if (!client) return;
    let active = true;
    void readPages<GoalEvent>((from, to) => client.from('goal_history').select('*', { count: 'exact' })
      .eq('goal_id', goal.id).order('created_at', { ascending: false }).order('id').range(from, to))
      .then(rows => { if (active) setEvents(rows); }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [client, goal.id, goal.revision, attempt]);

  const remaining = Math.max(0, Number(goal.target_value) - Number(goal.current_value));
  const units = goal.unit === 'soles' ? '' : ' ' + goal.unit;
  const history = !events ? failed ? <GlassButton variant="secondary" onClick={() => {
    setFailed(false);
    setAttempt(value => value + 1);
  }}>Reintentar historial</GlassButton> : <GlassSkeleton label="Cargando aportes" rows={[[48, 100], [48, 100]]} />
    : <GlassCard className={styles.history}>
      {!events.length && <p>Sin aportes registrados.</p>}
      {events.map(row => <div key={row.id}>
        <span><strong>{author(row.author_id)}</strong><small>{day.format(new Date(row.created_at))}</small></span>
        <strong>{row.amount > 0 ? '+' : ''}{amount(row.amount, row.unit)}{row.unit !== 'soles' && ' ' + row.unit}</strong>
      </div>)}
    </GlassCard>;
  if (ledger) return <section className={styles.stack}>
    <GlassButton variant="secondary" onClick={() => setLedger(false)}>Volver al detalle</GlassButton>
    <h2>{goal.fund_id ? 'Movimientos del fondo' : 'Movimientos de la meta'}</h2>
    {history}
  </section>;

  return <section className={styles.stack}>
    <div className={styles.hero}>
      <GoalPicture goal={goal} />
      <h2>{goal.title}</h2>
      <strong>{amount(goal.current_value, goal.unit)}{units}</strong>
      <span>de {amount(goal.target_value, goal.unit)}{units}</span>
    </div>
    <GoalProgress goal={goal} />
    <div className={styles.pair}>
      <GlassCard><small>Faltan</small><strong>{amount(remaining, goal.unit)}{units}</strong></GlassCard>
      <GlassCard><small>Fecha objetivo</small><strong>{goal.due_on ? day.format(new Date(goal.due_on + 'T12:00:00Z')) : 'Sin fecha'}</strong></GlassCard>
    </div>
    {goal.description && <p>{goal.description}</p>}
    {goal.kind !== 'steps' && <GlassButton disabled={busy || !remaining} onClick={() => onAdvance()}>
      <LavenderIcon name="plus" />Registrar avance
    </GlassButton>}
    {goal.kind !== 'steps' && goal.unit !== 'soles' && remaining >= 1 &&
      <GlassButton variant="secondary" disabled={busy} onClick={() => onAdvance(1)}>+1 {goal.unit}</GlassButton>}
    {goal.kind !== 'steps' && <>
      <GlassButton variant="secondary" onClick={() => setLedger(true)}><LavenderIcon name="list" />Ver movimientos</GlassButton>
      <h2>Aportes</h2>
      {history}
    </>}
    {goal.steps?.length ? <>
      <h2>Pasos · {stepCount(goal)} de {goal.steps.length}</h2>
      <GlassCard className={styles.history}>
        {goal.steps.map((item, index) => <label key={index}>
          <input type="checkbox" disabled={busy} checked={item.done} onChange={() => onToggle(index)} />
          <span>{item.title}</span>
        </label>)}
      </GlassCard>
    </> : null}
    {goalPercent(goal) === 100 && <strong role="status">Meta completada</strong>}
    <GlassButton variant="secondary" onClick={onEdit} disabled={busy}>Editar meta</GlassButton>
    <button type="button" className={styles.remove} disabled={busy} onClick={onDelete}>Eliminar meta</button>
  </section>;
}
