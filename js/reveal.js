// Round 3 B-R4: rail rules draw on and photos clip in, once, when they scroll into view. Only things below the fold are hidden
// (so nothing flashes); reduced motion or no IntersectionObserver: nothing is hidden, nothing moves. Opacity, clip-path and one
// background-size only: no layout shift, no flashing.
const SEL = 'main .rail-head, main .offset-fig .frame, main .photo-band .frame, main .serve li .frame, main .need-card .fig';
if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const io = new IntersectionObserver((list) => {
    for (const e of list) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -10% 0px' });
  for (const el of document.querySelectorAll(SEL)) {
    if (el.getBoundingClientRect().top < innerHeight) continue;   // already on screen at load
    el.classList.add('rv');
    io.observe(el);
  }
}
