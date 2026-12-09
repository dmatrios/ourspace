"use client";
import { Calendar } from "@mantine/dates";
type Task = {
  id: string;
  title: string;
  due_on: string | null;
  due_time: string | null;
  space_id: string | null;
  status: "pending" | "in_progress" | "done";
};
const label = (date: string) =>
  new Intl.DateTimeFormat("es-PE", {
    dateStyle: "full",
    timeZone: "UTC",
  }).format(new Date(date + "T12:00:00Z"));
export default function TaskDayAgenda({
  tasks,
  day,
  onDay,
  onOpen,
  onCreate,
}: {
  tasks: Task[];
  day: string;
  onDay: (day: string) => void;
  onOpen: (id: string) => void;
  onCreate: (day: string) => void;
}) {
  const chosen = tasks
    .filter((task) => task.due_on === day)
    .sort(
      (a, b) =>
        (a.due_time ?? "99:99").localeCompare(b.due_time ?? "99:99") ||
        a.title.localeCompare(b.title, "es"),
    );
  return (
    <section className="task-day-agenda" aria-label="Agenda de tareas por día">
      <div className="task-calendar-card">
        <Calendar
          fullWidth
          maxLevel="month"
          date={day}
          onDateChange={onDay}
          ariaLabels={{
            nextMonth: "Mes siguiente",
            previousMonth: "Mes anterior",
          }}
          getDayProps={(date) => ({
            onClick: () => onDay(date),
            "aria-pressed": date === day,
            "aria-label":
              label(date) +
              ", " +
              tasks.filter((task) => task.due_on === date).length +
              " tareas",
            className: date === day ? "task-calendar-selected" : undefined,
          })}
          renderDay={(date) => {
            const count = tasks.filter((task) => task.due_on === date).length;
            return (
              <span className="task-calendar-number">
                {Number(date.slice(-2))}
                {count > 0 && <small>{count}</small>}
              </span>
            );
          }}
        />
        <p>
          Selecciona un día para ver todas sus tareas, incluidas las terminadas.
        </p>
      </div>
      <div className="task-day-detail" aria-live="polite">
        <div className="task-day-heading">
          <div>
            <h2>{label(day)}</h2>
            <p>
              {chosen.length}{" "}
              {chosen.length === 1 ? "tarea programada" : "tareas programadas"}
            </p>
          </div>
          <button type="button" onClick={() => onCreate(day)}>
            + Agendar
          </button>
        </div>
        {chosen.length === 0 ? (
          <p className="lav-empty">
            No hay tareas para este día. Puedes agregar la primera.
          </p>
        ) : (
          <ol className="task-day-list">
            {chosen.map((task) => (
              <li key={task.id}>
                <time>{task.due_time?.slice(0, 5) ?? "Sin hora"}</time>
                <button type="button" onClick={() => onOpen(task.id)}>
                  <strong>{task.title}</strong>
                  <small>
                    {task.space_id ? "Pareja" : "Personal"} ·{" "}
                    {task.status === "done"
                      ? "Hecha"
                      : task.status === "in_progress"
                        ? "En curso"
                        : "Pendiente"}
                  </small>
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
