import { supabase } from './supabase.js'

// Maps a row from the `sessions` table to the shape the UI already uses.
export function rowToSession(r) {
  const isKo = r.format === 'knockout'
  const isGroups = r.format === 'groups_teams' || r.format === 'groups_classic'
  return {
    id: r.id,
    name: r.name,
    format: r.format,
    status: r.status,
    replays: r.legs || 1,
    koSize: r.ko_size || 16,
    hasKnockout: isKo || isGroups || r.ko_size != null,
    koLegs: r.ko_legs || 1,
    isGroups,
    groupCount: r.group_count ?? null,
    groupQualifiers: r.group_qualifiers ?? null,
    usePots: !!r.use_pots,
    groupCountAuto: !!r.group_count_auto,
    groupSingleTable: !!r.group_single_table,
    groupQualsAuto: !!r.group_quals_auto,
    sortOrder: r.sort_order ?? 0,
    createdAt: r.created_at,
    modules: { entrants: true, league: !isKo, knockout: isKo || isGroups || r.ko_size != null },
  }
}

export async function fetchSessions() {
  const { data, error } = await supabase
    .from('sessions')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data || []).map(rowToSession)
}

export async function createSessionRow({
  name, format, status, replays, koSize, koLegs, groupCount, groupQualifiers, usePots, groupCountAuto, groupQualsAuto, groupSingleTable,
}) {
  const isKo = format === 'knockout'
  const isGroups = format === 'groups_teams' || format === 'groups_classic'
  // Group stage meetings are 1x or 2x; league replays are 1x to 3x.
  const maxLegs = isGroups ? 2 : 3
  const row = {
    name,
    format,
    status,
    legs: isKo ? 1 : Math.min(maxLegs, Math.max(1, Number(replays) || 1)),
    ko_size: koSize ? Number(koSize) : null,
    ko_legs: Number(koLegs) === 2 ? 2 : 1,
  }
  if (isGroups) {
    row.group_count = Number(groupCount)
    row.group_qualifiers = Number(groupQualifiers)
    row.use_pots = format === 'groups_classic' ? !!usePots : false
    // Only sent when on, so databases without the Auto columns keep working for normal sessions.
    if (groupCountAuto && format === 'groups_classic') row.group_count_auto = true
    if (groupQualsAuto) row.group_quals_auto = true
    if (groupSingleTable && format === 'groups_teams') row.group_single_table = true
  }
  const { data, error } = await supabase
    .from('sessions')
    .insert(row)
    .select()
    .single()
  if (error) throw error
  return rowToSession(data)
}

// Used by the Auto option: saves the group count, qualifiers and knockout size that were worked out.
export async function updateSessionGroupSetup(id, { groupCount, groupQualifiers, koSize }) {
  const patch = {}
  if (groupCount != null) patch.group_count = Number(groupCount)
  if (groupQualifiers != null) patch.group_qualifiers = Number(groupQualifiers)
  if (koSize != null) patch.ko_size = Number(koSize)
  const { error } = await supabase.from('sessions').update(patch).eq('id', id)
  if (error) throw error
}

// Team groups: show one combined table of all players on the public Groups tab (true) or one table per team (false).
export async function updateSessionTableMode(id, single) {
  const { error } = await supabase.from('sessions').update({ group_single_table: !!single }).eq('id', id)
  if (error) throw error
}

export async function updateSessionStatus(id, status) {
  const { error } = await supabase.from('sessions').update({ status }).eq('id', id)
  if (error) throw error
}

// Deleting a session cascades to its players, matches and ratings (foreign keys).
export async function deleteSessionRow(id) {
  const { error } = await supabase.from('sessions').delete().eq('id', id)
  if (error) throw error
}
