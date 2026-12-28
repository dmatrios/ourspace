'use client';

import { useEffect, useRef, useState } from 'react';
import type { DashboardQuickAction } from './home-dashboard';
import type { HomeScope } from './home-data';
import type { MainTab } from './lavender-ui';
import type { Scope } from './movement-data';
import type { SheetRequest } from './movement-sheet';
import { mainDestination, navigation, type WorkspaceTab } from './workspace-routes';
import type { WorkspaceTaskState } from './workspace-task-state';

export function useWorkspaceNavigation({ setSelectedTaskId, prepareTask }: WorkspaceTaskState) {
  const [goalId, setGoalId] = useState<string>();
  const [goalOrigin, setGoalOrigin] = useState<WorkspaceTab>('couple');
  const [tab, setTab] = useState<WorkspaceTab>('overview');
  const [homeScope, setHomeScope] = useState<HomeScope>('all');
  const [budgetShortcut, setBudgetShortcut] = useState<'new' | 'list' | null>(null);
  const [budgetScope, setBudgetScope] = useState<'personal' | 'shared'>('personal');
  const [mainTab, setMainTab] = useState<MainTab>('overview');
  const [movementScope, setMovementScope] = useState<Scope>('all');
  const [movementMonth, setMovementMonth] = useState<string>();
  const [taskScopeFilter, setTaskScopeFilter] = useState<'all' | 'shared'>('all');
  const [quickAction, setQuickAction] = useState<DashboardQuickAction | null>(null);
  const [sheet, setSheet] = useState<SheetRequest | null>(null);
  const [openReports, setOpenReports] = useState(false);
  const currentUrl = useRef('');

  useEffect(() => {
    const restoreScreen = () => {
      if (currentUrl.current === window.location.href) return;
      currentUrl.current = window.location.href;
      const params = new URLSearchParams(window.location.search);
      const requested = params.get('view');
      const restored = navigation.find((item) => item.tab === requested)?.tab ?? 'overview';
      const scope = params.get('scope');
      const origin = params.get('from');
      setBudgetShortcut(null);
      setTab(restored);
      setMainTab(mainDestination(restored, origin));
      setSelectedTaskId(null);
      setSheet(null);
      setOpenReports(false);
      setMovementScope(scope === 'shared' || scope === 'work' || scope === 'personal' ? scope : 'all');
      setMovementMonth(undefined);
      setTaskScopeFilter(scope === 'shared' ? 'shared' : 'all');
      setQuickAction(null);
    };
    restoreScreen();
    window.addEventListener('popstate', restoreScreen);
    return () => window.removeEventListener('popstate', restoreScreen);
  }, [setSelectedTaskId]);
  function navigate(destination: WorkspaceTab, action: DashboardQuickAction | null = null, scope?: Scope) {
    if (destination !== 'goals') setGoalId(undefined);
    else if (tab !== 'goals') setGoalOrigin(tab);
    if (destination === 'tasks' || destination === 'taskNew') setSelectedTaskId(null);
    if (destination === 'tasks' || destination === 'planner') setTaskScopeFilter(scope === 'shared' ? 'shared' : 'all');
    if (destination === 'movements' || destination === 'movementHistory') setMovementScope(scope ?? 'all');
    else setMovementMonth(undefined);
    if (destination === 'courier' && scope === 'work') setMovementScope('work');
    const origin = scope === 'shared' && mainTab === 'couple' ? 'couple'
      : mainTab === 'planner' && (destination === 'tasks' || destination === 'taskNew' || destination === 'courierAgenda') ? 'planner'
      : destination === 'courier' && scope === 'work' && mainTab === 'movements' ? 'movements'
      : destination === 'shopping' && mainTab === 'couple' ? 'couple' : null;
    const parent = mainDestination(destination, origin);
    setMainTab(parent);
    setOpenReports(false);
    setSheet(destination === 'movements' && (action === 'expense' || action === 'income')
      ? { kind: action, scope: scope && scope !== 'all' ? scope : 'personal' } : null);
    setQuickAction(action);
    const url = new URL(window.location.href);
    if (destination === 'overview') url.searchParams.delete('view');
    else url.searchParams.set('view', destination);
    if (scope) url.searchParams.set('scope', scope);
    else url.searchParams.delete('scope');
    if (origin && parent === origin) url.searchParams.set('from', origin);
    else url.searchParams.delete('from');
    const next = `${url.pathname}${url.search}${url.hash}`;
    if (window.history.state?.osSheet) window.history.replaceState(null, '', next);
    else if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
      window.history.pushState(null, '', next);
    }
    currentUrl.current = window.location.href;
    if (destination !== 'financePlanning') setBudgetShortcut(null);
    setTab(destination);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }
  function changeMovementScope(scope: Scope) {
    if (tab === 'expenses') {
      navigate('movementHistory', null, scope);
      return;
    }
    setMovementScope(scope);
    const url = new URL(window.location.href);
    url.searchParams.set('scope', scope);
    window.history.replaceState(null, '', url);
    currentUrl.current = window.location.href;
  }

  function openQuickAction(action: DashboardQuickAction) {
    if (action === 'expense' || action === 'income') {
      setSheet({ kind: action, scope: homeScope === 'shared' ? 'shared' : 'personal' });
      return;
    }
    const destination: Record<DashboardQuickAction, WorkspaceTab> = {
      task: 'taskNew', expense: 'movements', income: 'movements', goal: 'goals',
      craving: 'lists', wish: 'wishes', reminder: 'reminders',
    };
    if (action === 'task') prepareTask(tab === 'overview' && homeScope === 'shared');
    navigate(destination[action], action);
  }
  function openHubDestination(destination: string) {
    if (destination === 'taskAgenda') { navigate('planner'); return; }
    if (destination === 'coupleTasks') { navigate('planner', null, 'shared'); return; }
    if (destination === 'coupleMovements') { navigate('movementHistory', null, 'shared'); return; }
    navigate(destination as WorkspaceTab);
  }

  return {
    tab, mainTab, goalId, setGoalId, goalOrigin, homeScope, setHomeScope, budgetShortcut, setBudgetShortcut,
    budgetScope, setBudgetScope, movementScope, changeMovementScope, movementMonth, setMovementMonth, taskScopeFilter,
    quickAction, sheet, setSheet, openReports, setOpenReports, navigate, openQuickAction, openHubDestination,
  };
}
