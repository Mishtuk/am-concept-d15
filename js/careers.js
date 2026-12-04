// Careers: roles from data/roles.json (text via textContent), Field / Office filter (?team=), "Apply" preselects the role.
import { teamFromQuery, queryForTeam, cleanRoles, filterRoles, countLine, teamLabel, roleId } from './careers-core.js';

const list = document.querySelector('[data-roles]');
const count = document.querySelector('[data-count]');
const empty = document.querySelector('[data-empty]');
const select = document.querySelector('select[name="role"]');
const radios = [...document.querySelectorAll('.filter input[name="team"]')];
const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };

let roles = [];
try { roles = cleanRoles(await (await fetch('/am-concept-d15/data/roles.json')).json()); } catch { /* shows the empty state */ }

for (const r of roles) {   // the form's Role list: General interest + every role
  const o = el('option', r.title);
  o.value = roleId(r.title);
  select.append(o);
}

function apply(team, push) {
  const rows = filterRoles(roles, team);
  list.textContent = '';
  for (const r of rows) {
    const li = el('li');
    const info = el('div');
    const h = el('h3');
    // no line starts with "/am-concept-d15/", and no break after the hyphen in "Construction-Service" (a word joiner, which breaks only as a last resort at 200% text; owner item 10)
    h.textContent = r.title.replace(/ \/ /g, ' / ').replace('Construction-Service', 'Construction-⁠Service');
    info.append(h, el('p', teamLabel(r.team), 'label'));
    if (r.note) info.append(el('p', r.note, 'role-note'));
    const b = el('button', 'Apply', 'btn btn-2');
    b.type = 'button';
    b.append(el('span', `: ${r.title}`, 'vh'));
    b.addEventListener('click', () => {
      select.value = roleId(r.title);
      const head = document.getElementById('apply-h');
      head.scrollIntoView({ block: 'start' });
      head.focus();
    });
    li.append(info, b);
    list.append(li);
  }
  count.textContent = roles.length ? countLine(rows.length) : '';
  empty.hidden = rows.length > 0;
  list.hidden = rows.length === 0;
  for (const r of radios) r.checked = r.value === team;
  if (push) history.replaceState(null, '', location.pathname + queryForTeam(team) + location.hash);
}
radios.forEach((r) => r.addEventListener('change', () => apply(r.value, true)));
apply(teamFromQuery(location.search), false);
