import {
  PRIORITY_BADGE,
  PRIORITY_LABEL,
  SLA_LABEL,
  STATUS_BADGE,
  STATUS_LABEL,
} from '@/lib/format';
import type { Priority, SlaStatus, Status } from '@/types/api';

export const StatusBadge = ({ status }: { status: Status }) => (
  <span className={`badge whitespace-nowrap ${STATUS_BADGE[status]}`}>{STATUS_LABEL[status]}</span>
);

export const PriorityBadge = ({ priority }: { priority: Priority }) => (
  <span className={`badge whitespace-nowrap ${PRIORITY_BADGE[priority]}`}>
    {PRIORITY_LABEL[priority]}
  </span>
);

export const SlaBadge = ({ status, label }: { status: SlaStatus; label?: string }) => {
  const s = SLA_LABEL[status];
  return (
    <span className={`badge whitespace-nowrap ${s.badge}`}>
      {label ? `${label}: ` : ''}
      {s.text}
    </span>
  );
};
