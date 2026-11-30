'use client';

import { Checkbox, FileInput, Input, Table, Textarea, TextInput, type CheckboxProps, type FileInputProps, type TextareaProps, type TextInputProps } from '@mantine/core';
import { DateInput, DateTimePicker, TimePicker, type DateInputProps, type TimePickerProps } from '@mantine/dates';
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';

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

export function AppTimeInput(props: TimePickerProps) {
  return <TimePicker format="24h" withDropdown {...props} />;
}

export function AppTable({ children, ...props }: ComponentProps<typeof Table> & { children: ReactNode }) {
  return <Table striped highlightOnHover withTableBorder {...props}>{children}</Table>;
}
