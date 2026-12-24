import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationProps {
  page: number;
  totalPages: number;
  total: number;
  onChange: (page: number) => void;
}

export function Pagination({ page, totalPages, total, onChange }: PaginationProps) {
  return (
    <div className="flex items-center justify-between gap-3 pt-4 text-sm">
      <span className="text-base-content/70">{total} รายการ</span>
      <div className="join">
        <button
          className="join-item btn btn-sm"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          aria-label="หน้าก่อนหน้า"
        >
          <ChevronLeft className="size-4" />
        </button>
        <span className="join-item btn btn-sm pointer-events-none">
          หน้า {page} / {totalPages}
        </span>
        <button
          className="join-item btn btn-sm"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
          aria-label="หน้าถัดไป"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>
    </div>
  );
}
