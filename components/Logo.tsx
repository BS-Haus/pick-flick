/** Pick Flick mark: a ticket stub with a play button punched out of it. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <path
        fill="var(--accent, #f5c451)"
        fillRule="evenodd"
        d="M14 8h36a6 6 0 0 1 6 6v10a8 8 0 0 0 0 16v10a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6V40a8 8 0 0 0 0-16V14a6 6 0 0 1 6-6Zm12.5 14.2v19.6c0 1.6 1.7 2.5 3 1.7l15.3-9.8a2 2 0 0 0 0-3.4L29.5 20.5c-1.3-.8-3 .1-3 1.7Z"
      />
    </svg>
  );
}

export function Logo({ size = 30 }: { size?: number }) {
  return (
    <span className="logo" style={{ fontSize: size * 0.72 }}>
      <LogoMark size={size} />
      <span>
        Pick<span className="logo-flick">Flick</span>
      </span>
    </span>
  );
}
