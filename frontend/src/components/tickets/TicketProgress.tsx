import { useAuth } from '@/auth/AuthProvider';
import { HOLD_REASON_LABEL } from '@/lib/format';
import type { Status, TicketDetail } from '@/types/api';

/** 5 ขั้นของงานแจ้งซ่อม: ผู้ใช้เห็นทันทีว่าตอนนี้อยู่ตรงไหน */
const STEPS = ['แจ้งแล้ว', 'มอบหมายแล้ว', 'กำลังซ่อม', 'แก้ไขแล้ว', 'ปิดงาน'];
const STEP_INDEX: Record<Status, number> = {
  open: 0,
  assigned: 1,
  in_progress: 2,
  on_hold: 2,
  resolved: 3,
  closed: 4,
  cancelled: -1,
};

/** ข้อความบอก "ต้องทำอะไรต่อ" ตามสถานะและบทบาทของผู้ดู */
function nextStepHint(ticket: TicketDetail, isRequester: boolean, isStaff: boolean): string {
  const who = ticket.assigneeName ?? 'ช่าง';
  switch (ticket.status) {
    case 'open':
      return isStaff
        ? 'ยังไม่มีผู้รับงานนี้ กด "รับงาน" เพื่อเริ่มดำเนินการ'
        : 'ส่งเรื่องแล้ว รอช่างรับงาน คุณยังแก้ไขรายละเอียดหรือยกเลิกได้จนกว่าจะมีคนรับ';
    case 'assigned':
      return `${who} รับงานแล้ว รอเริ่มดำเนินการ`;
    case 'in_progress':
      return `${who} กำลังดำเนินการซ่อม`;
    case 'on_hold':
      return `พักงานชั่วคราว${ticket.holdReason ? `: ${HOLD_REASON_LABEL[ticket.holdReason]}` : ''} (นาฬิกา SLA หยุดนับ)`;
    case 'resolved':
      return isRequester
        ? 'ช่างแก้ไขเสร็จแล้ว กรุณาตรวจสอบ ถ้าใช้งานได้ปกติกด "ปิดงาน" ถ้ายังไม่หายกด "เปิดงานใหม่" (ถ้าไม่ตอบใน 7 วันระบบจะปิดให้เอง)'
        : 'แก้ไขเสร็จแล้ว รอผู้แจ้งตรวจสอบและปิดงาน';
    case 'closed':
      return 'งานนี้ปิดเรียบร้อยแล้ว';
    case 'cancelled':
      return 'งานนี้ถูกยกเลิกแล้ว';
  }
}

export function TicketProgress({ ticket }: { ticket: TicketDetail }) {
  const { user } = useAuth();
  const isRequester = user?.id === ticket.requesterId;
  const isStaff = user?.role === 'technician' || user?.role === 'admin';
  const current = STEP_INDEX[ticket.status];
  const onHold = ticket.status === 'on_hold';

  return (
    <div>
      {current >= 0 ? (
        <ul className="steps steps-horizontal w-full text-sm" aria-label="ความคืบหน้า">
          {STEPS.map((label, i) => (
            <li
              key={label}
              className={`step ${i <= current ? (onHold && i === current ? 'step-warning' : 'step-primary') : ''}`}
            >
              {label}
            </li>
          ))}
        </ul>
      ) : (
        <div className="badge badge-error badge-lg">ยกเลิกแล้ว</div>
      )}
      <p className="mt-3 rounded-field bg-base-200 px-4 py-3 text-base">
        {nextStepHint(ticket, isRequester, isStaff)}
      </p>
    </div>
  );
}
