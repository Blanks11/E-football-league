import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { supabase } from './supabase.js'
import { fetchSessions } from './sessionsApi.js'
import './publicHub.css'
import { knockoutRounds, tieWinner, ROUND_NAMES } from './koBracket.js'

function Preview({ id }) {
  const [data, setData] = useState(null)
  useEffect(() => {
    Promise.all(['players', 'matches'].map(t => supabase.from(t).select('*').eq('session_id', id)))
      .then(([p, m]) => setData({ players: p.data || [], matches: m.data || [] }))
  }, [id])
  if (!data) return <p>Loading...</p>
  const { players, matches } = data
  const name = x => players.find(p => p.id === x)?.name || 'TBD'
  const done = m => m.status === 'played' && m.home_score != null
  const order = (a, b) => (a.matchday || 0) - (b.matchday || 0) || a.id - b.id
  const played = matches.filter(done).sort(order)
  const next = matches.filter(m => !done(m) && m.home_id && m.away_id).sort(order)
  const table = new Map(players.map(p => [p.id, { p, pts: 0, gd: 0 }]))
  played.filter(m => !m.stage || m.stage === 'league').forEach(m => {
    [[m.home_id, m.home_score - m.away_score], [m.away_id, m.away_score - m.home_score]].forEach(([x, d]) => {
      const row = table.get(x)
      if (row) { row.gd += d; row.pts += d > 0 ? 3 : d === 0 ? 1 : 0 }
    })
  })
  const leader = [...table.values()].sort((a, b) => b.pts - a.pts || b.gd - a.gd)[0]
  const rounds = knockoutRounds(matches)
  const round = rounds.find(r => r.ties.some(t => !tieWinner(t)))
  const line = (m, mid) => <div className="hub-line" key={m.id}><span>{name(m.home_id)}</span><b>{mid}</b><span>{name(m.away_id)}</span></div>
  return (
    <>
      <p>{players.length} players, {played.length} of {matches.length} matches played</p>
      {round && <p>Now playing: {ROUND_NAMES[round.key] || round.key}</p>}
      {!rounds.length && played.length > 0 && leader && <p>Leader: {leader.p.name} ({leader.pts} pts)</p>}
      {played.length > 0 && <p>Latest results</p>}
      {played.slice(-3).reverse().map(m => line(m, m.home_score + ' - ' + m.away_score))}
      {next.length > 0 && <p>Up next</p>}
      {next.slice(0, 3).map(m => line(m, 'v'))}
    </>
  )
}

const kind = s => s.format === 'knockout' ? 'Knockout' : s.hasKnockout ? 'League + Knockout' : 'League'

export default function PublicHub({ Hub }) {
  const [params, setParams] = useSearchParams()
  const [sessions, setSessions] = useState(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState(null)
  const wanted = params.get('s')

  useEffect(() => {
    let live = true
    fetchSessions()
      .then(list => { if (live) { setSessions(list); setError('') } })
      .catch(e => { if (live) setError(e.message || 'Could not load tournaments.') })
    supabase.from('announcements').select('*').eq('id', 1).maybeSingle().then(({ data }) => {
      const current = data?.active && (!data.expires_at || Date.now() < Number(data.expires_at))
      if (live) setNotice(current && String(data.message || '').trim() ? data : null)
    })
    return () => { live = false }
  }, [wanted])

  const active = (sessions || []).filter(s => s.status === 'active')
  const open = id => { setParams({ s: id }); window.scrollTo(0, 0) }
  const selected = (sessions || []).find(s => s.id === wanted)

  if (selected) {
    return <div className="hub-frame"><Hub key={selected.id} session={selected} sessions={active} onSelectSession={open} onShowAll={() => setParams({})} /></div>
  }

  return (
    <main className="hub-pick">
      <img src="/hero-logo.png" alt="eFootball League Hub" className="hub-pick-logo" />
      {notice && (
        <section className="ct-spotlight efh-ann" role="status">
          <div className="efh-ann-head">
            <span className="admin-announcement-badge">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M3 10v4h4l9 5V5l-9 5H3zm15-1v6a3.5 3.5 0 0 0 0-6zM6 15l1.5 6H11l-1.5-6z" /></svg>
              League Notice
            </span>
            {notice.expires_at && (
              <span className="efh-ann-until">
                Until {new Date(Number(notice.expires_at)).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
          </div>
          <p className="ct-spotlight-title">{notice.message.trim()}</p>
        </section>
      )}
      <h1>Choose a tournament</h1>
      {error && <p>{error}</p>}
      {!error && !sessions && <p>Loading tournaments...</p>}
      {sessions && !active.length && <p>No tournament is running right now.</p>}
      {active.map(s => (
        <article key={s.id} className="hub-card">
          <h2>{s.name}</h2>
          <p>{kind(s)}</p>
          <Preview id={s.id} />
          <button type="button" className="hub-pick-btn" onClick={() => open(s.id)}><strong>Open tournament</strong></button>
        </article>
      ))}
    </main>
  )
}
