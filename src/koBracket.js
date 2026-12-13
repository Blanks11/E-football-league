// Knockout bracket: working out what else must change when a tie's winner changes.
const ROUNDS = ['RO32', 'RO16', 'QF', 'SF', 'FINAL']
const roundOf = m => {
  const r = String(m.round || m.stage || '').toUpperCase()
  return r === 'KO8' ? 'QF' : r
}
const tiesIn = (matches, round) => matches
  .filter(m => m.stage !== 'league' && roundOf(m) === round)
  .sort((a, b) => (a.slot || 0) - (b.slot || 0) || a.id - b.id)

const CLEARED = {
  home_score: null, away_score: null, home_pens: null, away_pens: null,
  home_stats: null, away_stats: null, screenshot_path: null, status: 'scheduled',
}

function nextTie(matches, tie) {
  const i = ROUNDS.indexOf(roundOf(tie))
  if (i < 0 || i === ROUNDS.length - 1) return null
  const pos = tiesIn(matches, ROUNDS[i]).findIndex(m => m.id === tie.id)
  const dest = pos < 0 ? null : tiesIn(matches, ROUNDS[i + 1])[Math.floor(pos / 2)]
  return dest ? { dest, side: pos % 2 === 0 ? 'home_id' : 'away_id' } : null
}

// winnerId is null when a result is being cleared.
export function planKnockoutChange(matches, tie, winnerId) {
  const updates = [], reset = []
  let from = tie, team = winnerId
  for (;;) {
    const next = nextTie(matches, from)
    if (!next) break
    const { dest, side } = next
    if ((dest[side] ?? null) === team) break
    const played = dest.status === 'played'
    updates.push({ id: dest.id, values: { [side]: team, ...(played ? CLEARED : {}) } })
    if (!played) break
    reset.push(dest)
    from = dest
    team = null
  }
  // deepest round first, so a failed save can simply be repeated
  return { updates: updates.reverse(), reset }
}

export async function applyKnockoutChange(supabase, matches, tie, values, winnerId) {
  const { updates } = planKnockoutChange(matches, tie, winnerId)
  for (const u of [...updates, { id: tie.id, values }]) {
    const { error } = await supabase.from('matches').update(u.values).eq('id', u.id)
    if (error) throw error
  }
}

export function resetWarning(reset, name) {
  if (!reset.length) return ''
  const list = reset.map(m => roundOf(m) + ': ' + name(m.home_id) + ' v ' + name(m.away_id)).join(', ')
  return ' The team going through changes, so these later results will also be cleared: ' + list + '.'
}
