'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { connect } from '../lib/supabase';
import { GlassProgress } from './design/components';
import { amount, goalPercent, picture, stepCount, type SharedGoal } from './goal-data';
import styles from './goals.module.css';

export function GoalPicture({ goal }: { goal: SharedGoal }) {
  const [photo, setPhoto] = useState<{ key: string; url: string } | null>(null);
  const key = goal.id + ':' + goal.revision;
  const image = picture(goal);
  useEffect(() => {
    if (image || !goal.has_photo) return;
    const client = connect();
    if (!client) return;
    let active = true;
    void client.from('shared_goals').select('photo').eq('id', goal.id).eq('revision', goal.revision)
      .maybeSingle().then(({ data }) => {
        if (active && data?.photo) setPhoto({ key, url: data.photo });
      });
    return () => { active = false; };
  }, [key, image, goal.id, goal.revision, goal.has_photo]);
  const src = image ?? (photo?.key === key ? photo.url : undefined);
  return src ? <Image src={src} alt="" width={418} height={418} unoptimized /> : <span className={styles.loadingArt} />;
}

export function GoalProgress({ goal }: { goal: SharedGoal }) {
  const percent = goalPercent(goal);
  return <span className={styles.progress}>
    <GlassProgress value={percent} label={'Avance de ' + goal.title} />
    <strong>{percent}%</strong>
  </span>;
}

export function GoalCard({ goal, onOpen }: { goal: SharedGoal; onOpen?: () => void }) {
  const inside = <>
    <GoalPicture goal={goal} />
    <strong>{goal.title || 'Mi próxima meta'}</strong>
    <span>{amount(goal.current_value, goal.unit)} de {amount(goal.target_value, goal.unit)} {goal.unit !== 'soles' && goal.unit}</span>
    {goal.kind === 'mixed' && <small>{stepCount(goal)} de {goal.steps?.length} pasos</small>}
    <GoalProgress goal={goal} />
  </>;
  return onOpen ? <button type="button" className={styles.card} onClick={onOpen}>{inside}</button>
    : <div className={styles.card}>{inside}</div>;
}
