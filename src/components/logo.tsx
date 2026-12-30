/** A stock bar with its minimum line: the same mark the app uses to show every item's level. */
export const Logo = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 32 32" className={className} aria-hidden>
    <rect width="32" height="32" rx="8" fill="#1f5fd0" />
    <rect x="7" y="17" width="5" height="8" rx="1.5" fill="#fff" />
    <rect x="13.5" y="12" width="5" height="13" rx="1.5" fill="#fff" />
    <rect x="20" y="7" width="5" height="18" rx="1.5" fill="#fff" />
    <path d="M5 19.5h22" stroke="#1f5fd0" strokeWidth="1.6" />
  </svg>
);
