'use client';
import './styles/hubs.css';

import { LavenderIcon } from './lavender-ui';

type Navigate = (destination: string) => void;

function HubLink({ icon, title, detail, onClick }: { icon: Parameters<typeof LavenderIcon>[0]['name']; title: string; detail?: string; onClick: () => void }) {
  return <button type="button" className="lav-hub-link" onClick={onClick}><LavenderIcon name={icon} /><span><strong>{title}</strong>{detail && <small>{detail}</small>}</span><LavenderIcon name="chevron" size={18} /></button>;
}

export function MoreHub({ onNavigate }: { onNavigate: Navigate }) {
  return <div className="lav-hub lav-more-hub"><h1>Más</h1>
    <h2 className="lav-section-title">Organización</h2><div className="lav-hub-links">
      <HubLink icon="calendar" title="Mi planificador" detail="Organiza tu mes, semana y día" onClick={() => onNavigate('planner')} />
      <HubLink icon="tasks" title="Mis tareas" onClick={() => onNavigate('tasks')} />
      <HubLink icon="calendar" title="Mi agenda" detail="Actividades por día y hora" onClick={() => onNavigate('taskAgenda')} />
      <HubLink icon="calendar" title="Agendar" onClick={() => onNavigate('taskNew')} />
      <HubLink icon="calendar" title="Calendario de reparto" detail="Turnos previstos y jornadas reales" onClick={() => onNavigate('courierAgenda')} />
      <HubLink icon="calendar" title="Google Calendar" onClick={() => onNavigate('calendar')} />
      <HubLink icon="sparkles" title="Recordatorios" onClick={() => onNavigate('reminders')} />
    </div>
    <h2 className="lav-section-title">Personal</h2><div className="lav-hub-links">
      <HubLink icon="wallet" title="Mis finanzas" detail="Planes, gastos y presupuestos" onClick={() => onNavigate('financePlanning')} />
      <HubLink icon="goal" title="Cuánto necesito generar" detail="Tu objetivo mensual y horas estimadas" onClick={() => onNavigate('incomeTarget')} />
      <HubLink icon="goal" title="Deudas y fondos" detail="Cuotas y apartados" onClick={() => onNavigate('debtsFunds')} />
      <HubLink icon="goal" title="Metas" onClick={() => onNavigate('goals')} />
      <HubLink icon="wallet" title="Mis compras" onClick={() => onNavigate('shopping')} />
      <HubLink icon="calendar" title="Calendario del ciclo" onClick={() => onNavigate('cycle')} />
      <HubLink icon="wallet" title="Mi cuenta" onClick={() => onNavigate('account')} />
      <HubLink icon="sparkles" title="Apariencia" detail="Colores de la app" onClick={() => onNavigate('appearance')} />
    </div>
  </div>;
}
