import { useEffect, useRef } from 'react'
import { knockoutRounds, tieWinner, goalsFor, ROUND_NAMES } from './koBracket.js'
import './knockoutBracket.css'
import { downloadStatPng } from './pngExport.js'

export default function KnockoutBracket({ matches, players, Crest, crestOf, title }) {
  const scroller = useRef(null)
  const byId = new Map(players.map(p => [p.id, p]))
  const rounds = knockoutRounds(matches)
  const openAt = rounds.findIndex(r => r.ties.some(t => !tieWinner(t)))
  const liveIndex = openAt < 0 ? rounds.length - 1 : openAt

  const save = (round, results) => {
    const name = ROUND_NAMES[round.key] || round.key
    const side = id => byId.get(id) || { name: 'To be decided' }
    const crest = id => (byId.get(id) ? crestOf(byId.get(id)) : '')
    const score = m => (m.status === 'played' ? m.home_score + ' - ' + m.away_score : 'VS')
    const fixtureRows = round.ties.flatMap(legs => (results ? [legs[0]] : legs).map(m => {
      const two = legs.length > 1
      const done = legs.some(x => x.status === 'played')
      const last = legs[legs.length - 1]
      const notes = []
      if (two && results) legs.forEach((x, i) => notes.push('Leg ' + (i + 1) + ': ' + side(x.home_id).name + ' ' + score(x) + ' ' + side(x.away_id).name))
      if (two && !results) notes.push('Leg ' + (m.leg || 1))
      if (results && last.home_pens != null) notes.push('Penalties ' + side(last.home_id).name + ' ' + last.home_pens + ' - ' + last.away_pens)
      return {
        homeName: side(m.home_id).name, awayName: side(m.away_id).name,
        homeCrest: crest(m.home_id), awayCrest: crest(m.away_id),
        statusLabel: results && done ? goalsFor(legs, m.home_id) + ' - ' + goalsFor(legs, m.away_id) : 'VS',
        note: notes.join('   |   '),
      }
    }))
    downloadStatPng({
      filename: round.key.toLowerCase() + (results ? '-results.png' : '-fixtures.png'),
      title: name + (results ? ' results' : ' fixtures'),
      subtitle: title || 'Knockout', fixtureRows,
    })
  }

  const show = i => {
    const box = scroller.current
    const col = box?.querySelectorAll('.kb-col')[i]
    if (col) box.scrollTo({ left: col.offsetLeft - 4, behavior: 'smooth' })
  }
  useEffect(() => { show(liveIndex) }, [liveIndex, rounds.length])

  const final = rounds.find(r => r.key === 'FINAL')?.ties[0]
  const champion = final ? byId.get(tieWinner(final)) : null

  const row = (legs, id, index, winner) => {
    const player = byId.get(id)
    const two = legs[0].tie_legs === 2
    const last = legs[legs.length - 1]
    const pens = last.status === 'played' ? (last.home_id === id ? last.home_pens : last.away_pens) : null
    const anyPlayed = legs.some(m => m.status === 'played')
    const goals = m => (m.status !== 'played' ? '-' : m.home_id === id ? m.home_score : m.away_score)
    return (
      <div className={'kb-team ' + (!winner ? '' : winner === id ? 'is-winner' : 'is-out')} key={index + '-' + (id || 'tbd')}>
        <span className="kb-crest">{player ? <Crest player={player} /> : <i>?</i>}</span>
        <span className="kb-name">{player ? player.name : 'To be decided'}</span>
        {two && legs.map(m => <span className="kb-leg" key={m.id}>{id ? goals(m) : '-'}</span>)}
        {pens != null && <span className="kb-pens">({pens})</span>}
        <span className="kb-score">{id && anyPlayed ? goalsFor(legs, id) : '-'}</span>
      </div>
    )
  }

  const status = (legs, winner) => {
    const two = legs[0].tie_legs === 2
    const done = legs.filter(m => m.status === 'played').length
    if (winner) {
      if (goalsFor(legs, legs[0].home_id) === goalsFor(legs, legs[0].away_id)) return 'Won on penalties'
      return two ? 'Won on total goals' : 'Full time'
    }
    if (!legs[0].home_id || !legs[0].away_id) return 'Waiting for winners'
    if (two) return done ? done + ' of 2 legs played' : 'Home and away'
    return 'To be played'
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
              {ROUND_NAMES[r.key] || r.key}
            </button>
          ))}
        </div>
      )}

      <div className="kb-scroll" ref={scroller}>
        <div className="kb-cols">
          {rounds.map((r, col) => (
            <div className={'kb-col' + (r.key === 'FINAL' ? ' is-final' : '')} key={r.key}>
              <h3>{ROUND_NAMES[r.key] || r.key}</h3>
              <div className="kb-dl">
                <button type="button" onClick={() => save(r, false)}>Fixtures PNG</button>
                <button type="button" onClick={() => save(r, true)}>Results PNG</button>
              </div>
              <div className="kb-slots">
                {r.ties.map((legs, i) => {
                  const winner = tieWinner(legs)
                  const [x, y] = [legs[0].home_id, legs[0].away_id]
                  return (
                    <div className="kb-slot" key={legs[0].id}>
                      {col > 0 && <span className={'kb-in' + (x || y ? ' is-lit' : '')} aria-hidden="true" />}
                      <article className={'kb-tie' + (winner ? ' is-done' : '')} style={{ animationDelay: (col * 140 + i * 50) + 'ms' }}>
                        {row(legs, x, 0, winner)}
                        {row(legs, y, 1, winner)}
                        <footer>{status(legs, winner)}</footer>
                      </article>
                      {col < rounds.length - 1 && (
                        <span className={'kb-out ' + (i % 2 ? 'is-lower' : 'is-upper') + (winner ? ' is-lit' : '')} aria-hidden="true" />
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
