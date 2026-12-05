// Home hero mode, set before first paint so the page never jumps between layouts (hero-r3 section 2).
// build-scroll: the store builds as you scroll (motion allowed, viewport at least 560 px tall); build-tap: reduced motion
// or a short viewport, tap the dots. Neither class (no JS): the static stacked version. hero.js keeps it current.
(function () {
  var d = document.documentElement;
  var rm = matchMedia('(prefers-reduced-motion: reduce)').matches || d.getAttribute('data-motion') === 'off';
  var scroll = !rm && innerHeight >= 560;
  d.classList.add(scroll ? 'build-scroll' : 'build-tap');
  // tap mode shows the finished-store still first (the LCP): fetch it now at high priority. Scroll mode draws the inline
  // blueprint instead, so the still keeps loading="lazy" there and is never downloaded while hidden (audit-1 S8).
  if (!scroll) {
    var l = document.createElement('link');
    l.rel = 'preload'; l.as = 'image'; l.type = 'image/webp'; l.fetchPriority = 'high'; l.setAttribute('fetchpriority', 'high');
    l.setAttribute('imagesrcset', '/am-concept-d15/media/model-a-6-480.webp 480w, /media/model-a-6-960.webp 960w, /media/model-a-6-1600.webp 1600w');
    l.setAttribute('imagesizes', '(min-width: 1100px) 58vw, 100vw');
    document.head.appendChild(l);
  }
})();
