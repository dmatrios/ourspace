'use client';
import './styles/dashboard.css';

import { Menu } from '@mantine/core';
import { useEffect, useState } from 'react';
import StatusBadge, { type StatusTone } from './status-badge';
import { connect } from '../lib/supabase';

type Client = NonNullable<ReturnType<typeof connect>>;
type Destination = 'home' | 'tasks' | 'taskNew' | 'calendar' | 'goals' | 'chat' | 'expenses' | 'courier' | 'cycle' | 'lists' | 'wishes' | 'reminders' | 'account';
export type DashboardQuickAction = 'task' | 'expense' | 'income' | 'goal' | 'craving' | 'wish' | 'reminder';
type TodayTask = { id: string; title: string; status: 'pending' | 'in_progress' | 'done';
  priority: 'high' | 'medium' | 'low'; shared: boolean };
type GoalSummary = { id: string; title: string; description: string; current: number; target: number; unit: string; percent: number };
type Overview = {
  cravings: number | null; cravingsDone: number | null; wishes: number | null; wishesDone: number | null; expenses: number | null;
  reminders: number | null; messages: number | null; cycle: number | null;
  courier: 'inactive' | 'setup' | 'ready' | 'active' | 'paused' | 'error';
};

function countText(count: number | null | undefined, one: string, many: string, empty: string) {
  return count === undefined ? 'Cargando…' : count === null ? 'No disponible' : count === 0 ? empty
    : `${count} ${count === 1 ? one : many}`;
}
function listText(pending: number | null | undefined, done: number | null | undefined,
  pendingOne: string, pendingMany: string, doneOne: string, doneMany: string, empty: string) {
  if (pending === undefined || done === undefined) return 'Cargando…';
  if (pending === null || done === null) return 'No disponible';
  if (!pending && !done) return empty;
  return [pending ? `${pending} ${pending === 1 ? pendingOne : pendingMany}` : '',
    done ? `${done} ${done === 1 ? doneOne : doneMany}` : ''].filter(Boolean).join(' · ');
}
function countTone(count: number | null | undefined, positive: StatusTone): StatusTone {
  return count === null ? 'urgent' : count ? positive : 'neutral';
}
function listTone(pending: number | null | undefined, done: number | null | undefined): StatusTone {
  return pending === null || done === null ? 'urgent' : pending ? 'pending' : done ? 'done' : 'neutral';
}

export default function HomeDashboard({ client, userId, spaceId, name, state, todayTasks, todayCount, tomorrowCount, scheduledCount, completedTasks,
  totalTasks, goalCount, goalProgress, goals, onNavigate, onQuickAction, onTasksToday }: {
  client: Client; userId: string; spaceId: string | null;
  name: string; state: 'waiting' | 'paired' | 'separated' | 'retained' | null;
  todayTasks: TodayTask[]; todayCount: number; tomorrowCount: number; scheduledCount: number;
  completedTasks: number; totalTasks: number; goalCount: number; goalProgress: number; goals: GoalSummary[];
  onNavigate: (destination: Destination) => void; onQuickAction: (action: DashboardQuickAction) => void;
  onTasksToday: () => void;
}) {
  const [overview, setOverview] = useState<Overview | null>(null);
  useEffect(() => {
    let active = true;
    async function load() {
      const [cravings, cravingsDone, wishes, wishesDone, expenses, reminders, messages, cycle, courierAccount, courierVehicle, courierPlatforms, courierShift] = await Promise.all([
        spaceId ? client.from('cravings').select('id', { count: 'exact', head: true }).eq('space_id', spaceId).eq('tried', false) : Promise.resolve({ count: 0, error: null }),
        spaceId ? client.from('cravings').select('id', { count: 'exact', head: true }).eq('space_id', spaceId).eq('tried', true) : Promise.resolve({ count: 0, error: null }),
        spaceId ? client.from('wish_items').select('id', { count: 'exact', head: true }).eq('space_id', spaceId).eq('bought', false) : Promise.resolve({ count: 0, error: null }),
        spaceId ? client.from('wish_items').select('id', { count: 'exact', head: true }).eq('space_id', spaceId).eq('bought', true) : Promise.resolve({ count: 0, error: null }),
        client.from('expenses').select('id', { count: 'exact', head: true }),
        client.from('personal_reminders').select('id', { count: 'exact', head: true }).eq('owner_id', userId).eq('enabled', true),
        spaceId ? client.from('couple_messages').select('id', { count: 'exact', head: true }).eq('space_id', spaceId) : Promise.resolve({ count: 0, error: null }),
        client.from('cycle_entries').select('id', { count: 'exact', head: true }).eq('owner_id', userId),
        client.from('courier_accounts').select('enabled').eq('user_id', userId).maybeSingle(),
        client.from('courier_vehicles').select('name').eq('user_id', userId).maybeSingle(),
        client.from('courier_platforms').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('active', true),
        client.from('courier_shifts').select('status').eq('user_id', userId).in('status', ['active', 'paused']).maybeSingle(),
      ]);
      if (!active) return;
      const total = (result: { count: number | null; error: unknown }) => result.error ? null : result.count ?? 0;
      const courier = courierAccount.error || courierVehicle.error || courierPlatforms.error || courierShift.error ? 'error'
        : !courierAccount.data?.enabled ? 'inactive' : courierShift.data?.status === 'paused' ? 'paused'
          : courierShift.data?.status === 'active' ? 'active'
            : !courierVehicle.data || !courierPlatforms.count ? 'setup' : 'ready';
      setOverview({ cravings: total(cravings), cravingsDone: total(cravingsDone), wishes: total(wishes), wishesDone: total(wishesDone), expenses: total(expenses),
        reminders: total(reminders), messages: total(messages), cycle: total(cycle), courier });
    }
    void load().catch(() => {
      if (active) setOverview({ cravings: null, cravingsDone: null, wishes: null, wishesDone: null,
        expenses: null, reminders: null, messages: null, cycle: null, courier: 'error' });
    });
    return () => { active = false; };
  }, [client, userId, spaceId]);

  const paired = state === 'paired';
  const hasHome = paired || state === 'retained' || state === 'separated';
  const canShare = paired || state === 'retained';
  const homeMessage = state === 'separated' ? 'Hay una decisión pendiente sobre tu casa y su historial.'
    : paired ? 'Su casa y sus planes están en un mismo lugar.'
      : state === 'retained' ? 'Tu casa y sus recuerdos siguen aquí.'
        : state === 'waiting' ? 'Tu espacio está listo para invitar a tu pareja.'
          : 'Crea tu espacio o únete con el código que te compartieron.';
  const courierText = !overview ? 'Cargando…' : ({ inactive: 'Sin activar', setup: 'Por configurar', ready: 'Listo para empezar',
    active: 'Jornada en curso', paused: 'Jornada en pausa', error: 'No disponible' } as const)[overview.courier];
  const modules: { title: string; items: { label: string; tab: Destination; detail: string; tone: StatusTone }[] }[] = [
    { title: 'Tu día', items: [
      { label: 'Tareas', tab: 'tasks', detail: `${todayCount} hoy · ${tomorrowCount} mañana`, tone: todayCount ? 'pending' : tomorrowCount ? 'progress' : 'neutral' },
      { label: 'Recordatorios', tab: 'reminders', detail: countText(overview?.reminders, 'activo', 'activos', 'Sin recordatorios'), tone: countTone(overview?.reminders, 'progress') },
      { label: 'Google Calendar', tab: 'calendar', detail: countText(scheduledCount, 'tarea con fecha', 'tareas con fecha', 'Sin tareas con fecha'), tone: scheduledCount ? 'progress' : 'neutral' },
    ] },
    { title: 'En pareja', items: [
      { label: 'Casa', tab: 'home', detail: !hasHome ? 'Aún no creada' : `${completedTasks}/${totalTasks} tareas hechas`, tone: !hasHome ? 'pending' : totalTasks && completedTasks === totalTasks ? 'done' : 'progress' },
      { label: 'Metas', tab: 'goals', detail: goalCount ? `${goalCount} ${goalCount === 1 ? 'meta' : 'metas'} · ${goalProgress}%` : 'Sin metas', tone: goalCount ? goalProgress === 100 ? 'done' : 'progress' : 'neutral' },
      { label: 'Antojos', tab: 'lists', detail: !canShare ? 'Vincúlense para usarlos' : listText(overview?.cravings, overview?.cravingsDone, 'pendiente', 'pendientes', 'probado', 'probados', 'Sin antojos'), tone: !canShare ? 'neutral' : listTone(overview?.cravings, overview?.cravingsDone) },
      { label: 'Wishlist', tab: 'wishes', detail: !canShare ? 'Vincúlense para usarla' : listText(overview?.wishes, overview?.wishesDone, 'por comprar', 'por comprar', 'comprado', 'comprados', 'Sin deseos'), tone: !canShare ? 'neutral' : listTone(overview?.wishes, overview?.wishesDone) },
      { label: 'Chat', tab: 'chat', detail: !paired ? 'Vincúlense para conversar' : countText(overview?.messages, 'mensaje', 'mensajes', 'Sin mensajes'), tone: !paired ? 'neutral' : countTone(overview?.messages, 'progress') },
    ] },
    { title: 'Personal', items: [
      { label: 'Gastos', tab: 'expenses', detail: countText(overview?.expenses, 'movimiento', 'movimientos', 'Sin movimientos'), tone: countTone(overview?.expenses, 'progress') },
      { label: 'Reparto', tab: 'courier', detail: courierText, tone: overview?.courier === 'active' ? 'progress' : overview?.courier === 'paused' ? 'paused' : overview?.courier === 'setup' ? 'pending' : overview?.courier === 'ready' ? 'done' : overview?.courier === 'error' ? 'urgent' : 'neutral' },
      { label: 'Mi calendario', tab: 'cycle', detail: countText(overview?.cycle, 'registro', 'registros', 'Sin registros'), tone: countTone(overview?.cycle, 'progress') },
    ] },
  ];

  return <section className="panel dashboard" aria-labelledby="dashboard-title">
    <div className="dashboard-hero">
      <div>
        <span className="dashboard-eyebrow">OUR SPACE · TU INICIO</span>
        <h1 id="dashboard-title">{name ? `Hola, ${name}` : 'Bienvenido a tu espacio'}</h1>
        <p>{homeMessage}</p>
        <StatusBadge tone={paired ? 'done' : state === 'waiting' || state === 'separated' ? 'pending' : 'neutral'}>{paired ? 'Vinculados' : state === 'waiting' ? 'Esperando vinculación' : state === 'separated' ? 'Decisión pendiente' : state === 'retained' ? 'Casa conservada' : 'Sin casa'}</StatusBadge>
      </div>
      <div className="dashboard-actions">
        <button type="button" onClick={() => onNavigate('home')}>{hasHome ? 'Entrar a la casa' : 'Preparar mi casa'}</button>
        <button type="button" className="secondary" onClick={onTasksToday}>Ver mis tareas de hoy</button>
      </div>
    </div>

    <section className="dashboard-shortcuts" aria-labelledby="dashboard-shortcuts-title">
      <h2 id="dashboard-shortcuts-title">Acciones rápidas</h2>
      <div className="dashboard-shortcut-buttons">
        <button type="button" className="dashboard-shortcut-trigger" onClick={() => onQuickAction('task')}>＋ Agendar tarea o reunión</button>
        <button type="button" className="dashboard-shortcut-trigger" onClick={() => onNavigate('courier')}>＋ Registrar reparto</button>
        <Menu width={230} position="bottom-start" shadow="md" transitionProps={{ transition: 'pop', duration: 120 }}>
          <Menu.Target><button type="button" className="dashboard-shortcut-trigger secondary">Más registros <span aria-hidden="true">⌄</span></button></Menu.Target>
          <Menu.Dropdown className="app-action-dropdown">
            <Menu.Item onClick={() => onQuickAction('expense')}>Gasto</Menu.Item>
            <Menu.Item onClick={() => onQuickAction('income')}>Ingreso</Menu.Item>
            <Menu.Item disabled={!canShare} onClick={() => onQuickAction('goal')}>Meta compartida</Menu.Item>
            <Menu.Item disabled={!canShare} onClick={() => onQuickAction('craving')}>Antojo</Menu.Item>
            <Menu.Item disabled={!canShare} onClick={() => onQuickAction('wish')}>Deseo de la wishlist</Menu.Item>
            <Menu.Item onClick={() => onQuickAction('reminder')}>Recordatorio</Menu.Item>
          </Menu.Dropdown>
        </Menu>
      </div>
    </section>

    <section className="dashboard-modules" aria-labelledby="dashboard-modules-title">
      <h2 id="dashboard-modules-title">Tus apartados</h2>
      {modules.map((group) => <div className="dashboard-module-group" key={group.title}>
        <h3>{group.title}</h3>
        <div className="dashboard-module-grid">{group.items.map((item) => <button type="button" key={item.tab}
          onClick={() => onNavigate(item.tab)}><strong>{item.label}</strong><StatusBadge tone={item.tone}>{item.detail}</StatusBadge>
          <span className="dashboard-module-open" aria-hidden="true">Abrir →</span></button>)}</div>
      </div>)}
    </section>

    <div className="dashboard-main-grid">
      <section className="dashboard-card" aria-labelledby="dashboard-today-title">
        <div className="dashboard-card-heading"><h2 id="dashboard-today-title">Lo que toca hoy</h2>
          <button type="button" className="text-button" onClick={onTasksToday}>Abrir tareas</button></div>
        {todayTasks.length ? <ul className="dashboard-today-list">{todayTasks.map((task) => <li key={task.id}>
          <span className={`dashboard-priority priority-${task.priority}`} aria-label={`Prioridad ${task.priority === 'high' ? 'alta' : task.priority === 'low' ? 'baja' : 'normal'}`} />
          <span>{task.title}{task.status === 'in_progress' && <StatusBadge tone="progress" className="dashboard-task-progress">En curso</StatusBadge>}</span>
          <small>{task.shared ? 'Casa' : 'Personal'}</small>
        </li>)}</ul> : <p>Hoy no tienes tareas pendientes.</p>}
        {todayCount > todayTasks.length && <p>Y {todayCount - todayTasks.length} más en tu lista de hoy.</p>}
      </section>

      <section className="dashboard-card" aria-labelledby="dashboard-goals-title">
        <div className="dashboard-card-heading"><h2 id="dashboard-goals-title">Metas juntos</h2>
          <button type="button" className="text-button" onClick={() => onNavigate('goals')}>Abrir metas</button></div>
        {goalCount ? <>
          <p className="dashboard-goal-total"><strong>{goalProgress}%</strong> de avance conjunto</p>
          <ul className="dashboard-goal-list">{goals.slice(0, 3).map((goal) => <li key={goal.id}>
            <div><strong>{goal.title}</strong><span>{goal.percent}%</span></div>
            <progress value={goal.percent} max={100} data-tone={goal.percent === 100 ? 'done' : goal.percent > 0 ? 'progress' : 'pending'} aria-label={`Avance de ${goal.title}`} />
            <small>{goal.current.toLocaleString('es-PE')} de {goal.target.toLocaleString('es-PE')} {goal.unit}</small>
            {goal.description && <p>{goal.description}</p>}
          </li>)}</ul>
          {goalCount > 3 && <p>{goalCount - 3} {goalCount - 3 === 1 ? 'meta más' : 'metas más'} en seguimiento.</p>}
        </> : <p>{state === 'separated' ? 'Conserva la casa para consultar y continuar sus metas.'
          : hasHome ? 'Todavía no tienen metas con seguimiento. Pueden crear la primera en Metas.'
            : 'Vincúlense para seguir sus metas en común.'}</p>}
      </section>
    </div>

  </section>;
}
