"use client";
export function LoadingState({
  label = "Cargando tu espacio…",
}: {
  label?: string;
}) {
  return (
    <div className="app-loading" role="status" aria-busy="true">
      <span className="visually-hidden">{label}</span>
      <div className="lav-skeleton app-loading-heading" aria-hidden="true" />
      <div className="lav-skeleton" aria-hidden="true" />
      <div className="lav-skeleton" aria-hidden="true" />
    </div>
  );
}
export function LoadError({
  onRetry,
  busy = false,
  children,
}: {
  onRetry: () => void;
  busy?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className="app-load-error" role="alert">
      <p>
        {children ??
          "No pudimos actualizar los datos. Tus registros siguen guardados."}
      </p>
      <button
        type="button"
        className="secondary"
        disabled={busy}
        onClick={onRetry}
      >
        {busy ? "Reintentando…" : "Reintentar"}
      </button>
    </div>
  );
}
