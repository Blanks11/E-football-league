// Crest helpers: local fallbacks, a registry of links that failed to load, and letter badges
const LOCAL = {
  "ac milan": "/crests/ac-milan.png",
  "inter milan": "/crests/inter-milan.png",
  "atalanta": "/crests/atalanta.png",
  "barcelona": "/crests/barcelona.png",
  "ipswich": "/crests/ipswich.png",
  "ipswich town": "/crests/ipswich.png",
  "dortmund": "/crests/dortmund.png",
  "borussia dortmund": "/crests/dortmund.png",
  "como": "/crests/como.png",
  "psg": "/crests/psg.png",
  "paris saint-germain": "/crests/psg.png",
  "botafogo": "/crests/botafogo.png",
  "manchester united": "/crests/man-united.png",
  "man united": "/crests/man-united.png",
  "enugu rangers": "/crests/enugu-rangers.png",
  "sporting": "/crests/sporting.png",
  "sporting cp": "/crests/sporting.png",
}

const failed = new Set()

export const localCrestForClub = (club) => LOCAL[String(club || "").trim().toLowerCase()] || ""
export const markCrestBroken = (url) => { if (url) failed.add(url) }
export const isCrestBroken = (url) => failed.has(url)

export const crestInitials = (label) => {
  const words = String(label || "").replace(/[^\p{L}\p{N} ]/gu, " ").trim().split(/\s+/).filter(Boolean)
  if (!words.length) return "FC"
  return (words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)).toUpperCase()
}
