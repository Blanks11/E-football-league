// Builds src/crestData.js: crest links for the top 5 leagues, MLS, Santos and Al Nassr.
// Run in Termux from the project folder:  node scripts/build-crests.mjs
// It asks Wikipedia for each club's logo, tests every link, and only keeps links that work.
import { writeFileSync } from "node:fs"

const OUT = process.env.OUT || "src/crestData.js"
const UA = "EfootballLeagueCrestBuilder/1.0 (hobby league site admin tool)"

// [label, Wikipedia article title, aliases]
const LEAGUES = {
  "Premier League": [
    ["Arsenal", "Arsenal F.C.", ["Gunners"]],
    ["Aston Villa", "Aston Villa F.C.", ["Villa"]],
    ["Bournemouth", "AFC Bournemouth", ["AFC Bournemouth"]],
    ["Brentford", "Brentford F.C.", []],
    ["Brighton", "Brighton & Hove Albion F.C.", ["Brighton and Hove Albion", "Brighton & Hove Albion"]],
    ["Burnley", "Burnley F.C.", []],
    ["Chelsea", "Chelsea F.C.", []],
    ["Crystal Palace", "Crystal Palace F.C.", ["Palace"]],
    ["Everton", "Everton F.C.", []],
    ["Fulham", "Fulham F.C.", []],
    ["Leeds United", "Leeds United F.C.", ["Leeds"]],
    ["Liverpool", "Liverpool F.C.", ["LFC"]],
    ["Manchester City", "Manchester City F.C.", ["Man City", "City"]],
    ["Manchester United", "Manchester United F.C.", ["Man United", "Man Utd", "Man U"]],
    ["Newcastle United", "Newcastle United F.C.", ["Newcastle"]],
    ["Nottingham Forest", "Nottingham Forest F.C.", ["Forest", "Nottm Forest"]],
    ["Sunderland", "Sunderland A.F.C.", []],
    ["Tottenham Hotspur", "Tottenham Hotspur F.C.", ["Tottenham", "Spurs"]],
    ["West Ham United", "West Ham United F.C.", ["West Ham"]],
    ["Wolverhampton Wanderers", "Wolverhampton Wanderers F.C.", ["Wolves", "Wolverhampton"]],
  ],
  "La Liga": [
    ["Alaves", "Deportivo Alavés", ["Alavés"]],
    ["Athletic Club", "Athletic Bilbao", ["Athletic Bilbao", "Bilbao"]],
    ["Atletico Madrid", "Atlético Madrid", ["Atlético Madrid", "Atletico", "Athletico", "Athletico Madrid", "Atleti"]],
    ["Barcelona", "FC Barcelona", ["Barca", "Barça", "FC Barcelona"]],
    ["Celta Vigo", "RC Celta de Vigo", ["Celta"]],
    ["Elche", "Elche CF", []],
    ["Espanyol", "RCD Espanyol", []],
    ["Getafe", "Getafe CF", []],
    ["Girona", "Girona FC", []],
    ["Levante", "Levante UD", []],
    ["Mallorca", "RCD Mallorca", []],
    ["Osasuna", "CA Osasuna", []],
    ["Rayo Vallecano", "Rayo Vallecano", ["Rayo"]],
    ["Real Betis", "Real Betis", ["Betis"]],
    ["Real Madrid", "Real Madrid CF", ["Madrid"]],
    ["Real Oviedo", "Real Oviedo", ["Oviedo"]],
    ["Real Sociedad", "Real Sociedad", ["Sociedad"]],
    ["Sevilla", "Sevilla FC", []],
    ["Valencia", "Valencia CF", []],
    ["Villarreal", "Villarreal CF", []],
  ],
  "Serie A": [
    ["Atalanta", "Atalanta B.C.", []],
    ["Bologna", "Bologna F.C. 1909", []],
    ["Cagliari", "Cagliari Calcio", []],
    ["Como", "Como 1907", []],
    ["Cremonese", "U.S. Cremonese", []],
    ["Fiorentina", "ACF Fiorentina", []],
    ["Genoa", "Genoa CFC", []],
    ["Hellas Verona", "Hellas Verona FC", ["Verona"]],
    ["Inter Milan", "Inter Milan", ["Inter", "Internazionale"]],
    ["Juventus", "Juventus FC", ["Juve"]],
    ["Lazio", "SS Lazio", []],
    ["Lecce", "U.S. Lecce", []],
    ["AC Milan", "AC Milan", ["Milan"]],
    ["Napoli", "S.S.C. Napoli", ["SSC Napoli"]],
    ["Parma", "Parma Calcio 1913", []],
    ["Pisa", "Pisa SC", []],
    ["Roma", "AS Roma", ["AS Roma"]],
    ["Sassuolo", "U.S. Sassuolo Calcio", []],
    ["Torino", "Torino FC", []],
    ["Udinese", "Udinese Calcio", []],
  ],
  "Bundesliga": [
    ["Augsburg", "FC Augsburg", []],
    ["Union Berlin", "1. FC Union Berlin", []],
    ["Werder Bremen", "SV Werder Bremen", ["Bremen"]],
    ["Borussia Dortmund", "Borussia Dortmund", ["Dortmund", "BVB"]],
    ["Eintracht Frankfurt", "Eintracht Frankfurt", ["Frankfurt"]],
    ["Freiburg", "SC Freiburg", []],
    ["Hamburger SV", "Hamburger SV", ["Hamburg"]],
    ["Heidenheim", "1. FC Heidenheim", []],
    ["Hoffenheim", "TSG 1899 Hoffenheim", []],
    ["Koln", "1. FC Köln", ["Köln", "Cologne"]],
    ["RB Leipzig", "RB Leipzig", ["Leipzig"]],
    ["Bayer Leverkusen", "Bayer 04 Leverkusen", ["Leverkusen"]],
    ["Mainz 05", "1. FSV Mainz 05", ["Mainz"]],
    ["Borussia Monchengladbach", "Borussia Mönchengladbach", ["Gladbach", "Monchengladbach", "Mönchengladbach"]],
    ["Bayern Munich", "FC Bayern Munich", ["Bayern", "Bayern Munchen", "Bayern München"]],
    ["St. Pauli", "FC St. Pauli", ["St Pauli"]],
    ["Stuttgart", "VfB Stuttgart", []],
    ["Wolfsburg", "VfL Wolfsburg", []],
  ],
  "Ligue 1": [
    ["Angers", "Angers SCO", []],
    ["Auxerre", "AJ Auxerre", []],
    ["Brest", "Stade Brestois 29", []],
    ["Le Havre", "Le Havre AC", []],
    ["Lens", "RC Lens", []],
    ["Lille", "Lille OSC", []],
    ["Lorient", "FC Lorient", []],
    ["Lyon", "Olympique Lyonnais", ["Olympique Lyonnais"]],
    ["Marseille", "Olympique de Marseille", ["Olympique de Marseille", "OM"]],
    ["Metz", "FC Metz", []],
    ["Monaco", "AS Monaco FC", ["AS Monaco"]],
    ["Nantes", "FC Nantes", []],
    ["Nice", "OGC Nice", []],
    ["Paris FC", "Paris FC", []],
    ["Paris Saint-Germain", "Paris Saint-Germain F.C.", ["PSG", "Paris SG", "Paris Saint Germain"]],
    ["Rennes", "Stade Rennais F.C.", []],
    ["Strasbourg", "RC Strasbourg Alsace", []],
    ["Toulouse", "Toulouse FC", []],
  ],
  "MLS": [
    ["Atlanta United", "Atlanta United FC", []],
    ["Austin FC", "Austin FC", []],
    ["Charlotte FC", "Charlotte FC", []],
    ["Chicago Fire", "Chicago Fire FC", []],
    ["FC Cincinnati", "FC Cincinnati", ["Cincinnati"]],
    ["Colorado Rapids", "Colorado Rapids", []],
    ["Columbus Crew", "Columbus Crew", []],
    ["D.C. United", "D.C. United", ["DC United"]],
    ["FC Dallas", "FC Dallas", []],
    ["Houston Dynamo", "Houston Dynamo FC", []],
    ["Inter Miami", "Inter Miami CF", ["Miami"]],
    ["LA Galaxy", "LA Galaxy", ["Galaxy"]],
    ["LAFC", "Los Angeles FC", ["Los Angeles FC"]],
    ["Minnesota United", "Minnesota United FC", []],
    ["CF Montreal", "CF Montréal", ["Montreal", "Montréal"]],
    ["Nashville SC", "Nashville SC", ["Nashville"]],
    ["New England Revolution", "New England Revolution", ["New England"]],
    ["New York City FC", "New York City FC", ["NYCFC"]],
    ["New York Red Bulls", "New York Red Bulls", ["NY Red Bulls", "Red Bulls"]],
    ["Orlando City", "Orlando City SC", []],
    ["Philadelphia Union", "Philadelphia Union", []],
    ["Portland Timbers", "Portland Timbers", []],
    ["Real Salt Lake", "Real Salt Lake", []],
    ["San Diego FC", "San Diego FC", []],
    ["San Jose Earthquakes", "San Jose Earthquakes", []],
    ["Seattle Sounders", "Seattle Sounders FC", []],
    ["Sporting Kansas City", "Sporting Kansas City", []],
    ["St. Louis City", "St. Louis City SC", ["St Louis City"]],
    ["Toronto FC", "Toronto FC", ["Toronto"]],
    ["Vancouver Whitecaps", "Vancouver Whitecaps FC", ["Whitecaps"]],
  ],
  "Other": [
    ["Santos", "Santos FC", []],
    ["Al Nassr", "Al Nassr FC", ["Al-Nassr", "Al Nasr", "Al Nasser", "Al-Nasser"]],
  ],
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const headers = { "User-Agent": UA, "Api-User-Agent": UA }

async function getJson(url) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(url, { headers })
      if (res.ok) return await res.json()
    } catch {}
    await sleep(800 * (attempt + 1))
  }
  return null
}

// title -> image url (thumbnail preferred, 256px wide, else the original)
async function lookup(titles) {
  const found = new Map()
  for (let i = 0; i < titles.length; i += 20) {
    const batch = titles.slice(i, i + 20)
    const api =
      "https://en.wikipedia.org/w/api.php?action=query&format=json&redirects=1&prop=pageimages" +
      "&piprop=original%7Cthumbnail&pithumbsize=256&titles=" + encodeURIComponent(batch.join("|"))
    const data = await getJson(api)
    const q = data?.query
    if (!q) continue
    const hop = new Map()
    for (const n of q.normalized || []) hop.set(n.from, n.to)
    const redir = new Map()
    for (const r of q.redirects || []) redir.set(r.from, r.to)
    const byTitle = new Map(Object.values(q.pages || {}).map((p) => [p.title, p]))
    for (const t of batch) {
      let name = hop.get(t) || t
      name = redir.get(name) || name
      const page = byTitle.get(name)
      const url = page?.thumbnail?.source || page?.original?.source || ""
      if (url) found.set(t, url)
    }
    await sleep(300)
  }
  return found
}

const BAD_NAME = /(stadium|ground|park|arena|kit|shirt|jersey|squad|team|players|map|photo)/i
async function works(url) {
  try {
    const res = await fetch(url, { method: "HEAD", headers })
    return res.ok && String(res.headers.get("content-type") || "").startsWith("image/")
  } catch {
    return false
  }
}

const all = []
for (const [league, clubs] of Object.entries(LEAGUES)) for (const c of clubs) all.push({ league, label: c[0], title: c[1], aliases: c[2] })

console.log(`Looking up ${all.length} clubs...`)
const urls = await lookup(all.map((c) => c.title))

const good = []
const problems = []
let next = 0
async function worker() {
  while (next < all.length) {
    const c = all[next++]
    const url = urls.get(c.title)
    if (!url) { problems.push(`${c.label}: no logo found for article "${c.title}"`); continue }
    const file = decodeURIComponent(url.split("/").pop() || "")
    if (/\.(jpe?g|gif|webp)(\.png)?$/i.test(file) || BAD_NAME.test(file)) {
      problems.push(`${c.label}: the image looks like a photo, not a crest (${file})`)
      continue
    }
    if (!(await works(url))) { problems.push(`${c.label}: link does not load (${url})`); continue }
    good.push({ ...c, url })
    await sleep(120)
  }
}
await Promise.all([worker(), worker(), worker()])

const order = new Map(all.map((c, i) => [c.label, i]))
good.sort((a, b) => order.get(a.label) - order.get(b.label))
const body = good
  .map((c) => `  { label: ${JSON.stringify(c.label)}, league: ${JSON.stringify(c.league)}, aliases: ${JSON.stringify(c.aliases)}, url: ${JSON.stringify(c.url)} },`)
  .join("\n")
const stamp = new Date().toISOString().slice(0, 10)
writeFileSync(OUT, `// Generated by scripts/build-crests.mjs on ${stamp}. Do not edit by hand, run the script again.\nexport const CREST_DATA = [\n${body}\n]\n`)

console.log(`\nSaved ${good.length} of ${all.length} crests to ${OUT}`)
if (problems.length) {
  console.log(`\n${problems.length} need attention. Copy this list and send it to Claude:`)
  for (const p of problems) console.log(" - " + p)
}
