import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  dismissible?: boolean;
  children: ReactNode;
  footer?: ReactNode;
}

/**
 * Accessible native <dialog> modal following Modern Web Guidance:
 * - Opened via showModal() for native top-layer, inert background & Esc support
 * - Uses closedby="closerequest" plus strict backdrop-only pointer tracking so
 *   drag-selecting URLs/inputs inside the modal never triggers accidental dismissal
 * - Proper aria-labelledby pointing at level-1 modal heading
 */
export function ModalDialog({
  open,
  onClose,
  title,
  subtitle,
  dismissible = true,
  children,
  footer,
}: ModalDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    } else if (!open && dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [open]);

  // Backdrop-only light-dismiss: only closes when both pointerdown & pointerup land strictly on the dialog backdrop
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !dismissible) return;

    let pressedOnBackdrop = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOnBackdrop = e.target === dialog;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOnBackdrop && e.target === dialog) {
        dialog.close();
      }
      pressedOnBackdrop = false;
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [dismissible]);

  return (
    <dialog
      ref={dialogRef}
      className="app-dialog"
      aria-labelledby={titleId}
      {...({ closedby: dismissible ? 'closerequest' : 'none' } as Record<string, string>)}
      onCancel={(e) => {
        if (!dismissible) {
          e.preventDefault();
        }
      }}
      onClose={(e) => {
        e.currentTarget.returnValue = '';
        if (dismissible) {
          onClose();
        }
      }}
    >
      <div className="dialog-header">
        <div>
          <h1 id={titleId}>{title}</h1>
          {subtitle && (
            <p className="muted small" style={{ margin: '0.25rem 0 0' }}>
              {subtitle}
            </p>
          )}
        </div>
        {dismissible && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={onClose}
            aria-label={`Close ${title}`}
          >
            <X size={18} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="dialog-body">{children}</div>
      {footer && <div className="dialog-footer">{footer}</div>}
    </dialog>
  );
}
