// Concept-site forms: validate in the browser, then show the "not sent" panel. Nothing leaves the page.
// Everything typed is written with textContent only, never innerHTML. Markup contract (pages):
//   <form class="form-form" data-form="service" data-team="the service team" novalidate>
//     <div class="err-summary" role="alert" hidden><p class="err-title" tabindex="-1"></p><ul></ul></div>
//     <div class="field"><label for="f-x">Label <span class="req">(required)</span></label>
//       <input id="f-x" name="x" data-rule="text|email|phone|zip|choice|files" data-min="10" data-err="Message." required>
//       <p class="err" id="f-x-err" hidden></p></div>
//     radio group: <fieldset class="field" role="radiogroup" data-group="urgency" data-rule="choice" data-err="..." data-required> ... <p class="err" hidden>
//     honeypot: <input class="hp" name="website" tabindex="-1" autocomplete="off">
//   </form>
// Optional pieces: <div data-emergency hidden> (shown while the "urgency" radio is "emergency"), <p data-issue-note hidden> (?issue= note).
// Step form (the bid): <form data-form="bid" ...> holds <nav data-progress hidden><ol><li><button data-goto="n">..</button></li>..</ol></nav>,
//   fieldsets <fieldset data-step="1..5"> (5 = review: <dl data-review>), each with <legend><h3 tabindex="-1">..</h3></legend>;
//   Back = [data-back] (type=button), Next / Send = type=submit ([data-next] / [data-send]). Without JS every step shows as one long form.
import { checkField, issueFromSearch, REVIEW, stepErrors, advance, goBack, canGo, firstBadStep } from './forms-core.js';

const SUMMARY = 'Please fix these before sending:';
const NOT_SENT = 'Not sent: this is a concept site';

const txt = (el, label) => {   // a label's own text without its (required) / hint children
  const c = el.cloneNode(true);
  c.querySelectorAll('.req, .hint, .vh').forEach((n) => n.remove());
  return c.textContent.replace(/\s+/g, ' ').trim() || label;
};

function el(tag, text, cls) {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}

function fieldsOf(form) {
  const out = [];
  const seen = new Set();
  for (const c of form.querySelectorAll('[data-rule], [data-group]')) {
    if (c.classList.contains('hp')) continue;
    const group = c.dataset.group || (c.type === 'radio' ? c.name : '');
    const name = group || c.name;
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const box = group ? form.querySelector(`[data-group="${CSS.escape(name)}"]`) || c.closest('fieldset') : c;
    const holder = c.closest('.field') || box;
    out.push({
      name, box, holder, group: !!group,
      rule: box.dataset.rule || c.dataset.rule || 'text',
      get required() { return group ? box.hasAttribute('data-required') : c.required; },   // live: an "Other" box turns required on and off
      min: Number(box.dataset.min || c.dataset.min) || 0,
      message: box.dataset.err || c.dataset.err || 'Check this field.',
      err: holder.querySelector('.err'),
      step: Number(box.closest('[data-step]')?.dataset.step) || 0,
      base: box.getAttribute('aria-describedby') || '',   // the hint's id, kept next to the error's
      first: group ? form.querySelector(`input[name="${CSS.escape(name)}"]`) : c,
    });
  }
  return out;
}

const isFiles = (f) => f.rule === 'files' || f.rule === 'resume';
function valueOf(f, form) {
  if (isFiles(f)) return [...(f.box.files || [])].map((x) => ({ name: x.name, type: x.type, size: x.size }));
  if (f.group) return form.querySelector(`input[name="${CSS.escape(f.name)}"]:checked`)?.value || '';
  return f.box.value;
}

function shown(f, form) {   // what the visitor sees, for the summary (never the raw markup)
  if (!f.group && f.box.disabled) return '';   // a hidden "Other" box is not part of the answer
  if (isFiles(f)) return [...(f.box.files || [])].map((x) => x.name).join(', ');
  if (f.group) {
    return [...form.querySelectorAll(`input[name="${CSS.escape(f.name)}"]:checked`)].map((r) => {   // radios give one answer, checkboxes several
      const l = r.closest('label');
      return (l?.querySelector('b') || { textContent: '' }).textContent.trim() || txt(l || r, r.value);
    }).join(', ');
  }
  if (f.box.tagName === 'SELECT') return f.box.value ? f.box.selectedOptions[0].textContent.trim() : '';
  return f.box.value.trim();
}

function setError(f, msg) {
  const ctl = f.box;
  if (msg) {
    f.err.textContent = `Error: ${msg}`;
    f.err.hidden = false;
    ctl.setAttribute('aria-invalid', 'true');
    ctl.setAttribute('aria-describedby', `${f.err.id || (f.err.id = `${f.name}-err`)} ${f.base}`.trim());
  } else {
    f.err.textContent = '';
    f.err.hidden = true;
    ctl.removeAttribute('aria-invalid');
    if (f.base) ctl.setAttribute('aria-describedby', f.base); else ctl.removeAttribute('aria-describedby');
  }
}

function initForm(form) {
  const fields = fieldsOf(form);
  const summary = form.querySelector('.err-summary');
  const team = form.dataset.team || 'the team';
  let tried = false;
  let panel = null;

  const run = (f) => {
    if (!f.group && f.box.disabled) { setError(f, ''); return ''; }   // hidden "Other" box: never checked
    const m = checkField(f.group ? f : { ...f, required: f.box.required }, valueOf(f, form)); setError(f, m); return m;
  };
  fields.forEach((f) => {
    f.box.addEventListener(f.group ? 'change' : 'blur', () => (tried || f.group ? run(f) : (f.box.value.trim() && run(f))));
    if (!f.group) f.box.addEventListener('input', () => { if (f.box.getAttribute('aria-invalid')) run(f); });
  });

  function showSummary(bad) {
    summary.querySelector('.err-title').textContent = SUMMARY;
    const ul = summary.querySelector('ul');
    ul.textContent = '';
    for (const f of bad) {
      const a = el('a', f.message);
      a.href = `#${f.first.id}`;
      a.addEventListener('click', (e) => { e.preventDefault(); f.first.focus(); });
      const li = el('li');
      li.append(a);
      ul.append(li);
    }
    summary.hidden = false;
    summary.querySelector('.err-title').focus();
  }

  function showSent() {
    panel = el('section', undefined, 'sent');
    panel.setAttribute('aria-labelledby', 'sent-h');
    const h = el('h2', NOT_SENT);
    h.id = 'sent-h';
    h.tabIndex = -1;
    const dl = el('dl');
    for (const f of fields) {
      const v = shown(f, form);
      if (!v) continue;
      const row = el('div');
      const lab = f.group ? f.holder.querySelector('legend') : form.querySelector(`label[for="${CSS.escape(f.box.id)}"]`);
      row.append(el('dt', lab ? txt(lab, f.name) : f.name), el('dd', v));
      dl.append(row);
    }
    const help = el('p', 'Need help now? Call ');
    const tel = el('a', '888-340-6900');
    tel.href = 'tel:+18883406900';
    help.append(tel, '.');
    const back = el('button', 'Edit the form', 'btn btn-2');
    back.type = 'button';
    back.addEventListener('click', () => {
      panel.remove(); panel = null; form.hidden = false;
      if (steps) steps.show(REVIEW, true); else (fields[0]?.first || form).focus();
    });
    panel.append(h, el('p', `On the live site, this would go straight to ${team}. Nothing has left your browser. Here is what you entered:`), dl, back, help);
    form.hidden = true;
    form.after(panel);
    h.focus();
  }

  const values = () => Object.fromEntries(fields.map((f) => [f.name, valueOf(f, form)]));

  // Step form: one fieldset visible at a time; all stay in the page, so Back/Next never lose what was typed.
  function initSteps() {
    const panes = [...form.querySelectorAll('[data-step]')];
    const goto = [...form.querySelectorAll('[data-goto]')];
    let cur = 1;
    let toReview = false;   // after "Change" on the review, Next returns straight to it
    form.classList.add('is-stepped');
    form.querySelector('[data-progress]').hidden = false;

    const renderReview = () => {
      const dl = form.querySelector('[data-review]');
      dl.textContent = '';
      for (const f of fields) {
        if (!f.group && f.box.disabled) continue;
        const lab = f.group ? f.holder.querySelector('legend') : form.querySelector(`label[for="${CSS.escape(f.box.id)}"]`);
        const name = lab ? txt(lab, f.name) : f.name;
        const change = el('button', 'Change', 'btn btn-2');
        change.type = 'button';
        change.append(el('span', `: ${name}`, 'vh'));
        change.addEventListener('click', () => { toReview = true; show(f.step, true); });
        const row = el('div');
        const v = shown(f, form);
        const dd = el('dd', v || 'Not given', v ? '' : 'none');
        row.append(el('dt', name), dd, el('dd', undefined, 'chg'));
        row.lastChild.append(change);
        dl.append(row);
      }
    };

    function show(n, focus) {
      cur = n;
      panes.forEach((p) => { p.hidden = Number(p.dataset.step) !== n; });
      goto.forEach((b) => {
        const i = Number(b.dataset.goto);
        b.disabled = !(i < n);
        if (i === n) { b.disabled = false; b.setAttribute('aria-current', 'step'); } else b.removeAttribute('aria-current');
      });
      if (n === REVIEW) renderReview();
      summary.hidden = true;
      if (focus) panes[n - 1].querySelector('legend h3').focus();
    }
    goto.forEach((b) => b.addEventListener('click', () => { const i = Number(b.dataset.goto); if (canGo(i, cur)) { toReview = false; show(i, true); } }));
    form.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => { toReview = false; show(goBack(cur), true); }));
    show(1, false);

    return {
      show,
      next() {   // Next (or Enter in a field): validate this step only
        tried = true;
        const errs = stepErrors(fields, values(), cur);
        fields.filter((f) => f.step === cur).forEach(run);
        const bad = fields.filter((f) => errs[f.name]);
        if (bad.length) { showSummary(bad); return; }
        const to = advance(cur, errs, toReview);
        if (to === REVIEW) toReview = false;
        show(to, true);
      },
      get onReview() { return cur === REVIEW; },
      recheck() {   // the safety net before sending: a step that no longer passes
        const s = firstBadStep(fields, values());
        if (!s) return true;
        show(s, false);
        const here = fields.filter((f) => f.step === s);
        showSummary(here.filter((f) => run(f)));
        return false;
      },
    };
  }
  const steps = form.querySelector('[data-step]') ? initSteps() : null;

  // "Other" choices: <div data-other-for="<name>" data-other-value="other" hidden> holds a text box that shows, and is
  // required, only while that choice is picked (select, radio or checkbox); hidden, it is disabled so it never counts.
  const others = [...form.querySelectorAll('[data-other-for]')];
  const syncOthers = () => others.forEach((box) => {
    const name = box.dataset.otherFor, want = box.dataset.otherValue || 'other';
    const sel = form.querySelector(`select[name="${CSS.escape(name)}"]`);
    const on = sel ? sel.value === want : !!form.querySelector(`input[name="${CSS.escape(name)}"][value="${CSS.escape(want)}"]:checked`);
    const input = box.querySelector('input, textarea');
    box.hidden = !on; input.disabled = !on; input.required = on;
    if (!on) setError(fields.find((f) => f.box === input) || { box: input, err: box.querySelector('.err'), base: '' }, '');
  });
  if (others.length) { syncOthers(); form.addEventListener('change', (e) => { if (others.some((b) => b.dataset.otherFor === e.target.name)) syncOthers(); }); }

  const emergency = form.querySelector('[data-emergency]');
  if (emergency) form.addEventListener('change', (e) => { if (e.target.name === 'urgency') emergency.hidden = e.target.value !== 'emergency'; });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (steps) {
      if (!steps.onReview) { steps.next(); return; }
      if (!steps.recheck()) return;
    } else {
      tried = true;
      const bad = fields.filter((f) => run(f));
      if (bad.length) { showSummary(bad); return; }
    }
    summary.hidden = true;
    if (form.querySelector('.hp')?.value) return;   // honeypot: a bot filled it; show nothing, send nothing
    showSent();
  });

  prefill(form);
}

// ?issue=<hotspot id> from the tour: exact match on the fixed list in forms-core; anything else is ignored and never shown.
async function prefill(form) {
  const note = form.querySelector('[data-issue-note]');
  const sel = form.querySelector('select[name="problem"]');
  const hit = issueFromSearch(location.search);
  if (!note || !sel || !hit) return;
  const opt = [...sel.options].find((o) => o.textContent.trim() === hit.type);
  if (!opt) return;
  sel.value = opt.value;
  let label = '';
  try {
    const data = await (await fetch('/am-concept-d15/data/tour.json')).json();
    label = data.buildings.flatMap((b) => b.hotspots || []).find((h) => h.id === hit.id)?.label || '';
  } catch { /* the note still shows, without the label */ }
  note.textContent = '';
  note.append(`From the virtual tour: ${label || hit.type}. We chose the type of problem for you; change it if it's wrong. `);
  const clear = el('button', 'Clear', 'btn btn-2');
  clear.type = 'button';
  clear.addEventListener('click', () => { sel.value = ''; note.hidden = true; history.replaceState(null, '', location.pathname); sel.focus(); });
  note.append(clear);
  note.hidden = false;
}

document.querySelectorAll('form[data-form]').forEach(initForm);
