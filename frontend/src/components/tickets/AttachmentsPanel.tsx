import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ImagePlus } from 'lucide-react';
import { ticketsApi } from '@/api/services';
import { useToast } from '@/components/ui/Toast';
import { errorMessage } from '@/lib/forms';
import type { TicketDetail } from '@/types/api';

const MAX_FILES = 5;
const MAX_BYTES = 5 * 1024 * 1024;

export function AttachmentsPanel({ ticket }: { ticket: TicketDetail }) {
  const qc = useQueryClient();
  const toast = useToast();
  const list = useQuery({
    queryKey: ['ticket-attachments', ticket.id],
    queryFn: () => ticketsApi.attachments(ticket.id),
  });

  const upload = useMutation({
    mutationFn: (file: File) => ticketsApi.uploadAttachment(ticket.id, file),
    onSuccess: () => {
      toast.success('อัปโหลดรูปแล้ว');
      void qc.invalidateQueries({ queryKey: ['ticket-attachments', ticket.id] });
      void qc.invalidateQueries({ queryKey: ['ticket-events', ticket.id] });
    },
    onError: (err) => toast.error(errorMessage(err)),
  });

  const onPick = (file: File | undefined) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
      return toast.error('รองรับเฉพาะรูป jpg, png, webp');
    if (file.size > MAX_BYTES) return toast.error('รูปต้องมีขนาดไม่เกิน 5 MB');
    upload.mutate(file);
  };

  const count = list.data?.length ?? 0;
  return (
    <section className="rounded-box bg-base-100 p-5 shadow">
      <h2 className="mb-3 text-lg font-semibold">
        Photos ({count}/{MAX_FILES})
      </h2>
      {count === 0 && <p className="text-sm text-base-content/60">ยังไม่มีรูปแนบ</p>}
      <div className="grid grid-cols-3 gap-2">
        {list.data?.map((a) => (
          <a key={a.id} href={a.url} target="_blank" rel="noreferrer" title={a.fileName}>
            <img
              src={a.url}
              alt={a.fileName}
              loading="lazy"
              className="aspect-square w-full rounded-box object-cover"
            />
          </a>
        ))}
      </div>
      {ticket.permissions.canAttach && count < MAX_FILES && (
        <label className={`btn btn-sm btn-outline mt-3 ${upload.isPending ? 'btn-disabled' : ''}`}>
          {upload.isPending ? (
            <span className="loading loading-spinner loading-xs" />
          ) : (
            <ImagePlus className="size-4" />
          )}
          เพิ่มรูป
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => {
              onPick(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
      )}
    </section>
  );
}
