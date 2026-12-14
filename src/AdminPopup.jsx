import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import './adminPopup.css'

// Stays mounted while closed, so half-typed forms and chosen files are kept.
export default function AdminPopup({ open, onClose, children }) {
  useEffect(() => {
    if (!open) return
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = before }
  }, [open])

  return createPortal(
    <div className={'efh-pop' + (open ? ' is-open' : '')} role="dialog" aria-modal="true">
      <div className="efh-pop-bar">
        <button type="button" onClick={onClose}>✕ Close</button>
      </div>
      <div className="admin-shell">{children}</div>
    </div>,
    document.body
  )
}
