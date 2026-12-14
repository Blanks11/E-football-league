import { useEffect } from 'react'
import { supabase } from './supabase.js'

// Keeps results current: realtime when enabled, plus a check every 20 seconds.
export default function useLiveResults(sessionId, setPlayers, setMatches, setRatings) {
  useEffect(() => {
    let live = true
    const same = data => prev => (JSON.stringify(prev) === JSON.stringify(data) ? prev : data)

    async function refresh() {
      if (document.hidden) return
      const [p, m, r] = await Promise.all([
        supabase.from('players').select('*').eq('session_id', sessionId).order('seat'),
        supabase.from('matches').select('*').eq('session_id', sessionId).order('matchday').order('id'),
        supabase.from('player_ratings').select('*').eq('session_id', sessionId),
      ])
      if (!live) return
      if (!p.error) setPlayers(same(p.data || []))
      if (!m.error) setMatches(same(m.data || []))
      if (!r.error) setRatings(same(r.data || []))
    }

    const channel = supabase
      .channel('results-' + sessionId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'matches', filter: 'session_id=eq.' + sessionId }, refresh)
      .subscribe()
    const timer = setInterval(refresh, 20000)
    document.addEventListener('visibilitychange', refresh)

    return () => {
      live = false
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
      supabase.removeChannel(channel)
    }
  }, [sessionId, setPlayers, setMatches, setRatings])
}
