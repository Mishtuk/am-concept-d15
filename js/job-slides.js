// Tour side panel photos for the current building type + phase, from jobs.json: a slideshow (the same markup slides.js drives),
// or one photo you can open. Nothing here when no job has a photo for that building and phase: the caller keeps its nmboc.com photos.
import { jobOf, jobLine, tourPhotos, srcsetOf, midSrc } from './viewer-core.js';

const SIZES = '(min-width: 1100px) 33vw, (min-width: 640px) 50vw, 100vw';
const ICON = { prev: 'M15 5l-7 7 7 7', next: 'M9 5l7 7-7 7', pause: 'M8 5v14M16 5v14' };
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const svg = (d) => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', d); s.append(p);
  return s;
};
function picture(photo, eager) {
  const pic = el('picture');
  const src = el('source');
  src.type = 'image/webp'; src.srcset = srcsetOf(photo); src.sizes = SIZES;
  const img = new Image();
  img.src = midSrc(photo); img.alt = photo.alt || ''; img.decoding = 'async'; img.draggable = false;
  if (!eager) img.loading = 'lazy';
  if (photo.width && photo.height) { img.width = photo.width; img.height = photo.height; }
  pic.append(src, img);
  return pic;
}
const focusVars = (photo) => `--fx:${photo.fx ?? 50}%;--fy:${photo.fy ?? 50}%`;

/**
 * The photos for a building type + phase as { node, captions } or null. `node` is a bare slideshow ([data-slides], the markup
 * fill-photos writes) when there are two or more, else one photo inside a button that opens the viewer. Each photo's caption is
 * its job ("Anchor store, Sunnyside NY"); the slideshow rewrites the figure caption from data-cap.
 */
export function jobPhotoNode(index, building, phase) {
  const list = tourPhotos(index, building, phase);
  if (!list.length) return null;
  const capOf = (p) => jobLine(jobOf(index, p.slug));
  if (list.length === 1) {
    const b = el('button', 'photo-open');
    b.type = 'button';
    b.dataset.slug = list[0].slug;
    b.setAttribute('aria-label', `Open the photo viewer: ${capOf(list[0])}`);
    b.setAttribute('style', focusVars(list[0]));
    b.append(picture(list[0], true));
    return { node: b, caption: capOf(list[0]), count: 1 };
  }
  const root = el('div', 'slides slides--loop slides-bare');   // a panel photo stands alone: the loop class (refine-2 4.2)
  root.setAttribute('data-slides', ''); root.setAttribute('data-play', 'loop');
  const vp = el('div', 'slides-vp');
  vp.setAttribute('role', 'region'); vp.setAttribute('aria-roledescription', 'carousel'); vp.setAttribute('aria-label', 'Photos from jobs like this one'); vp.tabIndex = 0;
  vp.setAttribute('aria-description', 'Press Enter to open the photo viewer.');
  const ctl = el('div', 'slides-ctl');   // [prev][pause][next], shown on hover/focus, always on touch
  const play = el('button', 'slides-play');
  play.type = 'button'; play.setAttribute('aria-label', 'Pause slideshow'); play.hidden = true; play.append(svg(ICON.pause));
  const track = el('ul', 'slides-track');
  track.setAttribute('aria-live', 'off');
  list.forEach((p, i) => {
    const li = el('li', i ? 'slide' : 'slide is-on');
    li.setAttribute('role', 'group'); li.setAttribute('aria-roledescription', 'slide'); li.setAttribute('aria-label', `${i + 1} of ${list.length}`);
    li.dataset.slug = p.slug; li.dataset.cap = capOf(p);
    li.setAttribute('style', focusVars(p));
    if (i) {   // slides 2+ wait inside a template until slides.js asks for them
      li.setAttribute('aria-hidden', 'true'); li.setAttribute('inert', '');
      const t = document.createElement('template');
      t.content.append(picture(p, false));
      li.append(t);
    } else li.append(picture(p, true));
    track.append(li);
  });
  const mk = (dir) => { const b = el('button', `slides-${dir}`); b.type = 'button'; b.hidden = true; b.setAttribute('aria-label', dir === 'prev' ? 'Previous photo' : 'Next photo'); b.append(svg(ICON[dir])); return b; };
  ctl.append(mk('prev'), play, mk('next'));
  vp.append(ctl, track);
  root.append(vp);
  return { node: root, caption: capOf(list[0]), count: list.length };
}

/** "Select a photo to see the rest of that job." under the panel photo, so the click is not a surprise. */
export const openHint = () => el('p', 'photo-hint', 'Select a photo to see the rest of that job and related work.');
