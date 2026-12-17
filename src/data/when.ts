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

/**
 * The first moment of a Business day and of the next one, as ISO times. Manila keeps UTC+8 all year, with no daylight
 * saving time, so a Business day is midnight to midnight at +08:00.
 */
export function businessDayRange(day: string): { start: string; end: string } {
  const start = new Date(`${day}T00:00:00+08:00`)
  return { start: start.toISOString(), end: new Date(start.getTime() + DAY_MS).toISOString() }
}

const hourFormat = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, hour: 'numeric' })

/** "7 PM", the hour heading of an Order, with plain spaces. */
export function hourText(at: Date): string {
  return hourFormat.format(at).replace(/\s/g, ' ')
}

/**
 * A time from the phone's copy as a Date. A time that came from the server can be Postgres text, such as
 * "2026-12-14 01:23:45.678Z" or "2026-12-14 01:23:45.678912+00", which Safari on an iPhone does not read.
 */
export function storedTime(text: string): Date {
  return new Date(text.replace(' ', 'T').replace(/(\.\d{3})\d+/, '$1').replace(/([+-]\d{2})$/, '$1:00'))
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
  return at ? `last changed${who} ${whenText(storedTime(at), now)}` : `last changed${who}`
}

/** "Last changed by Ben on Friday", to stand alone as a sentence. */
export function lastChangedSentence(item: LastChange, now: Date = new Date()): string {
  const text = lastChangedText(item, now)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** "9:30 AM by Ben", the Logged line of an Order or an Expense of today. */
export function loggedText(loggedAt: string, byName: string | null): string {
  return `${clockTime(storedTime(loggedAt))}${byName ? ` by ${byName}` : ''}`
}

/**
 * The Logged line of an entry with a Business day (#97): "9:30 AM by Ben" when staff logged it on that day, else
 * "Dec 14, 9:30 AM by Ben", the day of typing.
 */
export function loggedForDayText(loggedAt: string, byName: string | null, day: string): string {
  const at = storedTime(loggedAt)
  const text = loggedText(loggedAt, byName)
  return businessDay(at) === day ? text : `${shortDateFormat.format(at)}, ${text}`
}

/** "Today", "Yesterday", "Friday" within a week, else "Dec 4": the day heading of a list by Business day. */
export function dayHeading(at: Date, now: Date = new Date()): string {
  const text = whenText(at, now)
  if (text.startsWith('today')) return 'Today'
  if (text === 'yesterday') return 'Yesterday'
  return text.replace(/^on /, '')
}

const weekdayMonthDay = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })

/** A day as "Sat, Dec 12", whatever day today is, as in the lists of utang. */
export function dayLabel(day: string): string {
  return weekdayMonthDay.format(new Date(`${day}T00:00:00Z`))
}

/** The Business day `n` days after `day` (before, for a negative n). */
export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10)
}

/** The first moment of the first day and the first moment after the last day, as ISO times. */
export function daysRange(from: string, to: string): { start: string; end: string } {
  return { start: businessDayRange(from).start, end: businessDayRange(to).end }
}

const clock24Format = new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

/** "2026-12-09 09:00": the Business day and the 24-hour time in Manila. As text, it sorts in time order. */
export function sortableStamp(at: Date): string {
  return `${businessDay(at)} ${clock24Format.format(at)}`
}
