import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import { ApiError } from '@/api/client';

/** แสดง error จาก backend (422) ใต้ช่องกรอกที่ตรงกัน; ที่เหลือคืนเป็นข้อความรวมให้แสดงด้านบนฟอร์ม */
export function applyApiError<T extends FieldValues>(
  err: unknown,
  setError: UseFormSetError<T>,
): string | null {
  if (!(err instanceof ApiError)) return 'เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง';
  const fields = err.fieldErrors();
  let matched = false;
  for (const [field, message] of Object.entries(fields)) {
    setError(field as Path<T>, { message });
    matched = true;
  }
  return matched ? null : err.message;
}

export const errorMessage = (err: unknown) =>
  err instanceof ApiError ? err.message : 'เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง';
