/** 덕점판 마스코트 '덕이'. 이름의 '덕'에서 온 오리다. */
export function Duck({ className = '', mood = 'happy' }: { className?: string; mood?: 'happy' | 'oops' }) {
  return <svg className={`duck ${className}`} viewBox="0 0 140 150" aria-hidden="true" focusable="false">
    <g className="duck-feet" fill="#ff8a1f" stroke="#2a2350" strokeWidth="4" strokeLinejoin="round">
      <path d="M44 128v10H32q-4 7 4 7h20V128Z" />
      <path d="M82 128v10H70q-4 7 4 7h20V128Z" />
    </g>
    <path d="M20 92Q6 84 8 68q14 2 24 12Q36 64 46 58a34 34 0 1 1 54 0q18 12 18 38 0 38-50 38T20 92Z" fill="#ffd43b" stroke="#2a2350" strokeWidth="5" strokeLinejoin="round" />
    <path d="M27 104q8 26 41 26 44 0 46-32-12 20-46 20-28 0-41-14Z" fill="#f7b500" />
    <path d="M56 13q10-7 22-3" fill="none" stroke="#fff3b8" strokeWidth="6" strokeLinecap="round" />
    <path d="M70 5Q66-1 72-2M77 5q3-6 8-4" fill="none" stroke="#2a2350" strokeWidth="4" strokeLinecap="round" transform="translate(0 4)" />
    <path className="duck-wing" d="M34 88q20-10 36 2-2 22-20 22-14 0-16-24Z" fill="#ffe270" stroke="#2a2350" strokeWidth="4.5" strokeLinejoin="round" />
    {mood === 'happy'
      ? <g className="duck-eyes"><ellipse cx="74" cy="34" rx="5" ry="7" fill="#2a2350" /><ellipse cx="97" cy="34" rx="4.5" ry="7" fill="#2a2350" /><circle cx="76" cy="31" r="2" fill="#fff" /><circle cx="98.500" cy="31" r="1.800" fill="#fff" /></g>
      : <path d="m68 29 10 10m0-10L68 39m23-10 10 10m0-10L91 39" stroke="#2a2350" strokeWidth="4" strokeLinecap="round" />}
    <circle cx="64" cy="47" r="6" fill="#ff8fa3" opacity=".8" />
    <path d="M80 44q14-7 34 1 3 6-6 9-18 5-28-2-4-4 0-8Z" fill="#ff8a1f" stroke="#2a2350" strokeWidth="4.500" strokeLinejoin="round" />
    <path d="M84 49q12 3 24 0" fill="none" stroke="#2a2350" strokeWidth="3" strokeLinecap="round" />
  </svg>;
}
