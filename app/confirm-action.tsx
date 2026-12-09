"use client";
import { Modal } from "@mantine/core";
import { useEffect, useRef, useState, type ReactNode } from "react";
type Request = { message: string; resolve: (accepted: boolean) => void };
let handler: ((request: Request) => void) | null = null;
export function confirmAction(message: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (handler) handler({ message, resolve });
    else resolve(false);
  });
}
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<Request | null>(null);
  const current = useRef<Request | null>(null);
  useEffect(() => {
    handler = (next) => {
      if (current.current) {
        next.resolve(false);
        return;
      }
      current.current = next;
      setRequest(next);
    };
    return () => {
      current.current?.resolve(false);
      handler = null;
    };
  }, []);
  const finish = (accepted: boolean) => {
    const resolve = current.current?.resolve;
    current.current = null;
    setRequest(null);
    window.setTimeout(() => resolve?.(accepted), 0);
  };
  return (
    <>
      {children}
      <Modal
        opened={Boolean(request)}
        onClose={() => finish(false)}
        title="Confirma la acción"
        centered
        returnFocus
        trapFocus
      >
        <p>{request?.message}</p>
        <div className="app-confirm-actions">
          <button
            type="button"
            className="secondary"
            data-autofocus
            onClick={() => finish(false)}
          >
            Cancelar
          </button>
          <button type="button" onClick={() => finish(true)}>
            Confirmar
          </button>
        </div>
      </Modal>
    </>
  );
}
