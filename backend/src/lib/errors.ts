/**
 * error ที่เรา "ตั้งใจ" โยน เช่น ไม่พบข้อมูล, ไม่มีสิทธิ์, ทำผิดกติกา
 * errorHandler จะแปลงเป็นรูปแบบ RFC 9457 (Problem Details) ให้เอง
 * ส่วน error ที่ไม่ได้ตั้งใจ (บั๊ก) จะตอบ 500 โดยไม่เปิดเผยรายละเอียดภายใน
 */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly title: string,
    detail?: string,
    public readonly extra: Record<string, unknown> = {},
  ) {
    super(detail ?? title);
    this.name = 'AppError';
  }

  static badRequest(detail?: string) {
    return new AppError(400, 'Bad Request', detail);
  }
  static unauthorized(detail?: string) {
    return new AppError(401, 'Unauthorized', detail);
  }
  static forbidden(detail?: string) {
    return new AppError(403, 'Forbidden', detail);
  }
  static notFound(detail?: string) {
    return new AppError(404, 'Not Found', detail);
  }
  static conflict(detail?: string) {
    return new AppError(409, 'Conflict', detail);
  }
  static unprocessable(detail?: string, extra: Record<string, unknown> = {}) {
    return new AppError(422, 'Unprocessable Content', detail, extra);
  }
}
