'use client';
import { LoadingState, LoadError } from './load-state';
import { confirmAction } from './confirm-action';

import { AppDateInput, AppInput, AppLabel, AppTextarea, AppTimeInput, AppSelect, type AppSelectOption } from './ui-fields';

import AppToast from './app-toast';
import StatusBadge, { type StatusTone } from './status-badge';

import type { Session } from '@supabase/supabase-js';
import { Menu, Modal } from '@mantine/core';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import CoupleOnboarding, { type CoupleOnboardingData } from './couple-onboarding';
import CoupleChat from './couple-chat';
import type { DashboardQuickAction } from './home-dashboard';
import LavenderHome from './lavender-home';
import TaskDayAgenda from './task-day-agenda';
import { CoupleHub, MoreHub, WorkMovementsHub } from './lavender-hubs';
import Appearance from './appearance';
import { LavenderBrand, LavenderIcon, LavenderTabBar, type MainTab } from './lavender-ui';
import GoogleCalendar from './google-calendar';
import { GoogleCalendarAuthProvider } from './google-calendar-auth';
import { defaultAvatar, type AvatarAppearance, type MemberAvatar } from './avatar';
import InvitationActions from './invitation-actions';
import MissYou from './miss-you';
import SharedGoals, { overallGoalPercent, type SharedGoal } from './shared-goals';
import { connect } from '../lib/supabase';
import { readPages } from '../lib/supabase-pages';
import { defaultRoomStyle, roomPalettes, type RoomPalette, type RoomStyle } from '../lib/room-style';

const Room = dynamic(() => import('./room'), { ssr: false, loading: () => <LoadingState label="Cargando habitación…" /> });
const Expenses = dynamic(() => import('./expenses'), { ssr: false, loading: () => <LoadingState /> });
const CycleCalendar = dynamic(() => import('./cycle-calendar'), { ssr: false, loading: () => <LoadingState /> });
const CoupleLists = dynamic(() => import('./couple-lists'), { ssr: false, loading: () => <LoadingState /> });
const Reminders = dynamic(() => import('./reminders'), { ssr: false, loading: () => <LoadingState /> });
const CourierWork = dynamic(() => import('./courier-work'), { ssr: false, loading: () => <LoadingState /> });
const Shopping = dynamic(() => import('./shopping'), { ssr: false, loading: () => <LoadingState label="Cargando compras…" /> });
const Planner = dynamic(() => import('./planner'), { ssr: false, loading: () => <LoadingState label="Cargando planificador…" /> });
const FinancePlanning = dynamic(() => import('./finance-planning'), { ssr: false, loading: () => <LoadingState label="Cargando tus finanzas…" /> });
const IncomeTarget = dynamic(() => import('./income-target'), { ssr: false, loading: () => <LoadingState label="Preparando tu plan…" /> });
const DebtsAndFunds = dynamic(() => import('./debts-and-funds'), { ssr: false, loading: () => <LoadingState label="Cargando deudas y fondos…" /> });
const AccountSettings = dynamic(() => import('./account-settings'), { ssr: false, loading: () => <LoadingState /> });

type Client = NonNullable<ReturnType<typeof connect>>;
type Space = { id: string; owner_id: string; state: 'waiting' | 'paired' | 'separated' | 'retained' };
type TaskPriority = 'high' | 'medium' | 'low';
type TaskStatus = 'pending' | 'in_progress' | 'done';
type TaskView = 'backlog' | 'today' | 'tomorrow' | 'date' | 'history' | 'calendar';
type WorkspaceTab = MainTab | 'movementHistory' | 'home' | 'story' | 'avatar' | 'decor' | 'tasks' | 'taskNew' | 'calendar'
  | 'goals' | 'chat' | 'expenses' | 'courier' | 'courierAgenda' | 'cycle' | 'lists' | 'wishes' | 'shopping' | 'planner' | 'financePlanning' | 'incomeTarget' | 'debtsFunds' | 'reminders' | 'account' | 'appearance';
const navigationGroups: { label: string; items: { tab: WorkspaceTab; label: string }[] }[] = [
  { label: 'Tu día', items: [
    { tab: 'overview', label: 'Inicio' }, { tab: 'movements', label: 'Movimientos' }, { tab: 'movementHistory', label: 'Historial de movimientos' }, { tab: 'couple', label: 'Pareja' }, { tab: 'more', label: 'Más' }, { tab: 'tasks', label: 'Tareas' },
    { tab: 'taskNew', label: 'Agendar' }, { tab: 'planner', label: 'Mi planificador' }, { tab: 'calendar', label: 'Google Calendar' },
    { tab: 'reminders', label: 'Recordatorios' },
    { tab: 'cycle', label: 'Calendario del ciclo' },
  ] },
  { label: 'Su espacio', items: [
    { tab: 'home', label: 'Casa' }, { tab: 'story', label: 'Su historia' },
    { tab: 'avatar', label: 'Mi avatar' }, { tab: 'decor', label: 'Decoración' },
    { tab: 'goals', label: 'Metas' }, { tab: 'chat', label: 'Chat' },
    { tab: 'lists', label: 'Antojos' }, { tab: 'wishes', label: 'Wishlist' }, { tab: 'shopping', label: 'Compras' },
  ] },
  { label: 'Dinero y cuenta', items: [
    { tab: 'expenses', label: 'Gastos' }, { tab: 'financePlanning', label: 'Mis finanzas' }, { tab: 'incomeTarget', label: 'Cuánto necesito generar' }, { tab: 'debtsFunds', label: 'Deudas y fondos' },
    { tab: 'courier', label: 'Reparto' }, { tab: 'courierAgenda', label: 'Calendario de reparto' },
    { tab: 'account', label: 'Mi cuenta' }, { tab: 'appearance', label: 'Apariencia' },
  ] },
];
const navigation = navigationGroups.flatMap((group) => group.items);
type Task = {
  id: string; space_id: string | null; title: string; completed: boolean;
  status: TaskStatus; priority: TaskPriority; due_on: string | null; due_time: string | null; end_time: string | null;
  requirements: string | null; created_at: string; completed_at: string | null;
};

const taskPriorityOptions: AppSelectOption[] = [
  { value: 'high', label: 'Alta' },
  { value: 'medium', label: 'Normal' },
  { value: 'low', label: 'Baja' },
];
const taskStatuses: { value: TaskStatus; label: string }[] = [
  { value: 'pending', label: 'Pendiente' },
  { value: 'in_progress', label: 'En curso' },
  { value: 'done', label: 'Hecha' },
];
const taskStatusTone: Record<TaskStatus, StatusTone> = { pending: 'pending', in_progress: 'progress', done: 'done' };
const taskPriorityTone: Record<TaskPriority, StatusTone> = { high: 'urgent', medium: 'pending', low: 'neutral' };

const taskVisibilityOptions: AppSelectOption[] = [
  { value: 'personal', label: 'Solo yo' },
  { value: 'home', label: 'Compartida' },
];

function limaDate(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Lima', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function followingDate(day: string): string {
  const next = new Date(`${day}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

function photoAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No se pudo incluir una foto en la copia.'));
    reader.readAsDataURL(blob);
  });
}

export default function SpaceApp() {
  const [client] = useState(connect);
  const [session, setSession] = useState<Session | null>();
  const [register, setRegister] = useState(false);
  const [forgotPassword, setForgotPassword] = useState(false);
  const [recoveringPassword, setRecoveringPassword] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirmation, setShowPasswordConfirmation] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((event, current) => {
      setSession(current);
      if (event === 'PASSWORD_RECOVERY') setRecoveringPassword(true);
      if (event === 'SIGNED_OUT') setRecoveringPassword(false);
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') setMessage('');
    });
    return () => data.subscription.unsubscribe();
  }, [client]);

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client) return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email')).trim();
    const password = String(form.get('password'));
    if (register && password !== String(form.get('password_confirmation'))) {
      setMessage('Las contraseñas no coinciden.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const result = register
        ? await client.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } })
        : await client.auth.signInWithPassword({ email, password });
      if (result.error) {
        const authError = result.error.message.toLowerCase();
        const emailDeliveryBlocked = register && /email[_ ]address[_ ]not[_ ]authorized/.test(authError);
        const emailRateLimited = register && /over_email_send_rate_limit|email rate limit exceeded/.test(authError);
        setMessage(emailDeliveryBlocked
          ? 'No pudimos enviar el correo de confirmación. Inténtalo más tarde.'
          : emailRateLimited
            ? 'Se alcanzó el límite temporal de correos de confirmación. Inténtalo más tarde.'
            : register ? 'No se pudo crear la cuenta. Revisa el correo y que la contraseña cumpla los requisitos.' : 'No se pudo iniciar sesión. Revisa tu correo y contraseña.');
      }
      else if (register && !result.data.session) setMessage('Revisa tu correo y abre el enlace en este navegador.');
    } catch {
      setMessage('No se pudo completar la conexión. Inténtalo de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  async function requestPasswordReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!client) return;
    const email = String(new FormData(event.currentTarget).get('email') ?? '').trim();
    setBusy(true); setMessage('');
    const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
    setMessage(error ? 'No se pudo solicitar el enlace. Inténtalo de nuevo.' :
      'Si existe una cuenta con ese correo, recibirás un enlace para cambiar la contraseña.');
    setBusy(false);
  }

  async function updateRecoveredPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!client) return;
    const data = new FormData(event.currentTarget);
    const password = String(data.get('password') ?? '');
    if (password !== data.get('confirmation')) { setMessage('Las contraseñas no coinciden.'); return; }
    setBusy(true); setMessage('');
    const { error } = await client.auth.updateUser({ password });
    if (error) setMessage('No se pudo cambiar la contraseña. Revisa los requisitos e inténtalo de nuevo.');
    else {
      await client.auth.signOut();
      setRecoveringPassword(false);
      setMessage('Contraseña actualizada. Inicia sesión con la nueva contraseña.');
    }
    setBusy(false);
  }

  return (
    <div className="shell">
      <a href="#contenido" className="skip-link">Ir al contenido</a>
      <header className="topbar">
        <div className="brand"><LavenderBrand /></div>
        {session && client && <button className="secondary" onClick={async () => {
          const { error } = await client.auth.signOut();
          if (error) setMessage('No se pudo cerrar la sesión. Inténtalo de nuevo.');
        }}>Cerrar sesión</button>}
      </header>
      <main id="contenido" tabIndex={-1}>
        {message && <AppToast message={message} setMessage={setMessage} />}
        {!client ? (
          <section className="panel welcome">
            <h1>Prepara tu espacio</h1>
            <p>Configura la conexión con Supabase para acceder a la casa y a tus tareas.</p>
          </section>
        ) : session === undefined ? <p role="status">Comprobando sesión…</p> : recoveringPassword && session ? (
          <section className="panel welcome">
            <h1>Nueva contraseña</h1>
            <p>El enlace de recuperación ya confirmó tu identidad. Elige una contraseña nueva.</p>
            <form className="stack" onSubmit={updateRecoveredPassword}>
              <AppLabel>Contraseña nueva<AppInput type="password" name="password" minLength={8} autoComplete="new-password" required /></AppLabel>
              <AppLabel>Confirmar contraseña<AppInput type="password" name="confirmation" minLength={8} autoComplete="new-password" required /></AppLabel>
              <button disabled={busy}>Guardar contraseña</button>
            </form>
          </section>
        ) : session ? (
          <GoogleCalendarAuthProvider key={session.user.id}>
            <Workspace key={session.user.id} client={client} userId={session.user.id} email={session.user.email ?? ''} />
          </GoogleCalendarAuthProvider>
        ) : forgotPassword ? (
          <section className="panel welcome">
            <h1>Recupera tu cuenta</h1>
            <p>Te enviaremos un enlace para elegir una nueva contraseña.</p>
            <form className="stack" onSubmit={requestPasswordReset}>
              <AppLabel>Correo electrónico<AppInput type="email" name="email" autoComplete="email" required /></AppLabel>
              <button disabled={busy}>Enviar enlace</button>
            </form>
            <button type="button" className="text-button" onClick={() => { setForgotPassword(false); setMessage(''); }}>Volver a iniciar sesión</button>
          </section>
        ) : (
          <section className="entry">
            <div className="cabin">
              <Image src="/cabin-pixel.png" alt="" width={240} height={164} unoptimized preload />
            </div>
            <div className="panel welcome">
              <h1>{register ? 'Crea tu cuenta' : 'Entra a su casa'}</h1>
              <p>Una casa virtual para organizar su día a día juntos.</p>
              <form onSubmit={authenticate} className="stack">
                <AppLabel>Correo electrónico<AppInput name="email" type="email" autoComplete="email" spellCheck={false} required /></AppLabel>
                <AppLabel>Contraseña
                  <span className="password-field">
                    <AppInput name="password" type={showPassword ? 'text' : 'password'} minLength={register ? 8 : undefined}
                      autoComplete={register ? 'new-password' : 'current-password'} required />
                    <button type="button" className="secondary password-toggle" aria-pressed={showPassword}
                      onClick={() => setShowPassword(!showPassword)}>{showPassword ? 'Ocultar' : 'Mostrar'}</button>
                  </span>
                </AppLabel>
                {register && <>
                  <AppLabel>Confirmar contraseña
                    <span className="password-field">
                      <AppInput name="password_confirmation" type={showPasswordConfirmation ? 'text' : 'password'} minLength={8}
                        autoComplete="new-password" required />
                      <button type="button" className="secondary password-toggle" aria-pressed={showPasswordConfirmation}
                        onClick={() => setShowPasswordConfirmation(!showPasswordConfirmation)}>
                        {showPasswordConfirmation ? 'Ocultar' : 'Mostrar'}
                      </button>
                    </span>
                  </AppLabel>
                  <p className="auth-hint">Te enviaremos un enlace para confirmar tu correo antes de iniciar sesión.</p>
                </>}
                <button disabled={busy}>{busy ? 'Conectando…' : register ? 'Crear cuenta' : 'Iniciar sesión'}</button>
              </form>
              <button className="text-button" onClick={() => {
                setRegister(!register);
                setShowPassword(false);
                setShowPasswordConfirmation(false);
                setMessage('');
              }}>
                {register ? 'Ya tengo una cuenta' : 'Crear una cuenta'}
              </button>
              {!register && <button type="button" className="text-button" onClick={() => { setForgotPassword(true); setMessage(''); }}>
                Olvidé mi contraseña
              </button>}
              <Link className="text-link" href="/preview">Ver una vista previa</Link>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

function Workspace({ client, userId, email }: { client: Client; userId: string; email: string }) {
  const [memberAvatar, setMemberAvatar] = useState<MemberAvatar>(defaultAvatar);
  const [avatarReadError, setAvatarReadError] = useState(false);
  const [onboarding, setOnboarding] = useState<CoupleOnboardingData | null>(null);
  const [roomStyle, setRoomStyle] = useState<RoomStyle | null>(null);
  const [space, setSpace] = useState<Space | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [goals, setGoals] = useState<SharedGoal[]>([]);
  const [goalReadError, setGoalReadError] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [invite, setInvite] = useState('');
  const [tab, setTab] = useState<WorkspaceTab>('overview');
  const [mainTab, setMainTab] = useState<MainTab>('overview');
  const [movementScope, setMovementScope] = useState<'personal' | 'shared' | 'work'>('personal');
  const [taskScopeFilter, setTaskScopeFilter] = useState<'all' | 'shared'>('all');
  const [quickAction, setQuickAction] = useState<DashboardQuickAction | null>(null);
  const [quickMovementChoice, setQuickMovementChoice] = useState<{ action: 'expense' | 'income'; loading: boolean;
    suggestedShiftId: string; workEnabled: boolean; shiftCheckError: boolean } | null>(null);
  const [workQuickContext, setWorkQuickContext] = useState<{ action: 'expense' | 'income'; shiftId: string; forceDailyEarning: boolean } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [readError, setReadError] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [onboardingError, setOnboardingError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [exported, setExported] = useState(false);
  const [taskScope, setTaskScope] = useState('personal');
  const [taskView, setTaskView] = useState<TaskView>('today');
  const [selectedDate, setSelectedDate] = useState(() => limaDate(new Date()));
  const [newTaskDue, setNewTaskDue] = useState(() => limaDate(new Date()));
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('medium');
  const [newTaskStatus, setNewTaskStatus] = useState<TaskStatus>('pending');
  const [newTaskTime, setNewTaskTime] = useState('');
  const [newTaskEndTime, setNewTaskEndTime] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [editingTaskPriority, setEditingTaskPriority] = useState<TaskPriority>('medium');
  const generation = useRef(0);

  useEffect(() => {
    const restoreScreen = () => {
      const requested = new URLSearchParams(window.location.search).get('view');
      const restored = navigation.find((item) => item.tab === requested)?.tab ?? 'overview';
      const scope = new URLSearchParams(window.location.search).get('scope');
      const origin = new URLSearchParams(window.location.search).get('from');
      setTab(restored);
      setMainTab(origin === 'couple' ? 'couple' : restored === 'movementHistory' ? 'movements' : restored === 'overview' || restored === 'movements' || restored === 'couple' || restored === 'more' ? restored
        : ['home', 'story', 'avatar', 'decor', 'goals', 'chat', 'lists', 'wishes'].includes(restored) ? 'couple'
          : restored === 'expenses' || restored === 'courier' ? 'movements' : 'more');
      setMovementScope(scope === 'shared' || scope === 'work' ? scope : 'personal');
      setTaskScopeFilter(scope === 'shared' ? 'shared' : 'all');
      setQuickAction(null);
      setMenuOpen(false);
    };
    restoreScreen();
    window.addEventListener('popstate', restoreScreen);
    return () => window.removeEventListener('popstate', restoreScreen);
  }, []);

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
      readPages<Task>((from, to) => client.from('tasks').select('id,space_id,title,completed,status,priority,due_on,due_time,end_time,requirements,created_at,completed_at', { count: 'exact' }).order('id').range(from, to)).then(data => ({ data, error: null })),
      client.rpc('pending_partner'),
    ]);
    if (current !== generation.current) return;
    const introductionPromise = home.data
      ? client.rpc('get_couple_onboarding', { space_key: home.data.id })
      : null;
    const stylePromise = home.data && home.data.state !== 'waiting'
      ? client.from('room_styles').select('palette,revision').eq('space_id', home.data.id).maybeSingle()
      : null;
    const goalsPromise = home.data && (home.data.state === 'paired' || home.data.state === 'retained')
      ? client.from('shared_goals').select('id,space_id,title,description,target_value,current_value,unit,due_on,revision,created_at')
        .eq('space_id', home.data.id)
      : null;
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
    if (!goalsResult?.error) setGoals(goalsResult ? goalsResult.data as SharedGoal[] : []);
    setGoalReadError(Boolean(goalsResult?.error));
    setTasks(list.data.filter((item) => item.space_id === null || item.space_id === home.data?.id));
    setPending(request.data);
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

  function join(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const code = String(new FormData(form).get('code')).trim();
    void act(async () => {
      const { data, error } = await client.rpc('request_invitation', { invite_code: code });
      if (error) throw error;
      setMessage(data ? 'Solicitud enviada. La otra persona debe aprobarla.' : 'Este código no está disponible. Revisa el código o inténtalo más tarde.');
      if (data) form.reset();
    });
  }

  function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const title = String(data.get('title')).trim();
    if (!title || title.length > 160) { setMessage('Escribe un título de entre 1 y 160 caracteres.'); return; }
    if (newTaskDue && !/^\d{4}-\d{2}-\d{2}$/.test(newTaskDue)) { setMessage('Revisa la fecha de la tarea.'); return; }
    if (newTaskDue && newTaskTime && !/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(newTaskTime)) { setMessage('Completa una hora válida o déjala vacía.'); return; }
    if (newTaskEndTime && (!newTaskDue || !newTaskTime || newTaskEndTime <= newTaskTime)) { setMessage('La hora de fin debe ser posterior a la de inicio.'); return; }
    if (taskScope === 'home' && !canEditHome) { setMessage('Elige Personal o vuelve a vincular tu espacio para agendar en pareja.'); return; }
    const dueOn = newTaskDue;
    const requirements = String(data.get('requirements') ?? '').trim();
    void act(async () => {
      const { error } = await client.from('tasks').insert({
        title, owner_id: userId, space_id: taskScope === 'home' && canEditHome ? space?.id : null,
        priority: newTaskPriority, status: newTaskStatus, due_on: dueOn || null,
        due_time: dueOn ? newTaskTime || null : null, end_time: dueOn ? newTaskEndTime || null : null, requirements: requirements || null,
      });
      if (error) { if (error.code === '42501') { setMessage('No se pudo guardar la tarea porque este acceso todavía no está habilitado. Tu formulario se conserva para volver a intentarlo.'); return; } throw error; }
      setNewTaskTime(''); setNewTaskEndTime(''); setNewTaskPriority('medium'); setNewTaskStatus('pending');
      setTaskView(!dueOn ? 'backlog' : newTaskTime ? 'calendar' : dueOn === today ? 'today' : dueOn === tomorrow ? 'tomorrow' : 'date');
      if (dueOn) setSelectedDate(dueOn);
      navigate('tasks');
      setMessage('Tarea guardada.');
    });
  }

  function updateTaskDetails(event: FormEvent<HTMLFormElement>, taskId: string) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const requirements = String(data.get('requirements') ?? '').trim();
    const startTime = String(data.get('due_time') ?? '');
    const endTime = String(data.get('end_time') ?? '');
    if (endTime && (!String(data.get('due_on') ?? '') || !startTime || endTime <= startTime)) { setMessage('La hora de fin debe ser posterior a la de inicio.'); return; }
    void act(async () => {
      const { data: updated, error } = await client.from('tasks').update({
        priority: data.get('priority'), due_on: String(data.get('due_on') ?? '') || null,
        due_time: String(data.get('due_on') ?? '') ? startTime || null : null,
        end_time: String(data.get('due_on') ?? '') ? endTime || null : null,
        requirements: requirements || null,
      }).eq('id', taskId).select('id').maybeSingle();
      if (error || !updated) throw error ?? new Error('Task unavailable');
      setSelectedTaskId(null);
    });
  }

  const hasHome = space?.state === 'paired' || space?.state === 'retained' || space?.state === 'separated';
  const canEditHome = hasHome && space.state !== 'separated';
  const canEditCoupleProfile = Boolean(space && space.state !== 'separated');
  const homeTasks = tasks.filter((task) => task.space_id === space?.id);
  const completed = homeTasks.filter((task) => task.completed).length;
  const priorityOrder: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };
  const statusOrder: Record<TaskStatus, number> = { in_progress: 0, pending: 1, done: 2 };
  const orderedTasks = [...tasks].sort((a, b) => statusOrder[a.status] - statusOrder[b.status]
    || priorityOrder[a.priority] - priorityOrder[b.priority]
    || (a.due_on ?? '9999-12-31').localeCompare(b.due_on ?? '9999-12-31')
    || (a.due_time ?? '99:99').localeCompare(b.due_time ?? '99:99')
    || b.created_at.localeCompare(a.created_at));
  const today = limaDate(new Date());
  const tomorrow = followingDate(today);
  const visibleTasks = orderedTasks.filter((task) => {
    if (taskScopeFilter === 'shared' && task.space_id !== space?.id) return false;
    if (taskView === 'history') return task.completed;
    if (taskView === 'backlog') return true;
    if (taskView === 'today') return (task.due_on === today)
      || (!task.completed && !!task.due_on && task.due_on < today)
      || (task.completed && !!task.completed_at && limaDate(new Date(task.completed_at)) === today);
    return task.due_on === (taskView === 'tomorrow' ? tomorrow : selectedDate);
  }).sort((a, b) => taskView === 'history'
    ? (b.completed_at ?? b.created_at).localeCompare(a.completed_at ?? a.created_at)
    : 0);
  const todayCount = tasks.filter((task) => !task.completed && task.due_on && task.due_on <= today).length;
  const tomorrowCount = tasks.filter((task) => !task.completed && task.due_on === tomorrow).length;
  const todayTasks = orderedTasks.filter((task) => !task.completed && task.due_on && task.due_on <= today)
    .slice(0, 3).map((task) => ({ id: task.id, title: task.title, status: task.status,
      priority: task.priority, shared: task.space_id !== null }));
  const taskStatusCounts = {
    pending: tasks.filter((task) => task.status === 'pending').length,
    in_progress: tasks.filter((task) => task.status === 'in_progress').length,
    done: tasks.filter((task) => task.status === 'done').length,
  };
  const selectedTask = tasks.find((task) => task.id === selectedTaskId);
  const selectedDateLabel = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeZone: 'UTC' })
    .format(new Date(`${selectedDate}T00:00:00Z`));
  function changeTaskStatus(task: Task, status: TaskStatus) {
    if (task.status === status) return;
    void act(async () => {
      const { data, error } = await client.from('tasks').update({ status }).eq('id', task.id).select('id').maybeSingle();
      if (error || !data) throw error ?? new Error('Task unavailable');
      setMessage(`Tarea marcada como ${taskStatuses.find((item) => item.value === status)?.label.toLowerCase()}.`);
    });
  }
  function navigate(destination: WorkspaceTab, action: DashboardQuickAction | null = null, scope?: 'shared' | 'personal' | 'work') {
    if (destination === 'tasks' || destination === 'taskNew') setSelectedTaskId(null);
    if (destination === 'tasks') setTaskScopeFilter(scope === 'shared' ? 'shared' : 'all');
    if (destination === 'movements' || destination === 'movementHistory') setMovementScope(scope === 'shared' || scope === 'work' ? scope : 'personal');
    if (destination === 'courier' && scope === 'work') setMovementScope('work');
    if (destination === 'overview' || destination === 'movements' || destination === 'couple' || destination === 'more') setMainTab(destination);
    setQuickAction(action);
    const url = new URL(window.location.href);
    if (destination === 'overview') url.searchParams.delete('view');
    else url.searchParams.set('view', destination);
    if (scope) url.searchParams.set('scope', scope);
    else url.searchParams.delete('scope');
    if (scope === 'shared' && (destination === 'tasks' || destination === 'movements') && mainTab === 'couple') url.searchParams.set('from', 'couple');
    else url.searchParams.delete('from');
    const next = `${url.pathname}${url.search}${url.hash}`;
    if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
      window.history.pushState(null, '', next);
    }
    setTab(destination); setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
  async function openQuickAction(action: DashboardQuickAction) {
    if (action === 'expense' || action === 'income') {
      setQuickMovementChoice({ action, loading: true, suggestedShiftId: '', workEnabled: false, shiftCheckError: false });
      const [accountResult, shiftResult] = await Promise.all([
        client.from('courier_accounts').select('enabled').eq('user_id', userId).maybeSingle(),
        client.from('courier_shifts').select('id').in('status', ['active', 'paused']).order('started_at', { ascending: false }).limit(1).maybeSingle(),
      ]);
      const workEnabled = accountResult.data?.enabled === true;
      setQuickMovementChoice({ action, loading: false,
        suggestedShiftId: workEnabled && !shiftResult.error ? shiftResult.data?.id ?? '' : '', workEnabled,
        shiftCheckError: Boolean(shiftResult.error) });
      return;
    }
    const destination: Record<DashboardQuickAction, WorkspaceTab> = {
      task: 'taskNew', expense: 'movements', income: 'movements', goal: 'goals',
      craving: 'lists', wish: 'wishes', reminder: 'reminders',
    };
    if (action === 'task') {
      setNewTaskDue(limaDate(new Date())); setNewTaskTime(''); setNewTaskEndTime('');
      setNewTaskPriority('medium'); setNewTaskStatus('pending');
    }
    navigate(destination[action], action);
  }
  function chooseQuickMovement(scope: 'personal' | 'shared' | 'work') {
    if (!quickMovementChoice) return;
    const { action, suggestedShiftId } = quickMovementChoice;
    setQuickMovementChoice(null);
    if (scope === 'work') {
      setWorkQuickContext({ action, shiftId: suggestedShiftId, forceDailyEarning: action === 'income' && !suggestedShiftId });
      navigate('courier', action, 'work');
    } else {
      setWorkQuickContext(null);
      navigate('movements', action, scope);
    }
  }
  function openHubDestination(destination: string) {
    if (destination === 'taskAgenda') { setTaskView('calendar'); setSelectedDate(limaDate(new Date())); navigate('tasks'); return; }
    if (destination === 'coupleTasks') { setMainTab('couple'); setTaskScope('home'); setTaskView('backlog'); navigate('tasks', null, 'shared'); return; }
    if (destination === 'coupleMovements') { navigate('movements', null, 'shared'); setMainTab('couple'); return; }
    navigate(destination as WorkspaceTab);
  }
  function chooseMovementScope(scope: 'personal' | 'shared' | 'work') {
    setMovementScope(scope);
    setQuickAction(null);
    setMainTab('movements');
    const url = new URL(window.location.href);
    url.searchParams.set('view', tab === 'movementHistory' ? 'movementHistory' : 'movements');
    if (scope === 'personal') url.searchParams.delete('scope'); else url.searchParams.set('scope', scope);
    url.searchParams.delete('from');
    window.history.pushState(null, '', `${url.pathname}${url.search}${url.hash}`);
  }
  return (
    <>
      <div className="workspace-navigation lav-workspace-header">
        {tab !== mainTab && <button type="button" className="secondary lav-back" onClick={() =>
          tab === 'courier' && mainTab === 'movements' ? navigate('movements', null, 'work') : navigate(mainTab)}><LavenderIcon name="back" size={18} /> Volver</button>}
        <button type="button" className="secondary menu-toggle" aria-expanded={menuOpen} aria-controls="workspace-menu"
          onClick={() => setMenuOpen(!menuOpen)}><span aria-hidden="true">☰</span> Menú <span className="current-view">· {navigation.find((item) => item.tab === tab)?.label}</span></button>
        {space?.state === 'paired' && <MissYou client={client} spaceId={space.id} userId={userId} onOpen={() => setMenuOpen(false)} />}
        <nav id="workspace-menu" aria-label="Secciones" className="workspace-menu" hidden={!menuOpen}>
          {navigationGroups.map((group) => <div key={group.label} className="workspace-menu-group">
            <strong>{group.label}</strong><div>{group.items.map((item) => <button key={item.tab} type="button" className="secondary"
              aria-current={tab === item.tab ? 'page' : undefined} onClick={() => navigate(item.tab)}>{item.label}</button>)}</div>
          </div>)}
        </nav>
      </div>
      {message && <AppToast message={message} setMessage={setMessage} />}
      {quickMovementChoice && <Modal opened onClose={() => setQuickMovementChoice(null)} title="Registrar movimiento" centered returnFocus trapFocus>
        <section aria-labelledby="movement-choice-title">
          <h2 id="movement-choice-title">¿Dónde quieres registrar {quickMovementChoice.action === 'income' ? 'el ingreso' : 'el gasto'}?</h2>
          <p>{quickMovementChoice.loading ? 'Revisando si tienes una jornada abierta…' : quickMovementChoice.shiftCheckError
            ? 'No pudimos comprobar tu jornada. Si eliges Reparto, revisa el vínculo antes de guardar.' : quickMovementChoice.suggestedShiftId
            ? 'Hay una jornada real abierta. Puedes asociar este movimiento a ella.'
            : 'Elige dónde guardar este movimiento. Los importes de cada espacio se mantienen separados.'}</p>
          {quickMovementChoice.loading ? <LoadingState /> : <div className="movement-choice-options">
            <button type="button" className="secondary" onClick={() => chooseQuickMovement('personal')}>Personal</button>
            {canEditHome && <button type="button" className="secondary" onClick={() => chooseQuickMovement('shared')}>Pareja</button>}
            {quickMovementChoice.workEnabled && <button type="button" onClick={() => chooseQuickMovement('work')}>
              {quickMovementChoice.suggestedShiftId ? 'Reparto · jornada actual' : 'Reparto · sin jornada'}
            </button>}
          </div>}
          <button type="button" className="text-button" disabled={quickMovementChoice.loading}
            onClick={() => setQuickMovementChoice(null)}>Cancelar</button>
        </section>
      </Modal>}
      {readError && <LoadError busy={retrying} onRetry={() => { setRetrying(true); void refresh().catch(() => setReadError(true)).finally(() => setRetrying(false)); }} />}
      {avatarReadError && <p role="status" className="notice">No se pudo cargar la personalización del avatar. Puedes reintentar al volver a abrir esta pantalla.</p>}
      <Reminders key={quickAction === 'reminder' ? 'quick-new' : 'normal'} client={client} userId={userId}
        visible={tab === 'reminders'} quickNew={quickAction === 'reminder'} />
      {tab === 'account' ? <AccountSettings client={client} email={email} />
        : tab === 'reminders' || tab === 'calendar' ? null
        : !loaded ? (!readError && <LoadingState />) : tab === 'overview' ? (
        <LavenderHome client={client} userId={userId} tasks={todayTasks} taskCount={todayCount} busy={busy}
          onNavigate={(destination) => navigate(destination as WorkspaceTab)} onTask={(id) => {
            const task = tasks.find((item) => item.id === id);
            if (task) changeTaskStatus(task, 'done');
          }} />
      ) : tab === 'couple' ? (
        <CoupleHub state={space?.state ?? null} goalCount={goals.length} onNavigate={openHubDestination}
          onMissYou={() => {
            if (space?.state !== 'paired') { setMessage('Vincúlense para enviarse un cariño.'); return; }
            void client.rpc('send_miss_you', { space_key: space.id }).then(({ data, error }) => {
              setMessage(error ? 'No se pudo enviar. Comprueba tu conexión.' : data === 'sent' ? 'Se lo enviamos a tu pareja ♥' : data === 'cooldown' ? 'Podrás enviar otro en 15 minutos.' : 'Comprueba que siguen vinculados.');
            });
          }} />
      ) : tab === 'more' ? (
        <MoreHub onNavigate={openHubDestination} />
      ) : tab === 'appearance' ? (
        <Appearance />
      ) : tab === 'shopping' ? (
        <Shopping client={client} userId={userId} spaceId={space?.id ?? null} canShare={canEditHome}
          initialScope={mainTab === 'couple' ? 'shared' : 'personal'} />
      ) : tab === 'planner' ? (
        <Planner client={client} userId={userId} spaceId={space?.id ?? null} canShare={canEditHome} tasks={tasks}
          onOpenTask={(id) => { navigate('tasks'); setSelectedTaskId(id); }}
          onOpenWork={(section) => navigate(section === 'agenda' ? 'courierAgenda' : 'courier', null, 'work')} />
      ) : tab === 'financePlanning' ? (
        <FinancePlanning client={client} userId={userId} spaceId={space?.id ?? null} canShare={canEditHome}
          onNewMovement={(scope, kind) => {
            if (scope === 'work') { setWorkQuickContext(null); navigate('courier', kind, 'work'); }
            else navigate('movements', kind, scope);
          }} onWorkReports={() => navigate('courier', null, 'work')} onIncomeTarget={() => navigate('incomeTarget')} />
      ) : tab === 'incomeTarget' ? (
        <IncomeTarget client={client} userId={userId} spaceId={space?.id ?? null} canShare={canEditHome}
          onPlans={() => navigate('financePlanning')} onDebts={() => navigate('debtsFunds')} />
      ) : tab === 'debtsFunds' ? (
        <DebtsAndFunds client={client} userId={userId} spaceId={space?.id ?? null} canShare={canEditHome}
          onNewExpense={(scope) => navigate('movements', 'expense', scope)} />
      ) : tab === 'movements' || tab === 'movementHistory' ? (
        <div className="lav-movements"><h1>{tab === 'movementHistory' ? 'Historial de movimientos' : 'Registrar movimiento'}</h1><nav className="lav-scope-tabs" aria-label="Ámbito de movimientos">
          {([{ value: 'personal', label: 'Personal' }, { value: 'shared', label: 'Pareja' }, { value: 'work', label: 'Reparto' }] as const).map((item) =>
            <button key={item.value} type="button" aria-current={movementScope === item.value ? 'page' : undefined}
              onClick={() => chooseMovementScope(item.value)}>{item.label}</button>)}
        </nav>{movementScope === 'work' ? <WorkMovementsHub onNavigate={() => navigate('courier', null, 'work')} />
          : movementScope === 'shared' && !canEditHome ? <div className="lav-inline-status">Vincúlense o resuelvan el estado de su casa para registrar movimientos compartidos.</div>
          : <Expenses key={`${tab}:${movementScope}:${quickAction ?? 'list'}`} client={client} userId={userId} spaceId={space?.id ?? null} canEditHome={canEditHome}
            initialKind={quickAction === 'expense' || quickAction === 'income' ? quickAction : null}
            mode={tab === 'movementHistory' ? 'history' : 'register'}
            onHistory={() => navigate('movementHistory', null, movementScope)} onRegister={() => navigate('movements', null, movementScope)}
            viewScope={movementScope} initialScope={movementScope} />}</div>
      ) : tab === 'home' || tab === 'avatar' || tab === 'decor' ? (
        <section className="house-screen">
          <h1>{tab === 'avatar' ? 'Mi avatar' : tab === 'decor' ? 'Decoración' : hasHome ? 'Nuestra casa' : 'Crea su espacio'}</h1>
          {hasHome ? (
            <>
              <nav className="section-tabs" aria-label="Espacios de la casa">
                {([{ tab: 'home', label: 'Casa' }, { tab: 'decor', label: 'Decoración' },
                  { tab: 'avatar', label: 'Mi avatar' }, { tab: 'story', label: 'Su historia' }] as const).map((item) =>
                  <button key={item.tab} type="button" className="secondary" aria-current={tab === item.tab ? 'page' : undefined}
                    onClick={() => navigate(item.tab)}>{item.label}</button>)}
              </nav>
              {tab === 'home' && <div className="house-progress">
                <p role="status">{completed} de {homeTasks.length} tareas de la casa completadas</p>
                {homeTasks.length > 0 && <progress aria-label="Progreso de tareas de la casa" value={completed} max={homeTasks.length} data-tone={completed === homeTasks.length ? 'done' : completed > 0 ? 'progress' : 'pending'} />}
                {goals.length > 0 && <p>{overallGoalPercent(goals)}% de avance en metas compartidas</p>}
              </div>}
              <Room key={space.id} completed={completed} goalProgress={overallGoalPercent(goals)} goalCount={goals.length}
                palette={roomStyle?.palette ?? 'forest'} avatar={memberAvatar}
                client={client} spaceId={space.id} userId={userId} ownerId={space.owner_id} paired={space.state === 'paired'}
                canEdit={canEditHome} onAvatarChange={saveAvatar} openTasks={() => navigate('tasks')}
                openGoals={() => navigate('goals')} view={tab} />
              {tab === 'decor' && canEditHome && roomStyle && (
                <section className="decor-palettes"><h2>Colores de la casa</h2><fieldset className="room-palettes" disabled={busy}>
                  <legend className="visually-hidden">Paleta de colores</legend>
                  {(Object.keys(roomPalettes) as RoomPalette[]).map((palette) => (
                    <button key={palette} type="button" className="secondary" aria-pressed={roomStyle.palette === palette}
                      onClick={() => {
                        if (roomStyle.palette === palette) return;
                        void act(async () => {
                          const { data, error } = await client.rpc('save_room_style', {
                            palette_name: palette, expected_revision: roomStyle.revision,
                          });
                          if (error) throw error;
                          setMessage(data ? 'Decoración guardada.' : 'La decoración cambió en otra sesión. Revisa la casa e inténtalo de nuevo.');
                        });
                      }}>
                      <span aria-hidden="true" style={{ background: roomPalettes[palette].rug }} />
                      {roomPalettes[palette].label}
                    </button>
                  ))}
                </fieldset></section>
              )}
              {tab === 'home' && space.state === 'paired' && <button className="text-button" disabled={busy} onClick={async () => {
                if (!await confirmAction('¿Quieres desvincularte? Perderás acceso a la casa y sus tareas compartidas.')) return;
                void act(async () => {
                  const { data, error } = await client.rpc('leave_space');
                  if (error || !data) throw error ?? new Error('Space changed');
                });
              }}>Desvincularme</button>}
              {tab === 'home' && space.state === 'separated' && (
                <div className="stack separation">
                  <p>La otra persona se desvinculó. Puedes conservar la casa con su historial o descargar una copia antes de eliminarla.</p>
                  <button disabled={busy} onClick={() => void act(async () => {
                    const { data, error } = await client.rpc('settle_space', { keep_home: true });
                    if (error || !data) throw error ?? new Error('Space changed');
                  })}>Conservar la casa y su historial</button>
                  <button className="secondary" disabled={busy} onClick={() => void act(async () => {
                    const { data, error } = await client.rpc('export_separated_space');
                    if (error || !data) throw error ?? new Error('Space unavailable');
                    const [cravingResult, wishResult] = await Promise.all([
                      client.from('cravings').select('title,kind,note,tried,created_at').eq('space_id', space.id),
                      client.from('wish_items').select('title,product_url,photo_path,bought,created_at').eq('space_id', space.id),
                    ]);
                    if (cravingResult.error || wishResult.error) throw cravingResult.error ?? wishResult.error;
                    const wishes = await Promise.all((wishResult.data ?? []).map(async (item) => {
                      if (!item.photo_path) return item;
                      const { data: image, error: imageError } = await client.storage.from('wishlist-photos').download(item.photo_path);
                      if (imageError || !image) throw imageError ?? new Error('Foto no disponible');
                      return { ...item, photo_data_url: await photoAsDataUrl(image) };
                    }));
                    const file = new Blob([JSON.stringify({ ...data, cravings: cravingResult.data, wishlist: wishes }, null, 2)], { type: 'application/json' });
                    const url = URL.createObjectURL(file);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = 'our-space.json';
                    link.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                    setExported(true);
                  })}>Descargar copia</button>
                  {exported && <button className="danger" disabled={busy} onClick={async () => {
                    if (!await confirmAction('Confirma que guardaste la copia. ¿Eliminar la casa y sus tareas compartidas de forma permanente?')) return;
                    void act(async () => {
                      const { data: photos, error: photoError } = await client.from('wish_items').select('photo_path').eq('space_id', space.id);
                      if (photoError) throw photoError;
                      const paths = (photos ?? []).map((item) => item.photo_path).filter((path): path is string => Boolean(path));
                      if (paths.length) {
                        const { error: removeError } = await client.storage.from('wishlist-photos').remove(paths);
                        if (removeError) throw removeError;
                      }
                      const { data, error } = await client.rpc('settle_space', { keep_home: false });
                      if (error || !data) throw error ?? new Error('Space changed');
                      setExported(false);
                    });
                  }}>Eliminar casa y datos compartidos</button>}
                </div>
              )}
            </>
          ) : tab === 'home' ? (
            <>
              {space?.state === 'waiting' && <button type="button" className="secondary" onClick={() => navigate('story')}>Completar mi presentación</button>}
              <div className="pair-grid">
                <div className="stack">
                  <h2>Invitar a mi pareja</h2>
                  <p>Comparte el código en privado. Caduca en 24 horas.</p>
                  {invite && <div className="invite-card">
                    <span className="invite-caption">Código de invitación</span>
                    <output className="invite" aria-label="Código de invitación">{invite}</output>
                    <InvitationActions code={invite} />
                  </div>}
                  {pending && <button disabled={busy} onClick={() => void act(async () => {
                    const { data, error } = await client.rpc('approve_partner', { expected_email: pending });
                    if (error || !data) throw error ?? new Error('Request changed');
                  })}>Aceptar a {pending}</button>}
                  <button className={pending ? 'secondary' : undefined} disabled={busy} onClick={async () => {
                    if (pending && !await confirmAction('Generar otro código cancelará la solicitud pendiente. ¿Continuar?')) return;
                    void act(async () => {
                      const { data, error } = await client.rpc('issue_invitation');
                      if (error) throw error;
                      if (typeof data !== 'string' || !/^\d{6}$/.test(data)) {
                        setInvite('');
                        setMessage('No pudimos preparar un código válido. Inténtalo nuevamente más tarde.');
                        return;
                      }
                      setInvite(data);
                    });
                  }}>{space ? 'Generar otro código' : 'Crear espacio y código'}</button>
                </div>
                {!space && <form onSubmit={join} className="stack">
                  <h2>Unirme a un espacio</h2>
                  <AppLabel>Código de invitación<AppInput name="code" inputMode="numeric" autoComplete="one-time-code"
                    pattern="[0-9]{6}" minLength={6} maxLength={6} placeholder="000000" aria-describedby="invite-code-help" required /></AppLabel>
                  <p id="invite-code-help" className="field-hint">Escribe los 6 dígitos que te compartieron.</p>
                  <button disabled={busy} className="secondary">Enviar solicitud</button>
                </form>}
              </div>
            </>
          ) : <div className="panel"><p>Primero crea tu casa para personalizarla.</p>
            <button type="button" onClick={() => navigate('home')}>Ir a Casa</button></div>}
        </section>
      ) : tab === 'story' ? (
        <section className="story-screen lav-child">
          {onboardingError && <p role="status" className="notice">No se pudo cargar su historia. Revisa la conexión.</p>}
          {space && onboarding ? <CoupleOnboarding key={space.id} data={onboarding} paired={space.state === 'paired'}
            canEdit={canEditCoupleProfile} onSave={async (values) => {
              const { data, error } = await client.rpc('save_couple_onboarding', { space_key: space.id, ...values });
              if (error) throw error;
              await refresh();
              return data;
            }} /> : <div className="panel"><h1>Su historia</h1><p>{space
              ? 'No se pudo cargar la presentación. Revisa la conexión.' : 'Crea tu espacio para empezar tu presentación.'}</p>
            <button type="button" onClick={() => navigate('home')}>Ir a Casa</button></div>}
        </section>
      ) : tab === 'goals' ? (
        <SharedGoals client={client} userId={userId} spaceId={space?.id ?? null} canEdit={canEditHome}
          startNew={quickAction === 'goal'}
          goals={goals} readError={goalReadError} onSaved={refresh} />
      ) : tab === 'chat' ? (
        <CoupleChat client={client} userId={userId} spaceId={space?.id ?? null} state={space?.state ?? null}
          partnerName={onboarding?.introductions.find((intro) => !intro.is_mine)?.display_name ?? 'Tu pareja'} />
      ) : tab === 'tasks' || tab === 'taskNew' ? (
        <section className={tab === 'taskNew' ? 'panel task-create-panel lav-child' : 'panel lav-child'}>
          {tab === 'taskNew' && <nav className="task-create-nav" aria-label="Volver o conectar calendario">
            <button type="button" className="text-button" onClick={() => navigate('tasks')}>← Volver a tareas</button>
            <button type="button" className="text-button" onClick={() => navigate('calendar')}>Google Calendar</button>
          </nav>}
          <h1>{tab === 'taskNew' ? 'Agendar' : 'Tareas'}</h1>
          {tab === 'tasks' && taskScopeFilter === 'shared' && <div className="lav-inline-status">Tareas compartidas <button type="button" className="text-button" onClick={() => navigate('tasks')}>Ver todas</button></div>}
          {tab === 'tasks' && <nav className="section-tabs" aria-label="Secciones de tareas">
            <button type="button" className="secondary" aria-current="page" onClick={() => navigate('tasks')}>Lista</button>
            <button type="button" className="secondary" onClick={() => navigate('taskNew')}>+ Agendar</button>
            <button type="button" className="secondary" onClick={() => navigate('calendar')}>Google Calendar</button>
          </nav>}
          {tab === 'tasks' && !selectedTask && <>
          <nav className="task-views" aria-label="Vistas de tareas">
            <button type="button" className="secondary" aria-pressed={taskView === 'today'} onClick={() => { setTaskView('today'); setNewTaskDue(today); }}>Hoy <span aria-hidden="true">{todayCount}</span></button>
            <button type="button" className="secondary" aria-pressed={taskView === 'tomorrow'} onClick={() => { setTaskView('tomorrow'); setNewTaskDue(tomorrow); }}>Mañana <span aria-hidden="true">{tomorrowCount}</span></button>
            <button type="button" className="secondary" aria-pressed={taskView === 'backlog'} onClick={() => { setTaskView('backlog'); setNewTaskDue(''); }}>Todas</button>
            <button type="button" className="secondary" aria-pressed={taskView === 'date'} onClick={() => { setTaskView('date'); setNewTaskDue(selectedDate); }}>Fecha</button>
            <button type="button" className="secondary" aria-pressed={taskView === 'calendar'} onClick={() => setTaskView('calendar')}>Agenda por día</button>
            <button type="button" className="secondary" aria-pressed={taskView === 'history'} onClick={() => setTaskView('history')}>Historial</button>
          </nav>
          {taskView === 'date' && <AppLabel className="task-date-picker">Ver tareas del día
            <AppDateInput value={selectedDate} onChange={(value) => { if (value) { setSelectedDate(value); setNewTaskDue(value); } }} />
          </AppLabel>}
          </>}
          {tab === 'taskNew' &&
          <form className="task-form" onSubmit={addTask}>
            <section className="task-plan-section" aria-labelledby="task-when-heading">
              <div className="task-plan-heading"><span aria-hidden="true">1</span><h2 id="task-when-heading">Qué y cuándo</h2></div>
              <AppLabel className="task-title">¿Qué vas a hacer?<AppInput name="title" maxLength={160} required placeholder="Ej. Reunión con el equipo" /></AppLabel>
              <div className="task-due-options" role="group" aria-label="Fecha de la tarea">
                <button type="button" className="secondary" aria-pressed={newTaskDue === today} onClick={() => setNewTaskDue(today)}>Hoy</button>
                <button type="button" className="secondary" aria-pressed={newTaskDue === tomorrow} onClick={() => setNewTaskDue(tomorrow)}>Mañana</button>
                <button type="button" className="secondary" aria-pressed={!newTaskDue} onClick={() => setNewTaskDue('')}>Sin fecha</button>
              </div>
              <div className="task-plan-datetime">
                <AppLabel>Fecha<AppDateInput value={newTaskDue} onChange={(value) => setNewTaskDue(value ?? '')} /></AppLabel>
                <AppTimeInput label="Inicio (opcional)" value={newTaskTime} onChange={(value) => { setNewTaskTime(value); if (!value) setNewTaskEndTime(''); }}
                  clearable disabled={!newTaskDue} />
                <AppTimeInput label="Fin (opcional)" value={newTaskEndTime} onChange={setNewTaskEndTime}
                  clearable disabled={!newTaskDue || !newTaskTime} />
              </div>
            </section>
            <section className="task-plan-section task-plan-details" aria-labelledby="task-details-heading">
              <div className="task-plan-heading"><span aria-hidden="true">2</span><h2 id="task-details-heading">Organización</h2></div>
              <div className="task-plan-fields">
                <AppSelect label="Importancia" name="priority" value={newTaskPriority} options={taskPriorityOptions} tone={taskPriorityTone[newTaskPriority]}
                  onValueChange={(value) => setNewTaskPriority(value as TaskPriority)} />
                <AppSelect label="Estado" name="status" value={newTaskStatus} tone={taskStatusTone[newTaskStatus]}
                  options={taskStatuses} onValueChange={(value) => setNewTaskStatus(value as TaskStatus)} />
                <AppSelect label="¿Quién la ve?" name="scope" onValueChange={setTaskScope}
                  options={canEditHome ? [taskVisibilityOptions[0], {
                    value: 'home', label: space.state === 'retained' ? 'Casa conservada' : 'En pareja',
                  }] : [taskVisibilityOptions[0]]}
                  value={canEditHome && taskScope === 'home' ? 'home' : 'personal'} />
              </div>
              <details className="task-more"><summary>Qué hace falta (opcional)</summary>
                <AppTextarea name="requirements" maxLength={500} placeholder="Materiales, pasos o ayuda" rows={2} />
              </details>
            </section>
            <div className="task-plan-actions"><button disabled={busy}>Guardar tarea</button></div>
          </form>}
          {tab === 'tasks' && !selectedTask && taskView === 'calendar' && <TaskDayAgenda tasks={tasks.filter(task => taskScopeFilter !== 'shared' || task.space_id === space?.id)} day={selectedDate} onDay={setSelectedDate} onOpen={id => { const task=tasks.find(item=>item.id===id); if(task){setSelectedTaskId(id);setEditingTaskPriority(task.priority);window.scrollTo({top:0,behavior:'auto'});} }} onCreate={(day, time) => { setNewTaskDue(day); setNewTaskTime(time ?? ''); setNewTaskEndTime(''); setTaskScope(taskScopeFilter === 'shared' ? 'home' : 'personal'); navigate('taskNew'); }} />}
          {tab === 'tasks' && !selectedTask && taskView !== 'calendar' && <>
            <div className="task-list-heading"><h2>{taskView === 'today' ? 'Para hoy' : taskView === 'tomorrow' ? 'Para mañana'
              : taskView === 'date' ? `Para ${selectedDateLabel}` : taskView === 'history' ? 'Historial de tareas' : 'Todas las tareas'}</h2>
              <span>{visibleTasks.length} {visibleTasks.length === 1 ? 'tarea' : 'tareas'}</span></div>
            {taskView === 'backlog' && <p className="task-status-summary"><StatusBadge tone="pending">{taskStatusCounts.pending} pendientes</StatusBadge><StatusBadge tone="progress">{taskStatusCounts.in_progress} en curso</StatusBadge><StatusBadge tone="done">{taskStatusCounts.done} hechas</StatusBadge></p>}
            {visibleTasks.length === 0 ? <div className="empty-state"><p>{taskView === 'history' ? 'Aún no hay tareas hechas.' : taskView === 'backlog' ? 'Aún no hay tareas. Usa «+ Agendar» para crear la primera.' : 'No hay tareas para este día.'}</p></div> : (
              <ul className="tasks task-list">
                {visibleTasks.map((task) => <li key={task.id} className={task.completed ? 'task-completed' : undefined}>
                  <button type="button" className="task-complete-button" disabled={busy || (task.space_id !== null && !canEditHome)}
                    aria-label={task.completed ? `Reabrir ${task.title}` : `Marcar ${task.title} como hecha`}
                    onClick={() => changeTaskStatus(task, task.completed ? 'pending' : 'done')}>{task.completed ? '✓' : ''}</button>
                  <button type="button" className="task-open" onClick={() => {
                    setSelectedTaskId(task.id); setEditingTaskPriority(task.priority); window.scrollTo({ top: 0, behavior: 'auto' });
                  }}>
                    <strong>{task.title}</strong>
                    <span>{task.space_id ? 'En pareja' : 'Solo yo'}
                      {task.due_on ? ` · ${new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${task.due_on}T00:00:00Z`))}` : ' · Sin fecha'}
                      {task.due_time ? ` · ${task.due_time.slice(0, 5)}${task.end_time ? `–${task.end_time.slice(0, 5)}` : ''}` : ''}
                      {taskView === 'history' && task.completed_at ? ` · Hecha el ${new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Lima' }).format(new Date(task.completed_at))}` : ''}</span>
                  </button>
                  <span className="task-badges">
                    <StatusBadge tone={taskPriorityTone[task.priority]}>Prioridad {taskPriorityOptions.find((item) => item.value === task.priority)?.label.toLowerCase()}</StatusBadge>
                    <Menu width={190} position="bottom-end" shadow="md" transitionProps={{ transition: 'pop', duration: 120 }}>
                      <Menu.Target><button type="button" className="task-status-trigger" disabled={busy || (task.space_id !== null && !canEditHome)}
                        aria-label={`Cambiar estado de ${task.title}`}>
                        <StatusBadge tone={taskStatusTone[task.status]}>{taskStatuses.find((item) => item.value === task.status)?.label}</StatusBadge><span aria-hidden="true">⌄</span>
                      </button></Menu.Target>
                      <Menu.Dropdown className="task-action-dropdown"><Menu.Label>Estado de la tarea</Menu.Label>
                        {taskStatuses.map((status) => <Menu.Item key={status.value} disabled={busy || (task.space_id !== null && !canEditHome) || task.status === status.value}
                          onClick={() => changeTaskStatus(task, status.value)}><StatusBadge tone={taskStatusTone[status.value]}>{status.label}</StatusBadge>{task.status === status.value ? ' ✓' : ''}</Menu.Item>)}
                      </Menu.Dropdown>
                    </Menu>
                  </span>
                </li>)}
              </ul>
            )}
          </>}
          {tab === 'tasks' && selectedTask && <section className="task-detail" aria-labelledby="task-detail-title">
            <button type="button" className="text-button" onClick={() => setSelectedTaskId(null)}>← Volver a la lista</button>
            <div className="task-detail-heading"><div><span className="dashboard-eyebrow">DETALLE DE TAREA</span>
              <h2 id="task-detail-title">{selectedTask.title}</h2></div>
              <StatusBadge tone={taskStatusTone[selectedTask.status]}>{taskStatuses.find((item) => item.value === selectedTask.status)?.label}</StatusBadge></div>
            <p>{selectedTask.space_id ? 'En pareja' : 'Solo yo'} · {selectedTask.due_on ? `Para ${new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${selectedTask.due_on}T00:00:00Z`))}` : 'Sin fecha'}{selectedTask.due_time ? ` · ${selectedTask.due_time.slice(0, 5)}${selectedTask.end_time ? `–${selectedTask.end_time.slice(0, 5)}` : ''}` : ''} · <StatusBadge tone={taskPriorityTone[selectedTask.priority]}>Prioridad {taskPriorityOptions.find((item) => item.value === selectedTask.priority)?.label.toLowerCase()}</StatusBadge></p>
            <div className="task-status-actions" role="group" aria-label="Cambiar estado">
              {taskStatuses.map((status) => <button key={status.value} type="button" className="secondary" data-tone={taskStatusTone[status.value]}
                aria-pressed={selectedTask.status === status.value} disabled={busy || (selectedTask.space_id !== null && !canEditHome)}
                onClick={() => changeTaskStatus(selectedTask, status.value)}>{status.label}</button>)}
            </div>
            <form key={selectedTask.id} className="task-edit-form" onSubmit={(event) => updateTaskDetails(event, selectedTask.id)}>
              <AppSelect label="Prioridad" name="priority" value={editingTaskPriority} options={taskPriorityOptions} tone={taskPriorityTone[editingTaskPriority]}
                onValueChange={(value) => setEditingTaskPriority(value as TaskPriority)} />
              <AppLabel>Fecha programada<AppDateInput name="due_on" defaultValue={selectedTask.due_on ?? ''} /></AppLabel>
              <AppTimeInput label="Inicio (opcional)" name="due_time" defaultValue={selectedTask.due_time?.slice(0, 5) ?? ''} clearable />
              <AppTimeInput label="Fin (opcional)" name="end_time" defaultValue={selectedTask.end_time?.slice(0, 5) ?? ''} clearable />
              <AppLabel className="task-requirements">Qué hace falta<AppTextarea name="requirements" maxLength={500}
                defaultValue={selectedTask.requirements ?? ''} rows={3} /></AppLabel>
              <button disabled={busy || (selectedTask.space_id !== null && !canEditHome)}>Guardar cambios</button>
            </form>
            <button type="button" className="text-button task-delete" disabled={busy || (selectedTask.space_id !== null && !canEditHome)}
              onClick={async () => {
                if (!await confirmAction(`¿Eliminar «${selectedTask.title}»?`)) return;
                void act(async () => {
                  const { data, error } = await client.from('tasks').delete().eq('id', selectedTask.id).select('id').maybeSingle();
                  if (error || !data) throw error ?? new Error('Task unavailable');
                  setSelectedTaskId(null);
                });
              }}>Eliminar tarea</button>
          </section>}
        </section>
      ) : tab === 'expenses' ? (
        <Expenses client={client} userId={userId} spaceId={space?.id ?? null} canEditHome={canEditHome}
          initialKind={quickAction === 'expense' || quickAction === 'income' ? quickAction : null} />
      ) : tab === 'cycle' ? (
        <CycleCalendar client={client} userId={userId} />
      ) : tab === 'lists' || tab === 'wishes' ? (
        <CoupleLists client={client} userId={userId} spaceId={space?.id ?? null} canEdit={canEditHome}
          startNew={quickAction === 'craving' || quickAction === 'wish'}
          view={tab === 'wishes' ? 'wishes' : 'cravings'} onViewChange={(view) => navigate(view === 'wishes' ? 'wishes' : 'lists')} />
      ) : tab === 'courier' || tab === 'courierAgenda' ? (
        <CourierWork key={tab === 'courierAgenda' ? 'courier-agenda' : 'courier-work'}
          initialSection={tab === 'courierAgenda' ? 'agenda' : quickAction === 'income' || quickAction === 'expense' ? 'finanzas' : 'jornadas'}
          initialFinanceEntry={quickAction === 'expense' ? 'expenses' : 'earnings'}
          initialShiftId={workQuickContext?.shiftId ?? ''}
          forceDailyEarning={workQuickContext?.forceDailyEarning ?? false}
          client={client} userId={userId} paired={space?.state === 'paired'} onRoleChange={refreshAvatar} />
      ) : null}
      <section className="panel calendar-panel" hidden={tab !== 'calendar' || !loaded}>
        <h1>Google Calendar</h1>
        <nav className="section-tabs" aria-label="Secciones de tareas">
          <button type="button" className="secondary" onClick={() => navigate('tasks')}>Lista de tareas</button>
          <button type="button" className="secondary" onClick={() => navigate('taskNew')}>+ Nueva tarea</button>
        </nav>
        <GoogleCalendar userId={userId} tasks={tasks} dataReady={loaded && !readError} active={tab === 'calendar'} />
      </section>
      {<div className="lav-bottom-dock">
        {(tab === 'overview' || tab === 'movements') && <div className="lav-quick-actions">
          <button type="button" onClick={() => openQuickAction('expense')}>− Gasto</button>
          <button type="button" onClick={() => openQuickAction('income')}>+ Ingreso</button>
        </div>}
        <LavenderTabBar active={mainTab} onNavigate={(destination) => navigate(destination)} />
      </div>}
    </>
  );
}
