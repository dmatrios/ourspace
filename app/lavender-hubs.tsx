'use client';

import Image from 'next/image';
import { useState } from 'react';
import { LavenderIcon } from './lavender-ui';

type Navigate = (destination: string) => void;
type CoupleState = 'waiting' | 'paired' | 'retained' | 'separated' | null;

function HubLink({ icon, title, detail, onClick }: { icon: Parameters<typeof LavenderIcon>[0]['name']; title: string; detail?: string; onClick: () => void }) {
  return <button type="button" className="lav-hub-link" onClick={onClick}><LavenderIcon name={icon} /><span><strong>{title}</strong>{detail && <small>{detail}</small>}</span><LavenderIcon name="chevron" size={18} /></button>;
}

export function CoupleHub({ state, goalCount, onNavigate, onMissYou }: { state: CoupleState; goalCount: number; onNavigate: Navigate; onMissYou?: () => void }) {
  const [imageLoaded, setImageLoaded] = useState(false);
  const hasHome = state === 'paired' || state === 'retained' || state === 'separated';
  const canShare = state === 'paired' || state === 'retained';
  return <div className="lav-hub lav-couple-hub">
    <h1>Pareja</h1>
    <section className="lav-house-card" aria-label="Nuestra casa">
      <h2>{hasHome ? 'Nuestra casa' : 'Su casa'}</h2>
      {!imageLoaded && <div className="lav-skeleton house-image-loading" aria-label="Cargando vista de la casa" />}
      <Image src="/cabin-pixel.png" width={480} height={328} alt="Vista previa de la casa" unoptimized onLoad={() => setImageLoaded(true)} onError={() => setImageLoaded(true)} />
      <button type="button" onClick={() => onNavigate('home')}>{hasHome ? 'Entrar a la casa' : 'Ver la casa'} <LavenderIcon name="chevron" size={18} /></button>
    </section>
    {!hasHome && <p className="lav-inline-status">{state === 'waiting' ? 'Tu espacio está listo para invitar a tu pareja.' : 'Puedes crear tu espacio o unirte con un código. Tus apartados personales siguen disponibles.'}</p>}
    {state === 'separated' && <p className="lav-inline-status">Hay una decisión pendiente sobre la casa y sus recuerdos.</p>}
    <div className="lav-hub-pair"><HubLink icon="goal" title="Metas" detail={goalCount ? `${goalCount} en seguimiento` : 'Sus objetivos'} onClick={() => onNavigate('goals')} />
      <HubLink icon="list" title="Listas" detail="Antojos · Wishlist" onClick={() => onNavigate('lists')} /></div>
    <div className="lav-hub-links"><HubLink icon="wallet" title="Compras" detail="Planeen las compras quincenales o mensuales" onClick={() => onNavigate('shopping')} /></div>
    <h2 className="lav-section-title">Compartido</h2>
    <div className="lav-hub-links">
      <HubLink icon="tasks" title="Tareas" onClick={() => onNavigate('coupleTasks')} />
      <HubLink icon="wallet" title="Movimientos" onClick={() => onNavigate('coupleMovements')} />
      <HubLink icon="chat" title="Chat" onClick={() => onNavigate('chat')} />
      <HubLink icon="book" title="Su historia" onClick={() => onNavigate('story')} />
      <HubLink icon="heart" title="Te extraño" detail={!canShare ? 'Disponible al vincularse' : undefined} onClick={() => onMissYou ? onMissYou() : onNavigate('chat')} />
    </div>
  </div>;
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
      <HubLink icon="wallet" title="Mis compras" onClick={() => onNavigate('shopping')} />
      <HubLink icon="calendar" title="Calendario del ciclo" onClick={() => onNavigate('cycle')} />
      <HubLink icon="wallet" title="Mi cuenta" onClick={() => onNavigate('account')} />
      <HubLink icon="sparkles" title="Apariencia" detail="Colores de la app" onClick={() => onNavigate('appearance')} />
    </div>
  </div>;
}

export function WorkMovementsHub({ onNavigate }: { onNavigate: () => void }) {
  return <section className="lav-expenses">
    <div className="lav-page-heading"><h2>Reparto</h2><p>Consulta tus jornadas, cobros, gastos y reportes con sus propios períodos.</p></div>
    <button type="button" onClick={onNavigate}>Ver jornadas y reportes <LavenderIcon name="chevron" size={18} /></button>
  </section>;
}
