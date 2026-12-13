import { useEffect, useRef } from 'react'
import './knockoutBracket.css'

const ORDER = ['RO32', 'RO16', 'QF', 'SF', 'FINAL']
const TITLES = { RO32: 'Round of 32', RO16: 'Round of 16', QF: 'Quarter-finals', SF: 'Semi-finals', FINAL: 'Final' }
const roundOf = m => {
  const r = String(m.round || m.stage || '').toUpperCase()
  return r === 'KO8' ? 'QF' : r
}
const rank = r => (ORDER.indexOf(r) < 0 ? ORDER.length : ORDER.indexOf(r))

function winnerSide(m) {
  if (m.status !== 'played' || m.home_score == null || m.away_score == null) return null
  if (m.home_score !== m.away_score) return m.home_score > m.away_score ? 'home' : 'away'
  if (m.home_pens != null && m.away_pens != null && m.home_pens !== m.away_pens) {
    return m.home_pens > m.away_pens ? 'home' : 'away'
  }
  return null
}

export default function KnockoutBracket({ matches, players, Crest }) {
  const scroller = useRef(null)
  const byId = new Map(players.map(p => [p.id, p]))
  const rounds = [...new Set(matches.map(roundOf))]
    .sort((x, y) => rank(x) - rank(y))
    .map(key => ({
      key,
      ties: matches.filter(m => roundOf(m) === key).sort((x, y) => (x.slot || 0) - (y.slot || 0) || x.id - y.id),
    }))
  const current = Math.max(0, rounds.findIndex(r => r.ties.some(m => m.status !== 'played')))
  const liveIndex = rounds.some(r => r.ties.some(m => m.status !== 'played')) ? current : rounds.length - 1

  const show = i => {
    const box = scroller.current
    const col = box?.querySelectorAll('.kb-col')[i]
    if (col) box.scrollTo({ left: col.offsetLeft - 4, behavior: 'smooth' })
  }
  useEffect(() => { show(liveIndex) }, [liveIndex, rounds.length])

  const final = rounds.find(r => r.key === 'FINAL')?.ties[0]
  const side = final && winnerSide(final)
  const champion = side ? byId.get(side === 'home' ? final.home_id : final.away_id) : null

  const row = (m, which, win) => {
    const id = m[which + '_id']
    const player = byId.get(id)
    const state = !win ? '' : win === which ? 'is-winner' : 'is-out'
    return (
      <div className={'kb-team ' + state} key={which + (id || 'tbd')}>
        <span className="kb-crest">{player ? <Crest player={player} /> : <i>?</i>}</span>
        <span className="kb-name">{player ? player.name : 'To be decided'}</span>
        {m.status === 'played' && m[which + '_pens'] != null && <span className="kb-pens">({m[which + '_pens']})</span>}
        <span className="kb-score">{m.status === 'played' ? m[which + '_score'] : '-'}</span>
      </div>
    )
  }

  return (
    <section className="section-card kb">
      <div className="card-header">
        <h2>Knockout Bracket</h2>
      </div>

      {!rounds.length && <p className="muted">The bracket has not been drawn yet.</p>}

      {champion && (
        <div className="kb-champion" key={champion.id}>
          {Array.from({ length: 14 }, (_, i) => <b key={i} style={{ '--i': i }} />)}
          <span className="kb-trophy" aria-hidden="true">🏆</span>
          <small>Champion</small>
          <span className="kb-champion-crest"><Crest player={champion} /></span>
          <strong>{champion.name}</strong>
        </div>
      )}

      {rounds.length > 1 && (
        <div className="kb-tabs">
          {rounds.map((r, i) => (
            <button key={r.key} type="button" className={i === liveIndex ? 'is-live' : ''} onClick={() => show(i)}>
              {TITLES[r.key] || r.key}
            </button>
          ))}
        </div>
      )}

      <div className="kb-scroll" ref={scroller}>
        <div className="kb-cols">
          {rounds.map((r, col) => (
            <div className={'kb-col' + (r.key === 'FINAL' ? ' is-final' : '')} key={r.key}>
              <h3>{TITLES[r.key] || r.key}</h3>
              <div className="kb-slots">
                {r.ties.map((m, i) => {
                  const win = winnerSide(m)
                  return (
                    <div className="kb-slot" key={m.id}>
                      {col > 0 && <span className={'kb-in' + (m.home_id || m.away_id ? ' is-lit' : '')} aria-hidden="true" />}
                      <article className={'kb-tie' + (win ? ' is-done' : '')} style={{ animationDelay: (col * 140 + i * 50) + 'ms' }}>
                        {row(m, 'home', win)}
                        {row(m, 'away', win)}
                        <footer>
                          {win ? (m.home_score === m.away_score ? 'Won on penalties' : 'Full time')
                            : m.home_id && m.away_id ? 'To be played' : 'Waiting for winners'}
                        </footer>
                      </article>
                      {col < rounds.length - 1 && (
                        <span className={'kb-out ' + (i % 2 ? 'is-lower' : 'is-upper') + (win ? ' is-lit' : '')} aria-hidden="true" />
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
