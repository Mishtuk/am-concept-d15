// Hotspots: real <button>s positioned over the canvas, projected from 3D anchors each rendered frame.
import * as THREE from 'three';

const v = new THREE.Vector3();

export class Hotspots {
  constructor(ui, t) {
    this.ui = ui;
    this.t = t;
    this.items = [];
    this.open = null;
    ui.cardClose.addEventListener('click', () => this.close(true));
    ui.card.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); this.close(true); } });
  }

  /** list: [{id,label,text,anchor:Vector3}] */
  set(list) {
    this.close(false);
    this.ui.hotspots.textContent = '';
    this.items = list.map((h, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tour-hot';
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-controls', this.ui.card.id);
      const dot = document.createElement('span');
      dot.className = 'tour-hot-dot';
      dot.setAttribute('aria-hidden', 'true');
      dot.textContent = String(i + 1);
      const lab = document.createElement('span');
      lab.className = 'tour-hot-l';
      lab.textContent = h.label;
      btn.append(dot, lab);
      btn.hidden = true;
      btn.addEventListener('click', () => (this.open && this.open.h === h ? this.close(false) : this.show(h, btn)));
      btn.addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.open) { e.stopPropagation(); this.close(true); } });
      this.ui.hotspots.appendChild(btn);
      return { h, btn, shown: false };
    });
  }

  show(h, btn) {
    if (this.open) this.open.btn.setAttribute('aria-expanded', 'false');
    this.open = { h, btn };
    btn.setAttribute('aria-expanded', 'true');
    this.ui.cardTitle.textContent = h.label;
    this.ui.cardBody.textContent = h.text;
    // Only phase-7 care hotspots link on, and only with a plain id; the form re-checks it against its own fixed list.
    const link = this.ui.cardLink;
    link.hidden = !(h.phases && h.phases.includes(7) && /^[a-c]-[a-z0-9]+$/.test(h.id));
    if (!link.hidden) {
      link.href = `/am-concept-d15/request-service.html?issue=${encodeURIComponent(h.id)}`;
      const vh = document.createElement('span');
      vh.className = 'tour-vh';
      vh.textContent = `: ${h.label}`;
      link.textContent = this.t.requestService;
      link.append(vh);
    }
    this.ui.card.hidden = false;
    this.ui.card.focus({ preventScroll: !this.ui.cardHosted });   // a card in the page's panel scrolls into view
  }

  close(returnFocus) {
    if (!this.open) return;
    const { btn } = this.open;
    btn.setAttribute('aria-expanded', 'false');
    this.open = null;
    this.ui.card.hidden = true;
    if (returnFocus && btn.isConnected && !btn.hidden) btn.focus({ preventScroll: true });
  }

  update(camera, w, h) {
    for (const it of this.items) {
      v.copy(it.h.anchor).project(camera);
      const vis = v.z < 1 && v.z > -1 && Math.abs(v.x) < 1.02 && Math.abs(v.y) < 1.02;
      if (vis !== it.shown) { it.btn.hidden = !vis; it.shown = vis; }
      if (vis) it.btn.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`;
    }
  }
}
