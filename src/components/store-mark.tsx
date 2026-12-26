export function StoreMark() {
  return (
    <svg aria-hidden="true" viewBox="0 0 40 40" className="store-mark">
      <rect width="40" height="40" rx="14" fill="currentColor" />
      <g fill="none" stroke="var(--mark-ink)" strokeWidth="3.2" strokeLinecap="round">
        <path d="M12 14v15M28 14v15M12 21h16" />
        <path d="M16 14v-1a4 4 0 0 1 8 0v1" strokeWidth="2.3" />
      </g>
    </svg>
  );
}
