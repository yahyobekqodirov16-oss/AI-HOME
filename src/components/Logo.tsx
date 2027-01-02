/** The brandbook's mark: the walls of a room, an open door and one tile of terracotta. */
export const Logo = () => (
  <div className="logo">
    <svg viewBox="0 0 64 64" width="34" height="34" fill="none" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <rect width="64" height="64" rx="16" fill="#0b6e7f" />
      <g transform="translate(8 8)">
        <rect x="13.5" y="13.5" width="9" height="9" rx="1.5" fill="#c45e30" />
        <path d="M22 40H8V8h32v32h-4" stroke="#fff" strokeWidth="4" />
        <path d="M22 40V26a14 14 0 0 1 14 14" stroke="#fff" strokeWidth="2.5" />
      </g>
    </svg>
    <span>AI HOME</span>
  </div>
);
