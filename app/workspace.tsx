'use client';
import './styles/google-calendar.css';
import './styles/story.css';

import dynamic from 'next/dynamic';
import { AgendaLoading } from './agenda-board';
import { LoadingState, LoadError } from './load-state';
import AppToast from './app-toast';
import { useState } from 'react';
import CoupleOnboarding from './couple-onboarding';
import CoupleChat from './couple-chat';
import LavenderHome from './lavender-home';
import { MoreHub } from './lavender-hubs';
import { CoupleHub } from './couple-hub';
import houseStyles from './house.module.css';
import Appearance from './appearance';
import { WorkspaceHeader, WorkspaceDock } from './workspace-navigation';
import { GlassSkeleton } from './design/components';
import GoogleCalendar from './google-calendar';
import SharedGoals from './shared-goals';
import { useWorkspaceData, type WorkspaceSession } from './workspace-data';
import { useWorkspaceNavigation } from './use-workspace-navigation';
import { useWorkspaceTasks } from './workspace-task-state';
import { WorkspaceTasks } from './workspace-tasks';
import { WorkspaceHouse } from './workspace-house';

const Expenses = dynamic(() => import('./expenses'), { ssr: false, loading: () => <GlassSkeleton label="Cargando movimientos" rows={[[44, 100], [50, 100], [65, 48, 48], [45, 100], [56, 12, 50, 25]]} /> });
const MovementSheet = dynamic(() => import('./movement-sheet'), { ssr: false });
const CycleCalendar = dynamic(() => import('./cycle-calendar'), { ssr: false, loading: () => <LoadingState /> });
const CoupleLists = dynamic(() => import('./couple-lists'), { ssr: false, loading: () => <LoadingState /> });
const Reminders = dynamic(() => import('./reminders'), { ssr: false, loading: () => <LoadingState /> });
const CourierWork = dynamic(() => import('./courier-work'), { ssr: false, loading: () => <GlassSkeleton label="Cargando Reparto" rows={[[42, 38, 25], [48, 100], [36, 65], [55, 50, 50], [115, 100]]} /> });
const Shopping = dynamic(() => import('./shopping'), { ssr: false, loading: () => <LoadingState label="Cargando compras…" /> });
const Planner = dynamic(() => import('./planner'), { ssr: false, loading: () => <AgendaLoading /> });
const FinancePlanning = dynamic(() => import('./finance-planning'), { ssr: false, loading: () => <LoadingState label="Cargando tus finanzas…" /> });
const IncomeTarget = dynamic(() => import('./income-target'), { ssr: false, loading: () => <LoadingState label="Preparando tu plan…" /> });
const DebtsAndFunds = dynamic(() => import('./debts-and-funds'), { ssr: false, loading: () => <LoadingState label="Cargando deudas y fondos…" /> });
const AccountSettings = dynamic(() => import('./account-settings'), { ssr: false, loading: () => <LoadingState /> });

export default function Workspace({ client, userId, email, onSignOut }: WorkspaceSession) {
  const data = useWorkspaceData({ client, userId });
  const { space, tasks, goals, sharedGoals, canEditHome, canEditCoupleProfile, onboarding, onboardingError,
    avatarReadError, goalReadError, loaded, readError, setReadError, retrying, setRetrying, busy, message,
    setMessage, refresh, refreshAvatar, saveAgendaTask, changeTaskStatus } = data;
  const controller = useWorkspaceTasks(data);
  const { today, todayTasks, setTaskView } = controller;
  const { tab, mainTab, goalId, setGoalId, goalOrigin, homeScope, setHomeScope, budgetShortcut, setBudgetShortcut,
    budgetScope, setBudgetScope, movementScope, setMovementScope, movementMonth, setMovementMonth, taskScopeFilter,
    quickAction, sheet, setSheet, openReports, setOpenReports, navigate, openQuickAction, openHubDestination,
  } = useWorkspaceNavigation(controller);
  const [financeRevision, setFinanceRevision] = useState(0);
  const sharedSpaceId = canEditHome ? space?.id ?? null : null;

  return (
    <>
      <WorkspaceHeader tab={tab} mainTab={mainTab} client={client} userId={userId}
        pairedSpaceId={space?.state === 'paired' ? space.id : null} onSignOut={onSignOut} navigate={navigate} />
      {message && <AppToast message={message} setMessage={setMessage} />}
      {sheet && loaded && <MovementSheet key={sharedSpaceId ?? 'personal'} request={sheet}
        client={client} userId={userId} spaceId={sharedSpaceId} today={today}
        onClose={() => setSheet(null)} onSaved={notice => {
          setMessage(notice);
          setFinanceRevision(value => value + 1);
        }} onReports={() => { navigate('courier', null, 'work'); setOpenReports(true); }} />}
      {readError && <LoadError busy={retrying} onRetry={() => { setRetrying(true); void refresh().catch(() => setReadError(true)).finally(() => setRetrying(false)); }} />}
      {avatarReadError && <p role="status" className="notice">No se pudo cargar la personalización del avatar. Puedes reintentar al volver a abrir esta pantalla.</p>}
      <Reminders key={quickAction === 'reminder' ? 'quick-new' : 'normal'} client={client} userId={userId}
        visible={tab === 'reminders'} quickNew={quickAction === 'reminder'} />
      {tab === 'account' ? <AccountSettings client={client} email={email} />
        : tab === 'reminders' || tab === 'calendar' ? null
        : !loaded ? (!readError && (tab === 'overview' ? <GlassSkeleton label="Cargando Inicio" rows={[[36, 65], [20, 50], [50, 100], [25, 50], [38, 65], [60, 50, 50], [28, 55], [78, 33, 33, 33], [78, 33, 33, 33], [120, 100]]} /> : <LoadingState />)) : tab === 'overview' ? (
        <LavenderHome key={sharedSpaceId ?? 'personal'} client={client} userId={userId} spaceId={sharedSpaceId}
          name={onboarding?.introductions.find(item => item.is_mine)?.display_name ?? ''}
          today={today} financeRevision={financeRevision} tasks={todayTasks} goals={goals} busy={busy} scope={homeScope} onScope={setHomeScope}
          onGoal={id => { setGoalId(id); navigate('goals'); }}
          onOpen={(target, shared, month) => {
            if (target === 'movementHistory') setMovementMonth(month);
            if (target === 'tasks') setTaskView('today');
            if (target === 'financePlanning') {
              setBudgetShortcut('list');
              setBudgetScope(shared ? 'shared' : 'personal');
            }
            navigate(target, null, shared ? 'shared' : target === 'movementHistory' ? homeScope : undefined);
          }}
          onAction={action => {
            if (action === 'budget') {
              setBudgetShortcut('new');
              setBudgetScope(homeScope === 'shared' ? 'shared' : 'personal');
              navigate('financePlanning');
            } else openQuickAction(action);
          }}
          onTask={item => {
            const task = tasks.find(row => row.id === item.id);
            if (task && (!task.space_id || canEditHome)) changeTaskStatus(task, task.completed ? 'pending' : 'done');
          }} />
      ) : tab === 'couple' ? (
        <CoupleHub key={space?.id ?? 'personal'} state={space?.state ?? null} spaceId={space?.id ?? null}
          data={onboarding} goals={sharedGoals} pending={homeTasks.length - completed}
          onGoal={id => { setGoalId(id); navigate('goals'); }}
          client={client} userId={userId} today={today} revision={financeRevision} onNavigate={openHubDestination} />
      ) : tab === 'more' ? (
        <MoreHub onNavigate={openHubDestination} />
      ) : tab === 'appearance' ? (
        <Appearance />
      ) : tab === 'shopping' ? (
        <Shopping client={client} userId={userId} spaceId={space?.id ?? null} canShare={canEditHome}
          initialScope={mainTab === 'couple' ? 'shared' : 'personal'} />
      ) : tab === 'planner' ? (
        <Planner client={client} userId={userId} spaceId={space?.id ?? null} canShare={canEditHome} tasks={tasks}
          initialScope={taskScopeFilter} onTaskSave={saveAgendaTask}
          onToggle={id => {
            const task = tasks.find(item => item.id === id);
            if (task && (!task.space_id || canEditHome) && !busy) changeTaskStatus(task, task.completed ? 'pending' : 'done');
          }}
          onNavigate={destination => navigate(destination, null, taskScopeFilter === 'shared' ? 'shared' : undefined)}
          onOpenWork={(section) => navigate(section === 'agenda' ? 'courierAgenda' : 'courier', null, 'work')} />
      ) : tab === 'financePlanning' ? (
        <FinancePlanning revision={financeRevision} initialBudgets={Boolean(budgetShortcut)} newBudget={budgetShortcut === 'new'} initialScope={budgetScope} client={client} userId={userId} spaceId={space?.id ?? null} canShare={canEditHome}
          onNewMovement={(scope, kind) => {
            setSheet({ kind, scope });
          }} onWorkReports={() => { navigate('courier', null, 'work'); setOpenReports(true); }} onIncomeTarget={() => navigate('incomeTarget')} />
      ) : tab === 'incomeTarget' ? (
        <IncomeTarget client={client} userId={userId} spaceId={space?.id ?? null} canShare={canEditHome}
          onPlans={() => navigate('financePlanning')} onDebts={() => navigate('debtsFunds')} />
      ) : tab === 'debtsFunds' ? (
        <DebtsAndFunds revision={financeRevision} client={client} userId={userId} spaceId={space?.id ?? null} canShare={canEditHome}
          onNewExpense={scope => setSheet({ kind: 'expense', scope })} />
      ) : tab === 'movements' || tab === 'movementHistory' || tab === 'expenses' ? (
        <Expenses key={sharedSpaceId ?? 'personal'} client={client} userId={userId} spaceId={sharedSpaceId}
          today={today} initialMonth={movementMonth} scope={tab === 'expenses' ? 'personal' : movementScope} revision={financeRevision}
          onScope={scope => {
            if (tab === 'expenses') navigate('movementHistory', null, scope);
            else {
              setMovementScope(scope);
              const url = new URL(window.location.href);
              url.searchParams.set('scope', scope);
              window.history.replaceState(null, '', url);
              currentUrl.current = window.location.href;
            }
          }}
          onSheet={setSheet} onBack={() => navigate(mainTab === 'couple' ? 'couple' : 'overview')}
          onTools={tool => {
            if (tool === 'financePlanning') {
              setBudgetScope(movementScope === 'shared' ? 'shared' : 'personal');
              setBudgetShortcut('list');
            }
            navigate(tool, null, tool === 'courier' ? 'work' : undefined);
          }} />
      ) : tab === 'home' || tab === 'avatar' || tab === 'decor' ? (
        <WorkspaceHouse data={data} tab={tab} navigate={navigate} openTasks={() => openHubDestination('coupleTasks')} />
      ) : tab === 'story' ? (
        <section className={`story-screen ${houseStyles.screen}`}>
          {onboardingError && <p role="status" className="notice">No se pudo cargar su historia. Revisa la conexión.</p>}
          {space && onboarding ? <CoupleOnboarding key={space.id} data={onboarding} paired={space.state === 'paired'}
            canEdit={canEditCoupleProfile} onSave={async (values) => {
              const { data, error } = await client.rpc('save_couple_onboarding', { space_key: space.id, ...values });
              if (error) throw error;
              await refresh();
              return data;
            }} /> : <div className="panel"><p>{space
              ? 'No se pudo cargar la presentación. Revisa la conexión.' : 'Crea tu espacio para empezar tu presentación.'}</p>
            <button type="button" onClick={() => navigate('home')}>Ir a Casa</button></div>}
        </section>
      ) : tab === 'goals' ? (
        <SharedGoals client={client} userId={userId} spaceId={space?.id ?? null} canEdit={canEditHome}
          initialId={goalId} onBack={() => navigate(goalOrigin)}
          names={[onboarding?.introductions.find(person => person.is_mine)?.display_name ?? '',
            onboarding?.introductions.find(person => !person.is_mine)?.display_name ?? '']}
          startNew={quickAction === 'goal'}
          goals={goals} readError={goalReadError} onSaved={refresh} />
      ) : tab === 'chat' ? (
        <CoupleChat client={client} userId={userId} spaceId={space?.id ?? null} state={space?.state ?? null}
          partnerName={onboarding?.introductions.find((intro) => !intro.is_mine)?.display_name ?? 'Tu pareja'} />
      ) : tab === 'tasks' || tab === 'taskNew' ? (
        <WorkspaceTasks data={data} controller={controller} tab={tab} taskScopeFilter={taskScopeFilter} navigate={navigate} />
      ) : tab === 'cycle' ? (
        <CycleCalendar client={client} userId={userId} />
      ) : tab === 'lists' || tab === 'wishes' ? (
        <CoupleLists client={client} userId={userId} spaceId={space?.id ?? null} canEdit={canEditHome}
          startNew={quickAction === 'craving' || quickAction === 'wish'}
          view={tab === 'wishes' ? 'wishes' : 'cravings'} onViewChange={(view) => navigate(view === 'wishes' ? 'wishes' : 'lists')} />
      ) : tab === 'courier' || tab === 'courierAgenda' ? (
        <CourierWork key={tab === 'courierAgenda' ? 'courier-agenda' : openReports ? 'courier-reports' : 'courier-work'}
          onReturn={mainTab === 'movements' ? () => navigate('movementHistory', null, 'work') :
            mainTab === 'planner' ? () => navigate('planner') : undefined}
          initialSection={tab === 'courierAgenda' ? 'agenda' : openReports ? 'reportes' : quickAction === 'income' || quickAction === 'expense' ? 'finanzas' : 'jornadas'}
          initialFinanceEntry={quickAction === 'expense' ? 'expenses' : 'earnings'}
          client={client} userId={userId} paired={space?.state === 'paired'} onRoleChange={refreshAvatar} />
      ) : null}
      <section className="panel calendar-panel" hidden={tab !== 'calendar' || !loaded}>
        <h1>Google Calendar</h1>
        <nav className="section-tabs" aria-label="Secciones de tareas">
          <button type="button" className="secondary" onClick={() => navigate('planner')}>Volver a Agenda</button>
          <button type="button" className="secondary" onClick={() => navigate('tasks')}>Lista de tareas</button>
          <button type="button" className="secondary" onClick={() => navigate('taskNew')}>+ Nueva tarea</button>
        </nav>
        <GoogleCalendar userId={userId} tasks={tasks} dataReady={loaded && !readError} active={tab === 'calendar'} />
      </section>
      <WorkspaceDock tab={tab} mainTab={mainTab} navigate={navigate} />
    </>
  );
}
