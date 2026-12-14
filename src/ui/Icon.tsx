const paths = {
  register: <path d="M12 5v14M5 12h14" />,
  today: <path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  bottle: <path d="M9 2h6v3l2 3v13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V8l2-3zM7 12h10" />,
  person: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0" />,
  more: <path d="M5 12h.01M12 12h.01M19 12h.01" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M5 12l5 5 9-10" />,
  minus: <path d="M5 12h14" />,
  plus: <path d="M12 5v14M5 12h14" />,
  pencil: <path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4" />,
  truck: <path d="M3 7h13v10H3zM16 10h3l2 3v4h-5M7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" />,
  chevron: <path d="M9 6l6 6-6 6" />,
  trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13M9 7V4h6v3" />,
  search: <path d="M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM21 21l-4.5-4.5" />,
  back: <path d="M15 5l-7 7 7 7" />,
  log: <path d="M4 4h16v16H4zM8 9h8M8 13h8M8 17h5" />,
  restore: <path d="M4 12a8 8 0 1 0 3-6.2M4 4v4h4" />,
  report: <path d="M4 20h16M7 16v-5M12 16V6M17 16v-8" />,
  download: <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
  key: <path d="M15 4a5 5 0 1 1-3.9 8.1L4 19v2h3v-2h2v-2h2l1.1-1.1A5 5 0 0 1 15 4zM16.5 8.5h.01" />,
}

export type IconName = keyof typeof paths

export function Icon({ name, className = 'h-6 w-6' }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      {paths[name]}
    </svg>
  )
}

/** The app mark. A placeholder until the owner has a drawn logo. */
export function Logo() {
  return (
    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-white">
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden>
        <path d="M12 2.5c-.3 0-.6.2-.8.4C9.6 5 6 9.6 6 13.8 6 17.5 8.7 20.5 12 20.5s6-3 6-6.7c0-4.2-3.6-8.8-5.2-10.9-.2-.2-.5-.4-.8-.4zm-2.6 11.6c.4 0 .7.3.7.7 0 1.2.9 2.1 2.1 2.1.4 0 .7.3.7.7s-.3.7-.7.7c-2 0-3.5-1.6-3.5-3.5 0-.4.3-.7.7-.7z" />
      </svg>
    </span>
  )
}
