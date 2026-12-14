import { supabase } from './supabase.js'

// Maps a row from the `sessions` table to the shape the UI already uses.
export function rowToSession(r) {
  const isKo = r.format === 'knockout'
  return {
    id: r.id,
    name: r.name,
    format: r.format,
    status: r.status,
    replays: r.legs || 1,
    koSize: r.ko_size || 16,
    hasKnockout: isKo || r.ko_size != null,
    koLegs: r.ko_legs || 1,
    sortOrder: r.sort_order ?? 0,
    createdAt: r.created_at,
    modules: { entrants: true, league: !isKo, knockout: isKo || r.ko_size != null },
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

export async function createSessionRow({ name, format, status, replays, koSize }) {
  const isKo = format === 'knockout'
  const { data, error } = await supabase
    .from('sessions')
    .insert({
      name,
      format,
      status,
      legs: isKo ? 1 : Math.min(3, Math.max(1, Number(replays) || 1)),
      ko_size: koSize ? Number(koSize) : null,
      ko_legs: 1,
    })
    .select()
    .single()
  if (error) throw error
  return rowToSession(data)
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
