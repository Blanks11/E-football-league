import { useEffect, useRef, useState } from 'react'
import './aiBall.css'

const IDEAS = ['Who is 1st?', 'Who is the top scorer?', 'What are the latest results?']
const fit = (x, y) => ({ x: Math.max(8, Math.min(x, window.innerWidth - 68)), y: Math.max(8, Math.min(y, window.innerHeight - 68)) })

function Ball() {
  return (
    <svg className="ai-face" viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="18" fill="#ffd21f" />
      <ellipse cx="9.5" cy="23.5" rx="2.6" ry="1.8" fill="#ff7a59" opacity=".4" />
      <ellipse cx="30.5" cy="23.5" rx="2.6" ry="1.8" fill="#ff7a59" opacity=".4" />
      <g className="ai-eye">
        <ellipse cx="14" cy="16" rx="3.8" ry="4.8" fill="#fff" stroke="#06066b" strokeWidth="1.3" />
        <circle className="ai-pupil" cx="14" cy="16.6" r="2.1" fill="#06066b" />
      </g>
      <g className="ai-eye">
        <ellipse cx="26" cy="16" rx="3.8" ry="4.8" fill="#fff" stroke="#06066b" strokeWidth="1.3" />
        <circle className="ai-pupil" cx="26" cy="16.6" r="2.1" fill="#06066b" />
      </g>
      <path d="M13 26Q20 31.500 27 26" fill="none" stroke="#06066b" strokeWidth="2.200" strokeLinecap="round" />
      <path className="ai-talk" d="M14 26Q20 36 26 26Z" fill="#06066b" />
    </svg>
  )
}

export default function AiBall({ messages, busy, onAsk }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [pos, setPos] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('efh_ball'))
      if (saved) return fit(saved.x, saved.y)
    } catch {}
    return fit(window.innerWidth, window.innerHeight - 170)
  })
  const drag = useRef(null)
  const end = useRef(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [messages.length, busy, open])

  const down = e => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { sx: e.clientX, sy: e.clientY, x: pos.x, y: pos.y, moved: false }
  }
  const move = e => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.sx, dy = e.clientY - d.sy
    if (Math.hypot(dx, dy) > 8) d.moved = true
    if (d.moved) setPos(fit(d.x + dx, d.y + dy))
  }
  const up = () => {
    if (drag.current?.moved) try { localStorage.setItem('efh_ball', JSON.stringify(pos)) } catch {}
    else if (drag.current) setOpen(true)
    drag.current = null
  }
  const send = q => {
    if (!q.trim() || busy) return
    onAsk(q)
    setText('')
  }

  if (!open) {
    return (
      <button type="button" className="ai-ball" style={{ left: pos.x, top: pos.y }} aria-label="Ask the tournament AI"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null }}
        onClick={e => { if (e.detail === 0) setOpen(true) }}>
        <Ball />
      </button>
    )
  }
  return (
    <section className="ai-chat" role="dialog" aria-label="Tournament AI">
      <header>
        <span className="ai-chat-ball"><Ball /></span>
        <strong>Tournament AI</strong>
        <button type="button" className="ai-x" aria-label="Close chat" onClick={() => setOpen(false)}>✕</button>
      </header>
      <div className="ai-list" aria-live="polite">
        {messages.map((m, i) => (
          <p key={i} className={m.role === 'user' ? 'me' : 'bot'}>
            {String(m.text).startsWith('Error:') ? 'Sorry, I could not answer that. Please try again.' : m.text}
          </p>
        ))}
        {busy && <p className="bot typing" aria-label="Typing"><i /><i /><i /></p>}
        <span ref={end} />
      </div>
      <div className="ai-ideas">{IDEAS.map(q => <button type="button" key={q} disabled={busy} onClick={() => send(q)}>{q}</button>)}</div>
      <div className="ai-row">
        <input value={text} placeholder="Ask about this tournament" onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') send(text) }} />
        <button type="button" disabled={busy || !text.trim()} onClick={() => send(text)}>Send</button>
      </div>
    </section>
  )
}
