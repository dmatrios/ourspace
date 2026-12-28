'use client';
import './styles/tasks.css';

import { confirmAction } from './confirm-action';
import { AppDateInput, AppInput, AppLabel, AppTextarea, AppTimeInput, AppSelect } from './ui-fields';
import StatusBadge from './status-badge';
import { Menu } from '@mantine/core';
import type { FormEvent } from 'react';
import TaskDayAgenda from './task-day-agenda';
import type { WorkspaceTab } from './workspace-routes';
import type { WorkspaceData, Task } from './workspace-data';
import { limaDate, taskPriorityOptions, taskPriorityTone, taskStatuses, taskStatusTone,
  taskVisibilityOptions, type TaskPriority, type TaskStatus } from './workspace-task-model';

import type { WorkspaceTaskState } from './workspace-task-state';

type TaskScreenProps = {
  data: WorkspaceData;
  controller: WorkspaceTaskState;
  tab: 'tasks' | 'taskNew';
  taskScopeFilter: 'all' | 'shared';
  navigate: (tab: WorkspaceTab) => void;
};

export function WorkspaceTasks(props: TaskScreenProps) {
  const { data, controller, tab, taskScopeFilter, navigate } = props;
  const { tasks, space } = data;
  const { today, tomorrow, selectedDate, setSelectedDate, taskView, setTaskView, setNewTaskDue, setNewTaskTime,
    setNewTaskEndTime, setTaskScope, selectedTaskId, setSelectedTaskId, setEditingTaskPriority } = controller;
  const selectedTask = tasks.find(task => task.id === selectedTaskId);
  const todayCount = tasks.filter(task => !task.completed && task.due_on && task.due_on <= today).length;
  const tomorrowCount = tasks.filter(task => !task.completed && task.due_on === tomorrow).length;

  function openTask(task: Task) {
    setSelectedTaskId(task.id);
    setEditingTaskPriority(task.priority);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  return (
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
      {tab === 'taskNew' ? <TaskComposer {...props} />
        : selectedTask ? <TaskDetails {...props} selectedTask={selectedTask} />
        : taskView === 'calendar' ? <TaskDayAgenda
          tasks={tasks.filter(task => taskScopeFilter !== 'shared' || task.space_id === space?.id)}
          day={selectedDate} onDay={setSelectedDate} onOpen={id => {
            const task = tasks.find(item => item.id === id);
            if (task) openTask(task);
          }} onCreate={(day, time) => {
            setNewTaskDue(day);
            setNewTaskTime(time ?? '');
            setNewTaskEndTime('');
            setTaskScope(taskScopeFilter === 'shared' ? 'home' : 'personal');
            navigate('taskNew');
          }} />
        : <TaskList {...props} openTask={openTask} />}
    </section>
  );
}

function TaskComposer({ data, controller, navigate }: TaskScreenProps) {
  const { space, canEditHome, busy, act, setMessage, saveAgendaTask } = data;
  const { today, tomorrow, setTaskView, setSelectedDate, taskScope, setTaskScope, newTaskDue, setNewTaskDue,
    newTaskTime, setNewTaskTime, newTaskEndTime, setNewTaskEndTime, newTaskStatus, setNewTaskStatus,
    newTaskPriority, setNewTaskPriority } = controller;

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
      await saveAgendaTask({
        title, space_id: taskScope === 'home' && canEditHome ? space?.id ?? null : null,
        priority: newTaskPriority, status: newTaskStatus, due_on: dueOn || null,
        due_time: dueOn ? newTaskTime || null : null, end_time: dueOn ? newTaskEndTime || null : null, requirements: requirements || null,
      }, undefined, false);
      setNewTaskTime(''); setNewTaskEndTime(''); setNewTaskPriority('medium'); setNewTaskStatus('pending');
      setTaskView(!dueOn ? 'backlog' : newTaskTime ? 'calendar' : dueOn === today ? 'today' : dueOn === tomorrow ? 'tomorrow' : 'date');
      if (dueOn) setSelectedDate(dueOn);
      navigate('tasks');
      setMessage('Tarea guardada.');
    });
  }

  return (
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
              value: 'home', label: space?.state === 'retained' ? 'Casa conservada' : 'En pareja',
            }] : [taskVisibilityOptions[0]]}
            value={canEditHome && taskScope === 'home' ? 'home' : 'personal'} />
        </div>
        <details className="task-more"><summary>Qué hace falta (opcional)</summary>
          <AppTextarea name="requirements" maxLength={500} placeholder="Materiales, pasos o ayuda" rows={2} />
        </details>
      </section>
      <div className="task-plan-actions"><button disabled={busy}>Guardar tarea</button></div>
    </form>
  );
}

function TaskList({ data, controller, taskScopeFilter, openTask }: TaskScreenProps & { openTask: (task: Task) => void }) {
  const { tasks, space, busy, canEditHome, changeTaskStatus } = data;
  const { orderedTasks, taskView, today, tomorrow, selectedDate } = controller;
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
  const taskStatusCounts = {
    pending: tasks.filter((task) => task.status === 'pending').length,
    in_progress: tasks.filter((task) => task.status === 'in_progress').length,
    done: tasks.filter((task) => task.status === 'done').length,
  };
  const selectedDateLabel = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeZone: 'UTC' })
    .format(new Date(`${selectedDate}T00:00:00Z`));
  return <>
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
          <button type="button" className="task-open" onClick={() => openTask(task)}>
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
  </>;
}

function TaskDetails({ data, controller, selectedTask }: TaskScreenProps & { selectedTask: Task }) {
  const { client, act, busy, canEditHome, setMessage, changeTaskStatus } = data;
  const { setSelectedTaskId, editingTaskPriority, setEditingTaskPriority } = controller;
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

  return (
    <section className="task-detail" aria-labelledby="task-detail-title">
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
    </section>
  );
}
