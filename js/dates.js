// Dates in NMBOC's own time zone (Ivyland, PA), never the visitor's or the machine's. Pure, so tests can pin "now".
export const SITE_TZ = 'America/New_York';

/** "YYYY-MM-DD" for the instant `now` as seen in `tz`. */
export const todayIn = (now = new Date(), tz = SITE_TZ) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

/** About page event rows: an event is "Recently" once its last day is before today, else it can be "Next". */
export const isPast = (lastDay, today = todayIn()) => lastDay < today;

/** Tags for the About event rows, in page order: "Recently" once past; "Next" on the first one still ahead; none on later ones. */
export function eventTags(lastDays, today = todayIn()) {
  let next = true;
  return lastDays.map((d) => {
    if (isPast(d, today)) return 'Recently';
    if (next) { next = false; return 'Next'; }
    return '';
  });
}
