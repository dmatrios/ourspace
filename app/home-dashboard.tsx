'use client';

import { AppInput, AppLabel } from './ui-fields';

import { useState, type FormEvent } from 'react';

type Destination = 'home' | 'tasks' | 'goals' | 'chat' | 'expenses' | 'courier' | 'cycle' | 'lists' | 'wishes' | 'reminders' | 'account';
type TodayTask = { id: string; title: string; status: 'pending' | 'in_progress' | 'done';
  priority: 'high' | 'medium' | 'low'; shared: boolean };
type GoalSummary = { id: string; title: string; description: string; current: number; target: number; unit: string; percent: number };

export default function HomeDashboard({ name, state, todayTasks, todayCount, tomorrowCount, completedTasks,
  totalTasks, goalCount, goalProgress, goals, onNavigate, onTasksToday, onTasksTomorrow, onAddTask, busy }: {
  name: string; state: 'waiting' | 'paired' | 'separated' | 'retained' | null;
  todayTasks: TodayTask[]; todayCount: number; tomorrowCount: number;
  completedTasks: number; totalTasks: number; goalCount: number; goalProgress: number; goals: GoalSummary[];
  onNavigate: (destination: Destination) => void; onTasksToday: () => void; onTasksTomorrow: () => void;
  onAddTask: (title: string) => Promise<boolean>; busy: boolean;
}) {
  const [taskTitle, setTaskTitle] = useState('');
  const [adding, setAdding] = useState(false);
  const paired = state === 'paired';
  const hasHome = paired || state === 'retained' || state === 'separated';
  const homeMessage = state === 'separated' ? 'Hay una decisión pendiente sobre tu casa y su historial.'
    : paired ? 'Su casa y sus planes están en un mismo lugar.'
      : state === 'retained' ? 'Tu casa y sus recuerdos siguen aquí.'
        : state === 'waiting' ? 'Tu espacio está listo para invitar a tu pareja.'
          : 'Crea tu espacio o únete con el código que te compartieron.';

  async function addTodayTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = taskTitle.trim();
    if (!title || adding || busy) return;
    setAdding(true);
    try { if (await onAddTask(title)) setTaskTitle(''); }
    finally { setAdding(false); }
  }

  return <section className="panel dashboard" aria-labelledby="dashboard-title">
    <div className="dashboard-hero">
      <div>
        <span className="dashboard-eyebrow">OUR SPACE · TU INICIO</span>
        <h1 id="dashboard-title">{name ? `Hola, ${name}` : 'Bienvenido a tu espacio'}</h1>
        <p>{homeMessage}</p>
      </div>
      <div className="dashboard-actions">
        <button type="button" onClick={() => onNavigate('home')}>{hasHome ? 'Entrar a la casa' : 'Preparar mi casa'}</button>
        <button type="button" className="secondary" onClick={onTasksToday}>Ver mis tareas de hoy</button>
      </div>
    </div>

    <form className="dashboard-quick-task" onSubmit={(event) => void addTodayTask(event)}>
      <AppLabel>Apunta una tarea para hoy<AppInput value={taskTitle} maxLength={160} required
        onChange={(event) => setTaskTitle(event.currentTarget.value)} placeholder="¿Qué tienes que hacer?" /></AppLabel>
      <button disabled={busy || adding || !taskTitle.trim()}>{adding ? 'Guardando…' : 'Añadir'}</button>
    </form>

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
          <span>{task.title}{task.status === 'in_progress' && <em className="dashboard-task-progress">En curso</em>}</span>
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
            <progress value={goal.percent} max={100} aria-label={`Avance de ${goal.title}`} />
            <small>{goal.current.toLocaleString('es-PE')} de {goal.target.toLocaleString('es-PE')} {goal.unit}</small>
            {goal.description && <p>{goal.description}</p>}
          </li>)}</ul>
          {goalCount > 3 && <p>{goalCount - 3} {goalCount - 3 === 1 ? 'meta más' : 'metas más'} en seguimiento.</p>}
        </> : <p>{state === 'separated' ? 'Conserva la casa para consultar y continuar sus metas.'
          : hasHome ? 'Todavía no tienen metas con seguimiento. Pueden crear la primera en Metas.'
            : 'Vincúlense para seguir sus metas en común.'}</p>}
      </section>
    </div>

    <section className="dashboard-tools" aria-labelledby="dashboard-tools-title">
      <h2 id="dashboard-tools-title">Más para ustedes</h2>
      <div>
        <button type="button" className="secondary" onClick={() => onNavigate('chat')}><strong>Chat</strong><span>{paired ? 'Conversen aquí' : 'Al vincularse'}</span></button>
        <button type="button" className="secondary" onClick={() => onNavigate('expenses')}><strong>Gastos</strong><span>Personales y en pareja</span></button>
        <button type="button" className="secondary" onClick={() => onNavigate('courier')}><strong>Reparto</strong><span>Jornadas y ganancias</span></button>
        <button type="button" className="secondary" onClick={() => onNavigate('cycle')}><strong>Mi calendario</strong><span>Fechas privadas</span></button>
        <button type="button" className="secondary" onClick={() => onNavigate('lists')}><strong>Antojos</strong><span>Comida y postres</span></button>
        <button type="button" className="secondary" onClick={() => onNavigate('wishes')}><strong>Wishlist</strong><span>Cosas que desean</span></button>
        <button type="button" className="secondary" onClick={() => onNavigate('reminders')}><strong>Recordatorios</strong><span>Hábitos y avisos</span></button>
        <button type="button" className="secondary" onClick={() => onNavigate('account')}><strong>Mi cuenta</strong><span>Acceso y preferencias</span></button>
      </div>
    </section>
  </section>;
}
