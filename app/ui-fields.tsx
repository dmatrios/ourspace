'use client';

import { Checkbox, FileInput, Input, NumberInput, Popover, Table, Textarea, TextInput, type CheckboxProps, type FileInputProps, type TextareaProps, type TextInputProps } from '@mantine/core';
import { DateInput, DateTimePicker, type DateInputProps } from '@mantine/dates';
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from 'react';

export function AppLabel({ children, ...props }: ComponentProps<'label'>) {
  return <Input.Label {...props}>{children}</Input.Label>;
}

export function AppInput(props: TextInputProps) {
  return <TextInput {...props} />;
}

export function AppCheckbox(props: CheckboxProps) {
  return <Checkbox {...props} />;
}

export function AppFileInput(props: FileInputProps) {
  return <FileInput placeholder="Elige una imagen" {...props} />;
}

export function AppTextarea(props: TextareaProps) {
  return <Textarea autosize minRows={2} {...props} />;
}

export function AppDateInput(props: DateInputProps) {
  return <DateInput valueFormat="DD/MM/YYYY" placeholder="dd/mm/aaaa" clearable={!props.required}
    {...props} />;
}

type AppDateTimeInputProps = {
  name?: string;
  value?: string;
  defaultValue?: string;
  required?: boolean;
  onValueChange?: (value: string) => void;
};

export function AppDateTimeInput({ name, value, defaultValue = '', required, onValueChange }: AppDateTimeInputProps) {
  const [internal, setInternal] = useState(defaultValue);
  const container = useRef<HTMLDivElement>(null);
  const current = value ?? internal;
  useEffect(() => {
    const form = container.current?.closest('form');
    const reset = () => setInternal(defaultValue);
    form?.addEventListener('reset', reset);
    return () => form?.removeEventListener('reset', reset);
  }, [defaultValue]);
  return <div ref={container} className="app-date-time">
    <DateTimePicker value={current ? current.replace('T', ' ') : null} onChange={(next) => {
      const normalized = next ? next.slice(0, 16).replace(' ', 'T') : '';
      setInternal(normalized);
      onValueChange?.(normalized);
    }} valueFormat="DD/MM/YYYY HH:mm" placeholder="Fecha y hora" required={required} withSeconds={false} />
    {name && <input type="hidden" name={name} value={current} />}
  </div>;
}

type AppTimeInputProps = {
  label: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  clearable?: boolean;
  disabled?: boolean;
  required?: boolean;
};

export function AppTimeInput({ label, name, value, defaultValue = '', onChange, clearable = false,
  disabled = false, required = false }: AppTimeInputProps) {
  const [internal, setInternal] = useState(defaultValue);
  const [opened, setOpened] = useState(false);
  const [hour, setHour] = useState<number | string>(9);
  const [minute, setMinute] = useState<number | string>(0);
  const current = value ?? internal;
  const container = useRef<HTMLDivElement>(null);
  const panelId = useId();

  useEffect(() => {
    const form = container.current?.closest('form');
    const reset = () => { setInternal(defaultValue); setOpened(false); };
    form?.addEventListener('reset', reset);
    return () => form?.removeEventListener('reset', reset);
  }, [defaultValue]);

  function openPicker() {
    const [savedHour, savedMinute] = current.split(':');
    setHour(savedHour ? Number(savedHour) : 9);
    setMinute(savedMinute ? Number(savedMinute) : 0);
    setOpened(true);
  }

  function applyTime() {
    if (typeof hour !== 'number' || typeof minute !== 'number'
      || hour < 0 || hour > 23 || minute < 0 || minute > 59) return;
    const next = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    setInternal(next);
    onChange?.(next);
    setOpened(false);
  }

  function clearTime() {
    setInternal('');
    onChange?.('');
  }

  return <div ref={container} className="app-time-field">
    <Input.Label>{label}{required ? ' *' : ''}</Input.Label>
    <div className="app-time-input">
      <Popover opened={opened} onChange={setOpened} position="bottom-start" offset={8} width={280}
        withinPortal middlewares={{ flip: true, shift: true }}>
        <Popover.Target>
        <button type="button" className="app-time-trigger" disabled={disabled} aria-expanded={opened}
          aria-controls={panelId}
          aria-label={current ? `Hora elegida: ${current.slice(0, 5)}. Cambiar hora` : required ? 'Elegir hora obligatoria' : 'Elegir hora'}
          onClick={() => opened ? setOpened(false) : openPicker()}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" />
          </svg>
          <span>{current ? current.slice(0, 5) : 'Elegir hora'}</span>
        </button>
        </Popover.Target>
        <Popover.Dropdown id={panelId} className="app-time-panel" onKeyDown={(event) => {
          if (event.key === 'Escape') setOpened(false);
        }}>
          <div className="app-time-numbers">
            <NumberInput label="Hora" aria-label="Hora, de 0 a 23" value={hour} onChange={setHour}
              min={0} max={23} allowDecimal={false} allowNegative={false} clampBehavior="strict"
              selectAllOnFocus maxLength={2} />
            <span aria-hidden="true">:</span>
            <NumberInput label="Minutos" aria-label="Minutos, de 0 a 59" value={minute} onChange={setMinute}
              min={0} max={59} allowDecimal={false} allowNegative={false} clampBehavior="strict"
              selectAllOnFocus maxLength={2} />
          </div>
          <button type="button" className="app-time-apply" onClick={applyTime}
            disabled={typeof hour !== 'number' || typeof minute !== 'number'}>Usar esta hora</button>
        </Popover.Dropdown>
      </Popover>
        {clearable && current && !disabled && <button type="button" className="app-time-clear" onClick={clearTime}
          aria-label="Quitar hora">×</button>}
    </div>
    {name && <input type="hidden" name={name} value={current} />}
  </div>;
}

export function AppTable({ children, ...props }: ComponentProps<typeof Table> & { children: ReactNode }) {
  return <Table striped highlightOnHover withTableBorder {...props}>{children}</Table>;
}
