export default function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size * 0.9} viewBox="0 0 100 90" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="logoGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#b5ecaa" />
          <stop offset="1" stopColor="#7fc47a" />
        </linearGradient>
      </defs>
      <circle cx="38" cy="58" r="30" fill="url(#logoGrad)" />
      <ellipse cx="62" cy="38" rx="26" ry="30" fill="#8ad087" opacity="0.9" />
      <circle cx="68" cy="60" r="20" fill="#78bb74" opacity="0.8" />
    </svg>
  )
}
