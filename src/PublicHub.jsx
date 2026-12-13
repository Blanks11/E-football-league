import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from './supabase.js'
import { fetchSessions } from './sessionsApi.js'
import './publicHub.css'

const kind = s => s.format === 'knockout' ? 'Knockout' : s.hasKnockout ? 'League + Knockout' : 'League'

export default function PublicHub({ Hub }) {
  const [params, setParams] = useSearchParams()
  const [sessions, setSessions] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const wanted = params.get('s')

  useEffect(() => {
    let live = true
    fetchSessions()
      .then(list => { if (live) { setSessions(list); setError('') } })
      .catch(e => { if (live) setError(e.message || 'Could not load tournaments.') })
    supabase.from('announcements').select('*').eq('id', 1).maybeSingle().then(({ data }) => {
      const current = data?.active && (!data.expires_at || Date.now() < Number(data.expires_at))
      if (live) setNotice(current ? String(data.message || '').trim() : '')
    })
    return () => { live = false }
  }, [wanted])

  const active = (sessions || []).filter(s => s.status === 'active')
  const open = id => { setParams({ s: id }); window.scrollTo(0, 0) }
  const selected = (sessions || []).find(s => s.id === wanted)

  if (selected) {
    return <Hub key={selected.id} session={selected} sessions={active} onSelectSession={open} onShowAll={() => setParams({})} />
  }

  return (
    <main className="hub-pick">
      <img src="/hero-logo.png" alt="eFootball League Hub" className="hub-pick-logo" />
      {notice && <p className="hub-pick-notice">{notice}</p>}
      <h1>Choose a tournament</h1>
      {error && <p>{error}</p>}
      {!error && !sessions && <p>Loading tournaments...</p>}
      {sessions && !active.length && <p>No tournament is running right now.</p>}
      {active.map(s => (
        <button key={s.id} type="button" className="hub-pick-btn" onClick={() => open(s.id)}>
          <strong>{s.name}</strong>
          <span>{kind(s)}</span>
        </button>
      ))}
    </main>
  )
}
