import { config } from 'dotenv';
import { createClient } from '@supabase/supabase-js';

/**
 * สร้าง bucket เก็บรูปแนบใน Supabase Storage (รันครั้งเดียวต่อ project)
 *  - private: ไม่มี URL สาธารณะ ดูรูปได้ผ่าน signed URL ที่ backend ออกให้เท่านั้น
 *  - จำกัดขนาด 5 MB และเฉพาะ jpg/png/webp ที่ตัว bucket เลย (กันอีกชั้นนอกเหนือจากที่ backend ตรวจ)
 */
config({ quiet: true });

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const bucket = process.env.SUPABASE_STORAGE_BUCKET ?? 'ticket-attachments';

if (!url || !key || !key.startsWith('sb_secret_')) {
  console.error(
    'ต้องตั้ง SUPABASE_URL และ SUPABASE_SERVICE_ROLE_KEY (ขึ้นต้น sb_secret_...) ใน backend/.env ก่อน',
  );
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false } });
const options = {
  public: false,
  fileSizeLimit: 5 * 1024 * 1024,
  allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp'],
};

const { data: existing } = await supabase.storage.getBucket(bucket);
const { error } = existing
  ? await supabase.storage.updateBucket(bucket, options)
  : await supabase.storage.createBucket(bucket, options);

if (error) {
  console.error(`ไม่สำเร็จ: ${error.message}`);
  process.exit(1);
}
console.log(
  `✔ bucket "${bucket}" พร้อมใช้งาน (${existing ? 'อัปเดตการตั้งค่า' : 'สร้างใหม่'}, private, 5 MB, jpg/png/webp)`,
);
