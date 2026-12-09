'use client';

import { Checkbox, FileInput, Input, Select, Table, Textarea, TextInput, type CheckboxProps, type FileInputProps, type TextareaProps, type TextInputProps } from '@mantine/core';
import type { StatusTone } from './status-badge';
import { DateInput, DateTimePicker, TimePicker, type DateInputProps } from '@mantine/dates';
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';

type AppFieldProps = {
  label: ReactNode;
  htmlFor?: string;
  description?: ReactNode;
  error?: ReactNode;
  children: ReactNode;
  className?: string;
};

export function AppField({ label, htmlFor, description, error, children, className }: AppFieldProps) {
  return <div className={['app-field', className].filter(Boolean).join(' ')} data-invalid={Boolean(error)}>
    {htmlFor ? <label className="app-field-label" htmlFor={htmlFor}>{label}</label>
      : <span className="app-field-label">{label}</span>}
    {description && <span className="app-field-description">{description}</span>}
    {children}
    {error && <span className="app-field-error" role="alert">{error}</span>}
  </div>;
}

export function AppLabel({ children, ...props }: ComponentProps<'label'>) {
  return <Input.Label {...props}>{children}</Input.Label>;
}

export function AppInput(props: TextInputProps) {
  return <TextInput {...props} />;
}

export type AppSelectOption = { value: string; label: string };

export function AppSelect({ label, name, value, options, onValueChange, className = '', tone }: {
  label: string;
  name: string;
  value: string;
  options: AppSelectOption[];
  onValueChange: (value: string) => void;
  className?: string;
  tone?: StatusTone;
}) {
  return <div className={['app-select-field', className].filter(Boolean).join(' ')} data-tone={tone}>
    <Select label={label} data={options} value={value || null}
      onChange={(next) => { if (next !== null) onValueChange(next); }}
      allowDeselect={false} searchable={options.length > 8} nothingFoundMessage="Sin resultados"
      maxDropdownHeight={220} classNames={{ dropdown: 'app-select-dropdown', option: 'app-select-option' }}
      comboboxProps={{ withinPortal: true, position: 'bottom-start', middlewares: { flip: true, shift: true } }} />
    <input type="hidden" name={name} value={value} />
  </div>;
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
  return <TimePicker label={label} name={name} value={value} defaultValue={defaultValue} onChange={onChange}
    clearable={clearable} disabled={disabled} required={required} withDropdown format="24h" minutesStep={5}
    hoursInputLabel="Hora" minutesInputLabel="Minutos" hoursPlaceholder="--" minutesPlaceholder="--"
    maxDropdownContentHeight={180} popoverProps={{ position: 'bottom-start', width: 288, withinPortal: true,
      middlewares: { flip: true, shift: true } }} classNames={{ dropdown: 'app-time-dropdown',
      controlsListGroup: 'app-time-wheels', scrollarea: 'app-time-wheel', controlsList: 'app-time-wheel-list',
      control: 'app-time-option', field: 'app-time-segment' }} />;
}

export function AppTable({ children, ...props }: ComponentProps<typeof Table> & { children: ReactNode }) {
  return <Table striped highlightOnHover withTableBorder {...props}>{children}</Table>;
}
