export default function Crown() {
  return (
    <svg className="crown" viewBox="0 0 32 26" width="18" height="15" role="img" aria-label="Leader">
      <defs><linearGradient id="crownGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe98a" /><stop offset="1" stopColor="#e0a100" /></linearGradient></defs>
      <path d="M3 20 1.500 7 9.500 12 16 2 22.500 12 30.500 7 29 20Z" fill="url(#crownGold)" stroke="#8a5d00" strokeWidth="1.200" strokeLinejoin="round" />
      <rect x="3" y="20.500" width="26" height="4" rx="1.500" fill="#e0a100" stroke="#8a5d00" />
      <circle cx="16" cy="15" r="2.600" fill="#d7263d" /><circle cx="8.500" cy="16.500" r="1.600" fill="#1d4ed8" /><circle cx="23.500" cy="16.500" r="1.600" fill="#1d4ed8" />
    </svg>
  )
}
