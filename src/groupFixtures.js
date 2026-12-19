// Pure fixture builder for group sessions.
// groups_classic: round robin inside each group.
// groups_teams: every player meets every player from a DIFFERENT team, never a teammate.
// legs: 1 or 2 (leg 2 repeats the rounds with home and away swapped).

const shuffle = (list) => {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// Circle method. Returns an array of rounds, each round an array of [homeId, awayId].
export function circleRounds(ids) {
  const list = [...ids]
  if (list.length < 2) return []
  if (list.length % 2 === 1) list.push(null)
  const n = list.length
  const rounds = []
  for (let r = 0; r < n - 1; r++) {
    const round = []
    for (let i = 0; i < n / 2; i++) {
      const a = list[i]
      const b = list[n - 1 - i]
      if (a == null || b == null) continue
      const flip = i === 0 ? r % 2 === 1 : i % 2 === 1
      round.push(flip ? [b, a] : [a, b])
    }
    rounds.push(round)
    list.splice(1, 0, list.pop())
  }
  return rounds
}

export function buildGroupFixtures({ players, style, legs }) {
  const legCount = Math.max(1, Math.min(2, Number(legs) || 1))
  const byGroup = new Map()
  for (const p of players) {
    if (p.group_id == null || p.group_id === "") continue
    const k = String(p.group_id)
    if (!byGroup.has(k)) byGroup.set(k, [])
    byGroup.get(k).push(p.id)
  }

  let baseRounds = [] // array of rounds, each [[home, away], ...]
  if (style === "groups_teams") {
    const groupOf = new Map()
    for (const p of players) groupOf.set(p.id, String(p.group_id))
    const all = shuffle(players.filter((p) => p.group_id != null && p.group_id !== "").map((p) => p.id))
    baseRounds = circleRounds(all)
      .map((round) => round.filter(([a, b]) => groupOf.get(a) !== groupOf.get(b)))
      .filter((round) => round.length > 0)
  } else {
    const perGroup = [...byGroup.values()].map((ids) => circleRounds(shuffle(ids)))
    const longest = Math.max(0, ...perGroup.map((r) => r.length))
    for (let r = 0; r < longest; r++) {
      const round = []
      for (const g of perGroup) if (g[r]) round.push(...g[r])
      baseRounds.push(round)
    }
  }

  const rows = []
  for (let leg = 1; leg <= legCount; leg++) {
    baseRounds.forEach((round, r) => {
      const matchday = (leg - 1) * baseRounds.length + r + 1
      for (const [h, a] of round) {
        const swap = leg % 2 === 0
        rows.push({
          home_id: swap ? a : h,
          away_id: swap ? h : a,
          matchday,
          leg,
          stage: "league",
          status: "scheduled",
          home_score: null,
          away_score: null,
          home_pens: null,
          away_pens: null,
        })
      }
    })
  }
  return { rows, matchdays: baseRounds.length * legCount }
}
