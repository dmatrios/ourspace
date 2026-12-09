'use client';

import { Checkbox, FileInput, Input, Select, Table, Textarea, TextInput, type CheckboxProps, type FileInputProps, type TextareaProps, type TextInputProps } from '@mantine/core';
import type { StatusTone } from './status-badge';
import { DateInput, DateTimePicker, TimePicker, type DateInputProps } from '@mantine/dates';
import { Children, cloneElement, isValidElement, useId, useEffect, useRef, useState, type ComponentProps, type ReactElement, type ReactNode } from 'react';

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

export function AppLabel({ children, htmlFor, className }: ComponentProps<'label'>) {
  const generated = useId();
  const parts = Children.toArray(children);
  const text = parts.filter(part => !isValidElement(part));
  const controls = parts.filter(isValidElement) as ReactElement<{ id?: string }>[];
  const id = controls[0]?.props.id ?? htmlFor ?? generated;
  return <Input.Wrapper id={id} label={text} className={className}>{controls.map((control, index) => cloneElement(control, { key: control.key ?? index, id: index === 0 ? id : control.props.id }))}</Input.Wrapper>;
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
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  required?: boolean;
  onValueChange?: (value: string) => void;
};

export function AppDateTimeInput({ id, name, value, defaultValue = '', required, onValueChange }: AppDateTimeInputProps) {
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
    <DateTimePicker id={id} value={current ? current.replace('T', ' ') : null} onChange={(next) => {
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
    maxDropdownContentHeight={180} styles={{
      input: { minHeight: 'var(--os-control-height)', borderRadius: 'var(--os-control-radius)', border: '1px solid var(--os-border)', background: 'var(--os-surface)', display:'flex', alignItems:'center', padding:'.4rem .75rem' },
      fieldsRoot: { display:'flex', alignItems:'center', width:'100%' }, fieldsGroup: { display:'flex', alignItems:'center', gap:'.2rem' },
      field: { width:'2.6ch', minWidth:'2.6ch', height:'1.8rem', padding:0, border:0, borderRadius:0, background:'transparent', color:'var(--os-ink)', textAlign:'center' },
      dropdown: { padding:'.65rem', borderRadius:'var(--os-control-radius)', border:'1px solid var(--os-border)', background:'var(--os-surface)', color:'var(--os-ink)', maxWidth:'calc(100vw - 2rem)' },
      controlsList: { alignItems:'stretch' }, control: { width:'100%', minHeight:44, borderRadius:9, textAlign:'center' },
    }} popoverProps={{ position: 'bottom-start', width: 288, withinPortal: true,
      middlewares: { flip: true, shift: true } }} classNames={{ dropdown: 'app-time-dropdown',
      controlsListGroup: 'app-time-wheels', scrollarea: 'app-time-wheel', controlsList: 'app-time-wheel-list',
      control: 'app-time-option', field: 'app-time-segment', fieldsRoot: 'app-time-fields-root', fieldsGroup: 'app-time-fields-group', input: 'app-time-input' }} />;
}

export function AppTable({ children, ...props }: ComponentProps<typeof Table> & { children: ReactNode }) {
  return <Table striped highlightOnHover withTableBorder {...props}>{children}</Table>;
}
