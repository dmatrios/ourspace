"use client";
import '../../styles/tasks.css';
import '../../styles/auth.css';
import { useState } from "react";
import Link from "next/link";
import {
  AppInput,
  AppLabel,
  AppDateInput,
  AppTimeInput,
  AppSelect,
  AppTable,
} from "../../ui-fields";
import TaskDayAgenda from "../../task-day-agenda";
import { LoadingState, LoadError } from "../../load-state";
import Appearance from "../../appearance";
import { confirmAction } from "../../confirm-action";
import { BottomSheet } from "../../design/bottom-sheet";
import { EmptyState, GlassAmount, GlassButton, GlassCard, GlassProgress, GlassRow, GlassSkeleton } from "../../design/components";
export default function UiPreview() {
  const [time, setTime] = useState("");
  const [status, setStatus] = useState("pending");
  const [day, setDay] = useState("2026-12-09");
  const [message, setMessage] = useState("");
  const [sheetOpen, setSheetOpen] = useState(false);
  return (
    <div className="shell lav-child">
      <header className="topbar">
        <Link href="/preview">← Inicio del preview</Link>
      </header>
      <main id="contenido" className="panel lav-child">
        <h1>Vista de componentes</h1>
        <p>
          Revisión visual. Estos controles no guardan registros ni consultan
          datos de una cuenta.
        </p>
        <GlassCard>
          <h2>Componentes compartidos</h2>
          <GlassRow label="Ingreso de ejemplo" value={<GlassAmount cents={12000} signed />} />
          <GlassProgress label="Progreso de ejemplo" value={60} />
          <GlassButton onClick={() => setSheetOpen(true)}>Abrir panel inferior</GlassButton>
          {sheetOpen && <BottomSheet title="Vista previa" onClose={() => setSheetOpen(false)}>
            <EmptyState>Sin registros para mostrar.</EmptyState>
          </BottomSheet>}
        </GlassCard>
        <form
          className="task-form"
          onSubmit={(event) => {
            event.preventDefault();
            setMessage("Formulario válido. Este preview no guarda tareas.");
          }}
        >
          <section className="task-plan-section">
            <h2>Qué y cuándo</h2>
            <AppLabel>
              ¿Qué vas a hacer?
              <AppInput name="title" required maxLength={160} />
            </AppLabel>
            <div className="task-plan-datetime">
              <AppLabel>
                Fecha
                <AppDateInput
                  value={day}
                  onChange={(value) => setDay(value ?? "2026-12-09")}
                  required
                />
              </AppLabel>
              <AppTimeInput
                label="Hora (opcional)"
                value={time}
                onChange={setTime}
                clearable
              />
            </div>
          </section>
          <section className="task-plan-section">
            <h2>Organización</h2>
            <div className="task-plan-fields">
              <AppSelect
                label="Importancia"
                name="priority"
                value="medium"
                options={[{ value: "medium", label: "Normal" }]}
                onValueChange={() => {}}
              />
              <AppSelect
                label="Estado"
                name="status"
                value={status}
                options={[
                  { value: "pending", label: "Pendiente" },
                  { value: "in_progress", label: "En curso" },
                  { value: "done", label: "Hecha" },
                ]}
                onValueChange={setStatus}
              />
              <AppSelect
                label="¿Quién la ve?"
                name="scope"
                value="personal"
                options={[{ value: "personal", label: "Personal" }]}
                onValueChange={() => {}}
              />
            </div>
          </section>
          <button>Validar formulario</button>
        </form>
        <section>
          <h2>Listas y acciones</h2>
          <div className="table-scroll">
            <AppTable className="data-table">
              <thead>
                <tr>
                  <th>Antojo</th>
                  <th>Tipo</th>
                  <th>Urgencia</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td data-label="Antojo">
                    Ejemplo visual con una descripción larga para revisar el
                    ajuste
                  </td>
                  <td data-label="Tipo">Comida</td>
                  <td data-label="Urgencia">Pronto</td>
                  <td data-label="Estado">Pendiente</td>
                  <td data-label="Acciones">
                    <button type="button" className="text-button">
                      Probado
                    </button>
                    <button
                      type="button"
                      className="text-button"
                      onClick={async () => {
                        setMessage(
                          (await confirmAction(
                            "Confirmación visual de prueba. No se eliminará ningún registro.",
                          ))
                            ? "Confirmado"
                            : "Cancelado",
                        );
                      }}
                    >
                      Quitar
                    </button>
                  </td>
                </tr>
              </tbody>
            </AppTable>
          </div>
        </section>
        <TaskDayAgenda
          tasks={[]}
          day={day}
          onDay={setDay}
          onOpen={() => {}}
          onCreate={(date) => {
            setDay(date);
            setMessage("Fecha elegida: " + date);
          }}
        />
        <section>
          <h2>Estados de carga y recuperación</h2>
          <GlassSkeleton label="Cargando movimientos" rows={[[24, 50, 20], [52, 12, 53, 24], [52, 12, 53, 24]]} />
          <LoadingState />
          <LoadError onRetry={() => setMessage("Reintento de ejemplo")} />
        </section>
        <Appearance />
        {message && <p role="status">{message}</p>}
      </main>
    </div>
  );
}
