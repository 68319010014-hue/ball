import type { ReactNode } from 'react';

interface FormFieldProps {
  label: string;
  error?: string | undefined;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}

/** ป้ายชื่อ + ช่องกรอก + ข้อความ error ใต้ช่อง (ใช้ fieldset ของ DaisyUI 5) */
export function FormField({ label, error, hint, required, children }: FormFieldProps) {
  return (
    <fieldset className="fieldset">
      <legend className="fieldset-legend">
        {label}
        {required && <span className="text-error"> *</span>}
      </legend>
      {children}
      {error ? (
        <p className="label text-error">{error}</p>
      ) : hint ? (
        <p className="label">{hint}</p>
      ) : null}
    </fieldset>
  );
}
