import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';
import { AppError } from './errors.js';

/**
 * Storage เป็น "interface" — ระบบจริงใช้ Supabase Storage ส่วนเทสต์ใช้ตัวปลอมในหน่วยความจำ
 * (CI ไม่มี Supabase) เป็นตัวอย่างการแยก dependency ภายนอกออกจากโค้ดธุรกิจ
 */
export interface StorageObjectInfo {
  sizeBytes: number;
  mimeType: string;
}

export interface StorageService {
  /** ออก URL สำหรับให้ browser อัปโหลดไฟล์ตรงเข้า Storage (ไม่ผ่าน backend) */
  createSignedUploadUrl(path: string): Promise<{ uploadUrl: string; token: string }>;
  /** ตรวจว่าไฟล์อยู่จริงใน Storage และอ่านขนาด/ชนิดจริง (ไม่เชื่อค่าที่ client บอก) */
  getObjectInfo(path: string): Promise<StorageObjectInfo | null>;
  /** URL สำหรับดูไฟล์ (หมดอายุเร็ว เพราะ bucket เป็น private) */
  createSignedDownloadUrl(path: string, expiresInSeconds: number): Promise<string>;
}

class SupabaseStorage implements StorageService {
  private readonly client;
  private readonly bucket = env.SUPABASE_STORAGE_BUCKET;

  constructor(url: string, serviceRoleKey: string) {
    // service_role key ใช้ฝั่ง backend เท่านั้น — ห้ามส่งไป frontend
    this.client = createClient(url, serviceRoleKey, { auth: { persistSession: false } });
  }

  async createSignedUploadUrl(path: string) {
    const { data, error } = await this.client.storage.from(this.bucket).createSignedUploadUrl(path);
    if (error || !data)
      throw new AppError(
        503,
        'Service Unavailable',
        `Storage ใช้งานไม่ได้ (ลองรัน npm run storage:setup): ${error?.message}`,
      );
    return { uploadUrl: data.signedUrl, token: data.token };
  }

  async getObjectInfo(path: string) {
    const slash = path.lastIndexOf('/');
    const folder = path.slice(0, slash);
    const name = path.slice(slash + 1);
    const { data, error } = await this.client.storage
      .from(this.bucket)
      .list(folder, { limit: 1, search: name });
    if (error) throw new Error(`ตรวจไฟล์ไม่สำเร็จ: ${error.message}`);
    const file = data?.find((f) => f.name === name);
    if (!file) return null;
    const meta = file.metadata as { size?: number; mimetype?: string } | null;
    return { sizeBytes: Number(meta?.size ?? 0), mimeType: String(meta?.mimetype ?? '') };
  }

  async createSignedDownloadUrl(path: string, expiresInSeconds: number) {
    const { data, error } = await this.client.storage
      .from(this.bucket)
      .createSignedUrl(path, expiresInSeconds);
    if (error || !data)
      throw new AppError(503, 'Service Unavailable', `ออก URL ดูไฟล์ไม่สำเร็จ: ${error?.message}`);
    return data.signedUrl;
  }
}

let current: StorageService | undefined;

export function getStorage(): StorageService {
  if (!current) {
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
      throw new AppError(
        503,
        'Service Unavailable',
        'ยังไม่ได้ตั้งค่า Supabase Storage (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)',
      );
    }
    current = new SupabaseStorage(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  }
  return current;
}

/** ใช้ในเทสต์เพื่อสลับเป็นตัวปลอม */
export function setStorage(storage: StorageService | undefined) {
  current = storage;
}
