// Rules for the Auto option: how many groups, and how many qualify from each.

export const KO_SIZES = [2, 4, 8, 16, 32]
export const koSizeFor = (count) => KO_SIZES.find((k) => k >= Number(count)) || 0

// Number of groups for n players, aiming for `target` players per group.
// Prefers groups of at least 3 when there are enough players. 0 means "too few players".
export function autoGroupCount(n, target = 4) {
  n = Number(n)
  if (!(n >= 4)) return 0
  const maxG = Math.min(16, Math.floor(n / 2))
  let best = 0
  let bestDiff = Infinity
  for (let g = 2; g <= maxG; g++) {
    const size = n / g
    if (size < 3 && n >= 6) continue
    const diff = Math.abs(size - target)
    if (diff < bestDiff - 1e-9) {
      best = g
      bestDiff = diff
    }
  }
  return best || 2
}

// Sizes of each group, biggest first. 14 players in 4 groups gives [4, 4, 3, 3].
export function autoGroupSizes(n, g) {
  const base = Math.floor(n / g)
  const extra = n % g
  return Array.from({ length: g }, (_, i) => base + (i < extra ? 1 : 0))
}

// Knockout size and qualifiers per group.
// Auto qualifiers: the knockout is about half the field (nearest size of 2, 4, 8, 16, 32),
// never smaller than one place per group and never bigger than the top 2 of every group.
// quals is 1 or 2 per group; places left over (spare) are filled by the best next placed players.
// fixedQuals: the owner chose the qualifiers, so only the knockout size is worked out.
export function autoKnockoutPlan(groupCount, players, fixedQuals = null) {
  const g = Number(groupCount)
  if (!(g >= 1)) return { koSize: 0, quals: 0, spare: 0 }
  if (fixedQuals) {
    const ko = koSizeFor(g * Number(fixedQuals))
    return { koSize: ko, quals: Number(fixedQuals), spare: ko ? ko - g * Number(fixedQuals) : 0 }
  }
  const target = Math.max(2, Number(players) / 2)
  let k = KO_SIZES.reduce(
    (best, s) => (Math.abs(Math.log2(s / target)) < Math.abs(Math.log2(best / target)) ? s : best),
    KO_SIZES[0]
  )
  const minK = koSizeFor(g)
  const maxK = koSizeFor(g * 2)
  if (!minK || !maxK) return { koSize: 0, quals: 0, spare: 0 }
  k = Math.min(Math.max(k, minK), maxK)
  const quals = Math.max(1, Math.min(2, Math.floor(k / g)))
  return { koSize: k, quals, spare: k - g * quals }
}
