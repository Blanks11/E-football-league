// Knockout ties: one match, or two legs sharing the same round and slot.
const ORDER = ['RO32', 'RO16', 'QF', 'SF', 'FINAL']
export const ROUND_NAMES = { RO32: 'Round of 32', RO16: 'Round of 16', QF: 'Quarter-finals', SF: 'Semi-finals', FINAL: 'Final' }
export const CLEARED = {
  home_score: null, away_score: null, home_pens: null, away_pens: null,
  home_stats: null, away_stats: null, screenshot_path: null, status: 'scheduled',
}
const roundOf = m => {
  const r = String(m.round || m.stage || '').toUpperCase()
  return r === 'KO8' ? 'QF' : r
}
const rank = r => (ORDER.indexOf(r) < 0 ? ORDER.length : ORDER.indexOf(r))

// [{ key: 'SF', ties: [[leg1, leg2], ...] }]
export function knockoutRounds(matches) {
  const ko = matches.filter(m => m.stage && m.stage !== 'league')
  return [...new Set(ko.map(roundOf))].sort((x, y) => rank(x) - rank(y)).map(key => {
    const ties = new Map()
    ko.filter(m => roundOf(m) === key)
      .sort((x, y) => (x.leg || 1) - (y.leg || 1) || x.id - y.id)
      .forEach(m => {
        const slot = m.slot ?? 'id' + m.id
        if (!ties.has(slot)) ties.set(slot, [])
        ties.get(slot).push(m)
      })
    return { key, ties: [...ties.values()].sort((x, y) => (x[0].slot || 0) - (y[0].slot || 0) || x[0].id - y[0].id) }
  })
}

const played = m => m.status === 'played' && m.home_score != null && m.away_score != null
export const goalsFor = (legs, team) => legs.filter(played)
  .reduce((n, m) => n + (m.home_id === team ? m.home_score : m.away_id === team ? m.away_score : 0), 0)

// total goals first, then the penalties of the last leg
export function tieWinner(legs) {
  const [a, b] = [legs[0].home_id, legs[0].away_id]
  if (!a || !b || legs.length < (legs[0].tie_legs || 1) || !legs.every(played)) return null
  const x = goalsFor(legs, a), y = goalsFor(legs, b)
  if (x !== y) return x > y ? a : b
  const last = legs[legs.length - 1]
  if (last.home_pens == null || last.away_pens == null || last.home_pens === last.away_pens) return null
  return last.home_pens > last.away_pens ? last.home_id : last.away_id
}

// What must change in later rounds when "values" are written to "match".
export function planKnockoutChange(matches, match, values) {
  const rounds = knockoutRounds(matches.map(m => (m.id === match.id ? { ...m, ...values } : m)))
  let i = rounds.findIndex(r => r.ties.some(t => t.some(m => m.id === match.id)))
  const updates = [], reset = []
  if (i < 0) return { updates, reset }
  let pos = rounds[i].ties.findIndex(t => t.some(m => m.id === match.id))
  let team = tieWinner(rounds[i].ties[pos])
  for (;;) {
    const next = rounds.find(r => r.key === ORDER[ORDER.indexOf(rounds[i].key) + 1])
    const dest = next?.ties[Math.floor(pos / 2)]
    if (!dest) break
    const first = pos % 2 === 0
    const sideOf = m => (first !== (m.leg === 2) ? 'home_id' : 'away_id')
    if (dest.every(m => (m[sideOf(m)] ?? null) === team)) break
    const done = dest.filter(m => m.status === 'played')
    dest.forEach(m => updates.push({ id: m.id, values: { [sideOf(m)]: team, ...(m.status === 'played' ? CLEARED : {}) } }))
    if (!done.length) break
    reset.push(...done)
    team = null
    i = rounds.indexOf(next)
    pos = Math.floor(pos / 2)
  }
  // deepest round first, so a failed save can simply be repeated
  return { updates: updates.reverse(), reset }
}

export async function applyKnockoutChange(supabase, matches, match, values) {
  const { updates } = planKnockoutChange(matches, match, values)
  for (const u of [...updates, { id: match.id, values }]) {
    const { error } = await supabase.from('matches').update(u.values).eq('id', u.id)
    if (error) throw error
  }
}

export function resetWarning(reset, name) {
  if (!reset.length) return ''
  const list = reset.map(m => roundOf(m) + ': ' + name(m.home_id) + ' v ' + name(m.away_id)).join(', ')
  return ' The team going through changes, so these later results will also be cleared: ' + list + '.'
}
