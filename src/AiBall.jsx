import { useEffect, useRef, useState } from 'react'
import './aiBall.css'

const IDEAS = ['Who is 1st?', 'Who is the top scorer?', 'What are the latest results?']
const BW = 84, BH = 36
const fit = (x, y) => ({ x: Math.max(8, Math.min(x, window.innerWidth - BW - 8)), y: Math.max(8, Math.min(y, window.innerHeight - BH - 8)) })
const home = () => fit(window.innerWidth - BW - 10, window.innerHeight - BH - 96)

function Ball() {
  return (
    <svg className="ai-face" viewBox="0 0 40 40" aria-hidden="true">
      <circle className="ai-bg" cx="20" cy="20" r="18" />
      <g className="ai-eye">
        <ellipse cx="13" cy="20" rx="4.600" ry="6" fill="#fff" stroke="#06066b" strokeWidth="1.300" />
        <circle className="ai-pupil" cx="13" cy="20.800" r="2.500" fill="#06066b" />
      </g>
      <g className="ai-eye">
        <ellipse cx="27" cy="20" rx="4.600" ry="6" fill="#fff" stroke="#06066b" strokeWidth="1.300" />
        <circle className="ai-pupil" cx="27" cy="20.800" r="2.500" fill="#06066b" />
      </g>
    </svg>
  )
}

export default function AiBall({ messages, busy, onAsk }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [pos, setPos] = useState(home)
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
    if (drag.current && !drag.current.moved) setOpen(true)
    drag.current = null
  }
  const send = q => {
    if (!q.trim() || busy) return
    onAsk(q)
    setText('')
  }

  if (!open) {
    return (
      <button type="button" className="ai-ball" style={{ left: pos.x, top: pos.y }} aria-label="Ask AI, ask questions about the league"
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null }}
        onClick={e => { if (e.detail === 0) setOpen(true) }}>
        <span className="ai-mini"><Ball /></span>
        <span className="ai-ball-text">Ask AI</span>
      </button>
    )
  }
  return (
    <section className="ai-chat" role="dialog" aria-label="Ask the AI about the league">
      <header>
        <span className="ai-chat-ball"><Ball /></span>
        <strong>Ask the AI about the league<small>Type a question. This is not a menu.</small></strong>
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
        <input value={text} placeholder="Ask a question about this tournament" onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') send(text) }} />
        <button type="button" disabled={busy || !text.trim()} onClick={() => send(text)}>Send</button>
      </div>
    </section>
  )
}
