/** รหัส error ของ Postgres ที่เราจับเอามาแปลงเป็น HTTP status */
export const PG_UNIQUE_VIOLATION = '23505';
export const PG_FOREIGN_KEY_VIOLATION = '23503';

export const pgErrorCode = (err: unknown): string | undefined =>
  typeof err === 'object' && err !== null && 'code' in err
    ? String((err as { code: unknown }).code)
    : undefined;

export const isUniqueViolation = (err: unknown) => pgErrorCode(err) === PG_UNIQUE_VIOLATION;
export const isForeignKeyViolation = (err: unknown) =>
  pgErrorCode(err) === PG_FOREIGN_KEY_VIOLATION;
