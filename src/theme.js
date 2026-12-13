const get = () => { try { return localStorage.getItem('efh_theme') } catch { return null } }
const set = t => {
  document.documentElement.dataset.theme = t
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#111318' : '#ffd21f')
}
set(get() || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'))
const b = document.createElement('button')
b.type = 'button'
b.className = 'theme-toggle'
const label = () => { b.textContent = document.documentElement.dataset.theme === 'dark' ? '☀️ Light' : '🌙 Dark' }
b.onclick = () => {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
  set(t); label()
  try { localStorage.setItem('efh_theme', t) } catch {}
}
label()
document.body.appendChild(b)
