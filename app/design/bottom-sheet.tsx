'use client';

import { Drawer } from '@mantine/core';
import { useReducedMotion } from '@mantine/hooks';
import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import styles from './bottom-sheet.module.css';

type SheetProps = {
  title: string;
  children: ReactNode;
  onClose: () => void;
  busy?: boolean;
};

/** Mount only while open. Back dismisses the sheet without changing the current view. */
export function BottomSheet({ title, onClose, children, busy = false }: SheetProps) {
  const id = useId();
  const reducedMotion = useReducedMotion();
  const close = useRef(onClose);
  useLayoutEffect(() => {
    const trigger = document.activeElement;
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => { close.current = onClose; }, [onClose]);
  useEffect(() => {
    const state = window.history.state;
    if (state?.osSheet !== id) window.history.pushState({ ...state, osSheet: id }, '');
    const onBack = () => close.current();
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, [id]);

  function dismiss() {
    if (window.history.state?.osSheet === id) window.history.back();
    else onClose();
  }

  return <Drawer opened position="bottom" size="auto" onClose={dismiss}
    title={title} closeButtonProps={{ 'aria-label': 'Cerrar', disabled: busy }}
    closeOnEscape={!busy} closeOnClickOutside={!busy}
    returnFocus={false} trapFocus lockScroll
    overlayProps={{ color: 'var(--os-overlay)', backgroundOpacity: 1 }}
    transitionProps={{ duration: reducedMotion ? 0 : 180 }}
    classNames={{ inner: styles.inner, content: styles.content, header: styles.header,
      title: styles.title, close: styles.close, body: styles.body }}>
    {children}
  </Drawer>;
}
