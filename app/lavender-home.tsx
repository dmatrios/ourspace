'use client';

import { useEffect, useState } from 'react';
import type { connect } from '../lib/supabase';
import { readHomeFinance, readHomeWork, type HomeScope, type HomeFinance, type HomeWork } from './home-data';
import { HomeView, type HomeAction, type HomeTask, type HomeTarget } from './home-view';
import { ShoppingHomeSummary } from './shopping';
import { StartShiftSheet, startCourierShift } from './start-shift-sheet';
import { goalPercent, type SharedGoal } from './shared-goals';

type Client = NonNullable<ReturnType<typeof connect>>;
type Result<T> = T | 'error' | null;
export default function LavenderHome({ client, userId, spaceId, name, today, tasks, goals, busy, scope, onScope,
  onOpen, onAction, onTask, financeRevision }: {
  client: Client; userId: string; spaceId: string | null; name: string; today: string;
  financeRevision: number;
  tasks: HomeTask[]; goals: SharedGoal[]; busy: boolean;
  scope: HomeScope; onScope: (scope: HomeScope) => void;
  onOpen: (target: HomeTarget, shared?: boolean, month?: string) => void;
  onAction: (action: Exclude<HomeAction, 'shift'>) => void;
  onTask: (task: HomeTask) => void;
}) {
  const [month, setMonth] = useState(today.slice(0, 7));
  const [financialResult, setFinance] = useState<{ key: string; data: Result<HomeFinance> } | null>(null);
  const [work, setWork] = useState<Result<HomeWork>>(null);
  const [open, setOpen] = useState(false);
  const [revision, setRevision] = useState(0);
  const period = month === today.slice(0, 7) ? today : month + '-01';
  const key = [userId, spaceId, period, scope].join(':');
  const finance = financialResult?.key === key ? financialResult.data : null;
  const retry = () => setRevision(current => current + 1);
  useEffect(() => {
    let active = true;
    let generation = 0;
    if (scope === 'shared' && !spaceId) return;
    const update = () => {
      const request = ++generation;
      void readHomeFinance(client, userId, spaceId, period, scope).then(
        result => { if (active && generation === request) setFinance({ key, data: result }); },
        () => { if (active && generation === request) setFinance({ key, data: 'error' }); });
    };
    const timer = window.setTimeout(update, 0);
    window.addEventListener('focus', update);
    return () => { active = false; window.clearTimeout(timer); window.removeEventListener('focus', update); };
  }, [client, userId, spaceId, period, scope, revision, key, financeRevision]);
  useEffect(() => {
    let active = true;
    let generation = 0;
    if (scope === 'shared') return;
    const update = () => {
      const request = ++generation;
      void readHomeWork(client, userId, today).then(
        result => { if (active && generation === request) setWork(result); },
        () => { if (active && generation === request) setWork('error'); });
    };
    const timer = window.setTimeout(update, 0);
    window.addEventListener('focus', update);
    return () => { active = false; window.clearTimeout(timer); window.removeEventListener('focus', update); };
  }, [client, userId, today, scope, revision, financeRevision]);

  const goal = goals.filter(g => g.space_id === spaceId && goalPercent(g) < 100)
    .sort((a, b) => (a.due_on ?? '9999').localeCompare(b.due_on ?? '9999') || a.id.localeCompare(b.id))[0];
  function handleAction(action: HomeAction) {
    if (action !== 'shift') return onAction(action);
    if (!work || work === 'error' || !work.enabled || !work.vehicle || !work.platforms.length || work.state) {
      onOpen('courier');
    } else setOpen(true);
  }

  return <>
    <HomeView name={name} today={today} month={month} scope={scope} canShare={Boolean(spaceId)}
      onMonth={setMonth} onScope={onScope}
      finance={finance} work={work} goal={goal} tasks={tasks} busy={busy}
      onOpen={onOpen} onAction={handleAction} onTask={onTask} onRetry={retry}
      shoppingCard={scope !== 'shared' && <ShoppingHomeSummary client={client} userId={userId} onOpen={() => onOpen('shopping')} />} />
    {open && work && work !== 'error' && <StartShiftSheet platforms={work.platforms}
      odometer={work.vehicle?.odometer_km ?? null} plan={work.plan} onClose={() => setOpen(false)}
      onStart={async values => {
        await startCourierShift(client, values);
        setOpen(false);
        onOpen('courier');
      }} />}
  </>;
}
