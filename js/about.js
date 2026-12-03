// About: tag each event row "Next" or "Recently" by its last day, in the site's own time zone (dates.js).
import { eventTags } from './dates.js';

const rows = [...document.querySelectorAll('[data-events] > li[data-last]')];
const tags = eventTags(rows.map((r) => r.dataset.last));
rows.forEach((r, i) => {
  const t = r.querySelector('[data-tag]');
  t.textContent = tags[i];
  t.hidden = !tags[i];
});
