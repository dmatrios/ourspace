"use client";
import { GlassButton, GlassCard } from "./design/components";
export function LoadingState({
  label = "Cargando tu espacio…",
}: {
  label?: string;
}) {
  return (
    <GlassCard className="app-loading" role="status" aria-busy="true">
      <span className="visually-hidden">{label}</span>
      <div className="lav-skeleton app-loading-heading" aria-hidden="true" />
      <div className="lav-skeleton" aria-hidden="true" />
      <div className="lav-skeleton" aria-hidden="true" />
    </GlassCard>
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
    <GlassCard className="app-load-error" role="alert">
      <p>
        {children ??
          "No pudimos actualizar los datos. Tus registros siguen guardados."}
      </p>
      <GlassButton
        variant="secondary"
        disabled={busy}
        onClick={onRetry}
      >
        {busy ? "Reintentando…" : "Reintentar"}
      </GlassButton>
    </GlassCard>
  );
}
