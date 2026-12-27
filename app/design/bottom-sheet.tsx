'use client';

import { Drawer } from '@mantine/core';
import { useReducedMotion } from '@mantine/hooks';
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import styles from './bottom-sheet.module.css';

type SheetProps = {
  title: string;
  children: ReactNode;
  onClose: () => void;
  busy?: boolean;
  closing?: boolean;
};

/** Mount only while open. Back dismisses the sheet without changing the current view. */
export function BottomSheet({ title, onClose, children, busy = false, closing = false }: SheetProps) {
  const id = useId();
  const reducedMotion = useReducedMotion();
  const [opened, setOpened] = useState(false);
  const saving = useRef(busy);
  useLayoutEffect(() => { saving.current = busy; }, [busy]);
  useEffect(() => {
    if (closing && window.history.state?.osSheet === id) window.history.back();
    const frame = window.requestAnimationFrame(() => setOpened(!closing));
    return () => window.cancelAnimationFrame(frame);
  }, [closing, id]);
  const close = useRef(onClose);
  useLayoutEffect(() => {
    const trigger = document.activeElement;
    return () => {
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);
  useLayoutEffect(() => { close.current = onClose; }, [onClose]);
  useLayoutEffect(() => {
    const state = window.history.state;
    if (state?.osSheet !== id) window.history.pushState({ ...state, osSheet: id }, '');
    const onBack = () => {
      if (saving.current) window.history.pushState({ ...window.history.state, osSheet: id }, '');
      else setOpened(false);
    };
    window.addEventListener('popstate', onBack);
    return () => window.removeEventListener('popstate', onBack);
  }, [id]);

  function dismiss() {
    if (!opened || busy) return;
    setOpened(false);
    if (window.history.state?.osSheet === id) window.history.back();
  }

  return <Drawer opened={opened} position="bottom" size="auto" onClose={dismiss}
    title={title} closeButtonProps={{ 'aria-label': 'Cerrar', disabled: busy }}
    closeOnEscape={!busy} closeOnClickOutside={!busy}
    returnFocus={false} trapFocus lockScroll
    overlayProps={{ color: 'var(--os-overlay)', backgroundOpacity: 1 }}
    transitionProps={{ duration: reducedMotion ? 0 : 180 }}
    onExitTransitionEnd={() => close.current()}
    classNames={{ inner: styles.inner, content: styles.content, header: styles.header,
      title: styles.title, close: styles.close, body: styles.body }}>
    {children}
  </Drawer>;
}
