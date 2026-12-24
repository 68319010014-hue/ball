import type { StorageObjectInfo, StorageService } from '../../src/lib/storage.js';

/** Storage ปลอมในหน่วยความจำ: เทสต์ "อัปโหลด" ด้วย put() แทนการส่งไฟล์จริง */
export class FakeStorage implements StorageService {
  readonly objects = new Map<string, StorageObjectInfo>();

  put(path: string, info: StorageObjectInfo) {
    this.objects.set(path, info);
  }
  async createSignedUploadUrl(path: string) {
    return { uploadUrl: `https://fake.storage/upload/${path}`, token: 'fake-token' };
  }
  async getObjectInfo(path: string) {
    return this.objects.get(path) ?? null;
  }
  async createSignedDownloadUrl(path: string, expiresInSeconds: number) {
    return `https://fake.storage/download/${path}?expires=${expiresInSeconds}`;
  }
}
