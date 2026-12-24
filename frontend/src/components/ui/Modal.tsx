import { useEffect, useRef, type ReactNode } from 'react';

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** ปุ่มด้านล่าง (ถ้าไม่ใส่จะมีเฉพาะปุ่ม Close) */
  actions?: ReactNode;
  wide?: boolean;
}

/** กล่องโต้ตอบ: ใช้ <dialog> ของ HTML ตรง ๆ (showModal ให้ focus trap + กด Esc ปิดได้ในตัว) + class modal ของ DaisyUI */
export function Modal({ open, title, onClose, children, actions, wide = false }: ModalProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog ref={ref} className="modal" onClose={onClose}>
      <div className={`modal-box ${wide ? 'max-w-2xl' : ''}`}>
        <h3 className="text-lg font-bold">{title}</h3>
        <div className="py-4">{children}</div>
        <div className="modal-action">
          {actions}
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            ปิด
          </button>
        </div>
      </div>
      <form method="dialog" className="modal-backdrop">
        <button aria-label="ปิด">ปิด</button>
      </form>
    </dialog>
  );
}
