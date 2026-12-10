/** Right-hand drawer (bottom sheet on a phone). Escape and the backdrop close it. */

import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import './tracking.css';

export default function Drawer({ open, onClose, title, subtitle, children }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="trk-drawer__scrim" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <aside className="trk-drawer" role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : 'Details'}>
        <header className="trk-drawer__head">
          <div style={{ minWidth: 0 }}>
            <h2 className="trk-drawer__title">{title}</h2>
            {subtitle && <p className="muted trk-drawer__sub">{subtitle}</p>}
          </div>
          <button type="button" className="ui-modal__close" onClick={onClose} aria-label="Close">×</button>
        </header>
        <div className="trk-drawer__body">{children}</div>
      </aside>
    </div>,
    document.body,
  );
}
