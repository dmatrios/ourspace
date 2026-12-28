'use client';

import { useMemo, useState } from 'react';
import type { WorkspaceData } from './workspace-data';
import { limaDate, followingDate, type TaskView, type TaskPriority, type TaskStatus } from './workspace-task-model';

const priorityOrder: Record<TaskPriority, number> = { high: 0, medium: 1, low: 2 };
const statusOrder: Record<TaskStatus, number> = { in_progress: 0, pending: 1, done: 2 };

export function useWorkspaceTasks(data: WorkspaceData) {
  const { tasks } = data;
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
  const orderedTasks = useMemo(() => [...tasks].sort((a, b) => statusOrder[a.status] - statusOrder[b.status]
    || priorityOrder[a.priority] - priorityOrder[b.priority]
    || (a.due_on ?? '9999-12-31').localeCompare(b.due_on ?? '9999-12-31')
    || (a.due_time ?? '99:99').localeCompare(b.due_time ?? '99:99')
    || b.created_at.localeCompare(a.created_at)), [tasks]);
  const today = limaDate(new Date());
  const tomorrow = followingDate(today);
  const todayTasks = orderedTasks.filter(task => task.due_on === today ||
    (!task.completed && task.due_on && task.due_on < today) ||
    (task.completed_at && limaDate(new Date(task.completed_at)) === today))
    .sort((a, b) => Number(b.completed) - Number(a.completed))
    .map(task => ({ id: task.id, title: task.title, shared: task.space_id !== null, completed: task.completed }));

  function prepareTask(shared: boolean) {
    setTaskScope(shared ? 'home' : 'personal');
    setNewTaskDue(limaDate(new Date()));
    setNewTaskTime('');
    setNewTaskEndTime('');
    setNewTaskPriority('medium');
    setNewTaskStatus('pending');
  }

  return {
    today, tomorrow, todayTasks, orderedTasks, prepareTask, setSelectedTaskId, setTaskView, taskView,
    taskScope, setTaskScope, selectedDate, setSelectedDate, newTaskDue, setNewTaskDue, newTaskPriority, setNewTaskPriority,
    newTaskStatus, setNewTaskStatus, newTaskTime, setNewTaskTime, newTaskEndTime, setNewTaskEndTime,
    selectedTaskId, editingTaskPriority, setEditingTaskPriority,
  };
}


export type WorkspaceTaskState = ReturnType<typeof useWorkspaceTasks>;
