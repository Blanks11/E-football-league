import React from "react";

const P = {
  home: <path d="M12 2.8 2 11.6h3V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1v-8.4h3z" />,
  standings: (
    <>
      <rect x="3" y="12" width="5" height="9" rx="1" />
      <rect x="9.5" y="4" width="5" height="17" rx="1" />
      <rect x="16" y="8" width="5" height="13" rx="1" />
    </>
  ),
  matches: (
    <path
      fillRule="evenodd"
      d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 6 3.4 2.5-1.3 4h-4.2l-1.3-4z"
    />
  ),
  stats: <path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.3L5.8 21 7 14.2l-5-4.9 6.9-1z" />,
  bracket: (
    <path d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.2A5 5 0 0 1 13 14.9V17h3.5v3h-9v-3H11v-2.1A5 5 0 0 1 8.2 12H8a4 4 0 0 1-4-4V5h3zM6 7v1a2 2 0 0 0 1 1.7V7zm12 0h-1v2.7A2 2 0 0 0 18 8z" />
  ),
  more: (
    <>
      <circle cx="5" cy="12" r="2.2" />
      <circle cx="12" cy="12" r="2.2" />
      <circle cx="19" cy="12" r="2.2" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4.5" />
      <path d="M11 1h2v3h-2zm0 19h2v3h-2zM1 11h3v2H1zm19 0h3v2h-3zM4.2 5.6l1.4-1.4 2.1 2.1-1.4 1.4zm12.1 12.1 1.4-1.4 2.1 2.1-1.4 1.4zM5.6 19.8l-1.4-1.4 2.1-2.1 1.4 1.4zM17.7 7.7l-1.4-1.4 2.1-2.1 1.4 1.4z" />
    </>
  ),
  moon: <path d="M20.5 14.5A9 9 0 0 1 9.5 3.5a9 9 0 1 0 11 11z" />,
};

export default function NavIcon({ name, size = 19 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      {P[name] || P.more}
    </svg>
  );
}
