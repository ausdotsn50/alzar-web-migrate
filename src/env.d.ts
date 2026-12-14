interface ImportMetaEnv {
  /** Set by the build from the date and a counter, for example "2026.12.13-2". */
  readonly VITE_APP_VERSION?: string
  /** Only in the last build at an old address: the new address, for example "https://alzar.web.app". */
  readonly VITE_MOVED_TO?: string
}
