'use client';

import { Menu } from '@mantine/core';
import StatusBadge from './status-badge';

type Destination = 'home' | 'tasks' | 'taskNew' | 'calendar' | 'goals' | 'chat' | 'expenses' | 'courier' | 'cycle' | 'lists' | 'wishes' | 'reminders' | 'account';
export type DashboardQuickAction = 'task' | 'expense' | 'income' | 'goal' | 'craving' | 'wish' | 'reminder';
type TodayTask = { id: string; title: string; status: 'pending' | 'in_progress' | 'done';
  priority: 'high' | 'medium' | 'low'; shared: boolean };
type GoalSummary = { id: string; title: string; description: string; current: number; target: number; unit: string; percent: number };

export default function HomeDashboard({ name, state, todayTasks, todayCount, tomorrowCount, completedTasks,
  totalTasks, goalCount, goalProgress, goals, onNavigate, onQuickAction, onTasksToday, onTasksTomorrow }: {
  name: string; state: 'waiting' | 'paired' | 'separated' | 'retained' | null;
  todayTasks: TodayTask[]; todayCount: number; tomorrowCount: number;
  completedTasks: number; totalTasks: number; goalCount: number; goalProgress: number; goals: GoalSummary[];
  onNavigate: (destination: Destination) => void; onQuickAction: (action: DashboardQuickAction) => void;
  onTasksToday: () => void; onTasksTomorrow: () => void;
}) {
  const paired = state === 'paired';
  const hasHome = paired || state === 'retained' || state === 'separated';
  const canShare = paired || state === 'retained';
  const homeMessage = state === 'separated' ? 'Hay una decisión pendiente sobre tu casa y su historial.'
    : paired ? 'Su casa y sus planes están en un mismo lugar.'
      : state === 'retained' ? 'Tu casa y sus recuerdos siguen aquí.'
        : state === 'waiting' ? 'Tu espacio está listo para invitar a tu pareja.'
          : 'Crea tu espacio o únete con el código que te compartieron.';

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
          <Menu.Dropdown className="pixel-action-dropdown">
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

    <div className="dashboard-stats" aria-label="Resumen de tu espacio">
      <button type="button" onClick={onTasksToday}><strong>{todayCount}</strong><span>{todayCount === 1 ? 'tarea para hoy' : 'tareas para hoy'}</span></button>
      <button type="button" onClick={onTasksTomorrow}><strong>{tomorrowCount}</strong><span>{tomorrowCount === 1 ? 'tarea mañana' : 'tareas mañana'}</span></button>
      <button type="button" onClick={() => onNavigate('goals')}><strong>{goalCount ? `${goalProgress}%` : '—'}</strong><span>metas compartidas</span></button>
      <button type="button" onClick={() => onNavigate('home')}><strong>{totalTasks ? `${completedTasks}/${totalTasks}` : '—'}</strong><span>tareas de la casa</span></button>
    </div>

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
