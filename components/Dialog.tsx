import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export default function Dialog({ title, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  // Close while the element is still attached so the browser restores focus.
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog className="panel glass" ref={ref} aria-labelledby="dialog-heading"
      onCancel={e => { e.preventDefault(); onClose(); }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="panel-content">
        <header>
          <h2 id="dialog-heading">{title}</h2>
          <button type="button" onClick={onClose} className="close" aria-label="关闭"><X /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
