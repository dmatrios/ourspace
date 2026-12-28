'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AgendaTask, TaskFields } from './agenda-task';
import { defaultAvatar, type AvatarAppearance, type MemberAvatar } from './avatar';
import type { SharedGoal } from './goal-data';
import type { connect } from '../lib/supabase';
import { readPages } from '../lib/supabase-pages';
import { defaultRoomStyle, type RoomStyle } from '../lib/room-style';
import type { CoupleOnboardingData } from './couple-onboarding';
import { taskStatuses, type TaskPriority, type TaskStatus } from './workspace-task-model';

export type Client = NonNullable<ReturnType<typeof connect>>;
export type Space = { id: string; owner_id: string; state: 'waiting' | 'paired' | 'separated' | 'retained' };
export type Task = {
  id: string; space_id: string | null; title: string; completed: boolean;
  status: TaskStatus; priority: TaskPriority; due_on: string | null; due_time: string | null; end_time: string | null;
  requirements: string | null; created_at: string; completed_at: string | null; color_id?: string | null;
};
export type WorkspaceSession = { client: Client; userId: string; email: string; onSignOut: () => Promise<void> };

export function useWorkspaceData({ client, userId }: Pick<WorkspaceSession, 'client' | 'userId'>) {
  const [memberAvatar, setMemberAvatar] = useState<MemberAvatar>(defaultAvatar);
  const [avatarReadError, setAvatarReadError] = useState(false);
  const [onboarding, setOnboarding] = useState<CoupleOnboardingData | null>(null);
  const [roomStyle, setRoomStyle] = useState<RoomStyle | null>(null);
  const [space, setSpace] = useState<Space | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [goals, setGoals] = useState<SharedGoal[]>([]);
  const [goalReadError, setGoalReadError] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [exported, setExported] = useState(false);
  const [invite, setInvite] = useState('');
  const [message, setMessage] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [readError, setReadError] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [onboardingError, setOnboardingError] = useState(false);
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  const refreshAvatar = useCallback(async () => {
    const { data, error } = await client.rpc('get_member_avatar');
    if (error) throw error;
    setMemberAvatar(data as MemberAvatar);
    setAvatarReadError(false);
  }, [client]);

  const saveAvatar = useCallback(async (appearance: AvatarAppearance) => {
    const { data, error } = await client.rpc('save_member_avatar', {
      chosen_silhouette: appearance.silhouette,
      chosen_hair_style: appearance.hair_style,
      chosen_hair_color: appearance.hair_color,
      chosen_outfit: appearance.outfit,
    });
    if (error) throw error;
    if (data !== 'saved') throw new Error(data === 'locked' ? 'Avatar option locked' : 'Invalid avatar option');
    await refreshAvatar();
  }, [client, refreshAvatar]);

  const refresh = useCallback(async () => {
    const current = ++generation.current;
    const [home, list, request] = await Promise.all([
      client.from('spaces').select('id,owner_id,state').maybeSingle(),
      readPages<Task>((from, to) => client.from('tasks').select('id,space_id,title,completed,status,priority,due_on,due_time,end_time,requirements,color_id,created_at,completed_at', { count: 'exact' }).order('id').range(from, to)).then(data => ({ data, error: null })),
      client.rpc('pending_partner'),
    ]);
    if (current !== generation.current) return;
    const introductionPromise = home.data
      ? client.rpc('get_couple_onboarding', { space_key: home.data.id })
      : null;
    const stylePromise = home.data && home.data.state !== 'waiting'
      ? client.from('room_styles').select('palette,revision').eq('space_id', home.data.id).maybeSingle()
      : null;
    const goalsPromise = readPages<SharedGoal>((from, to) => client.from('goal_list')
      .select('*', { count: 'exact' }).order('id').range(from, to))
      .then(data => ({ data, error: false }), () => ({ data: [], error: true }));
    const [style, introduction, goalsResult] = await Promise.all([
      stylePromise ?? Promise.resolve(null),
      introductionPromise ?? Promise.resolve(null),
      goalsPromise ?? Promise.resolve(null),
    ]);
    if (current !== generation.current) return;
    if (home.error || list.error || request.error) {
      setReadError(true);
      return;
    }
    setReadError(false);
    setOnboardingError(Boolean(introduction?.error));
    setSpace(home.data);
    setOnboarding(introduction && !introduction.error ? introduction.data : null);
    setRoomStyle(style && !style.error ? style.data ?? defaultRoomStyle : null);
    setGoals(goalsResult?.data.filter(goal => !goal.space_id || goal.space_id === home.data?.id) ?? []);
    setGoalReadError(Boolean(goalsResult?.error));
    setTasks(list.data.filter((item) => item.space_id === null || item.space_id === home.data?.id));
    setPending(request.data);
    if (home.data?.state !== 'separated') setExported(false);
    if (home.data?.state !== 'waiting') setInvite('');
    setLoaded(true);
  }, [client]);

  useEffect(() => {
    const update = () => { void refresh().catch(() => setReadError(true)); };
    const invalidate = () => { generation.current++; };
    update();
    const avatarTimer = window.setTimeout(() => { void refreshAvatar().catch(() => setAvatarReadError(true)); }, 0);
    window.addEventListener('focus', update);
    const timer = window.setInterval(() => { if (!document.hidden) update(); }, 30000);
    return () => {
      invalidate();
      window.clearTimeout(avatarTimer);
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, [refresh, refreshAvatar]);

  async function act(operation: () => Promise<void>) {
    setBusy(true);
    setMessage('');
    try {
      await operation();
      await Promise.all([refresh(), refreshAvatar().catch(() => setAvatarReadError(true))]);
    } catch {
      setMessage('No se pudo completar la operación. Actualiza el espacio e inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  const hasHome = space?.state === 'paired' || space?.state === 'retained' || space?.state === 'separated';
  const canEditHome = hasHome && space.state !== 'separated';
  const sharedGoals = canEditHome ? goals.filter(goal => goal.space_id === space.id) : [];
  const canEditCoupleProfile = Boolean(space && space.state !== 'separated');
  const homeTasks = tasks.filter((task) => task.space_id === space?.id);
  const completed = homeTasks.filter((task) => task.completed).length;
  async function saveAgendaTask(fields: TaskFields, task?: AgendaTask, reload = true) {
    if (fields.space_id && (!canEditHome || fields.space_id !== space?.id)) throw new Error('Permiso');
    if (task && fields.space_id !== task.space_id) throw new Error('Ámbito');
    const { space_id, title, ...details } = fields;
    const result = task
      ? await client.from('tasks').update({ ...details, ...(title !== task.title ? { title } : {}) })
        .eq('id', task.id).select('id').maybeSingle()
      : await client.from('tasks').insert({ owner_id: userId, space_id, title, ...details }).select('id').single();
    if (result.error || !result.data) throw result.error ?? new Error('Tarea');
    setMessage(task ? 'Tarea actualizada.' : 'Tarea guardada.');
    if (reload) await Promise.all([refresh(), refreshAvatar().catch(() => setAvatarReadError(true))]);
  }

  function changeTaskStatus(task: Task, status: TaskStatus) {
    if (task.status === status) return;
    void act(async () => {
      const { data, error } = await client.from('tasks').update({ status }).eq('id', task.id).select('id').maybeSingle();
      if (error || !data) throw error ?? new Error('Task unavailable');
      setMessage(`Tarea marcada como ${taskStatuses.find((item) => item.value === status)?.label.toLowerCase()}.`);
    });
  }

  return {
    client, userId, space, tasks, goals, sharedGoals, homeTasks, completed, hasHome, canEditHome, canEditCoupleProfile,
    memberAvatar, avatarReadError, onboarding, onboardingError, roomStyle, goalReadError, pending, invite, setInvite, exported, setExported,
    loaded, readError, setReadError, retrying, setRetrying, busy, message, setMessage, refresh, refreshAvatar, saveAvatar,
    act, saveAgendaTask, changeTaskStatus,
  };
}

export type WorkspaceData = ReturnType<typeof useWorkspaceData>;
