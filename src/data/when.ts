// Words for when something happened, by Business day in Philippine time.
import type { LastChange } from './station'

const ZONE = 'Asia/Manila'
const dayFormat = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' })
const timeFormat = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, hour: 'numeric', minute: '2-digit' })
const weekdayFormat = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, weekday: 'long' })
const shortDateFormat = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, month: 'short', day: 'numeric' })

const DAY_MS = 86_400_000

/** The Business day of a moment, as "2026-12-14". A Business day runs from midnight to midnight in Asia/Manila. */
export function businessDay(at: Date): string {
  return dayFormat.format(at)
}

/** "8:30 AM", with plain spaces. */
export function clockTime(at: Date): string {
  return timeFormat.format(at).replace(/\s/g, ' ')
}

/** "today at 8:30 AM", "yesterday", "on Friday" within a week, else "on Dec 4". */
export function whenText(at: Date, now: Date = new Date()): string {
  const days = Math.round((Date.parse(businessDay(now)) - Date.parse(businessDay(at))) / DAY_MS)
  if (days <= 0) return `today at ${clockTime(at)}`
  if (days === 1) return 'yesterday'
  if (days < 7) return `on ${weekdayFormat.format(at)}`
  return `on ${shortDateFormat.format(at)}`
}

/** "last changed by Ben on Friday". The name is left out until the Staff member names have synced. */
export function lastChangedText({ last_changed_by_name: name, last_changed_at: at }: LastChange, now: Date = new Date()): string {
  const who = name ? ` by ${name}` : ''
  return at ? `last changed${who} ${whenText(new Date(at), now)}` : `last changed${who}`
}

/** "Last changed by Ben on Friday", to stand alone as a sentence. */
export function lastChangedSentence(item: LastChange, now: Date = new Date()): string {
  const text = lastChangedText(item, now)
  return text.charAt(0).toUpperCase() + text.slice(1)
}
