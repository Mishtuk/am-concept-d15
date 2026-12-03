// Careers rules with no DOM, so tests can run them. Roles come from data/roles.json: [{ title, team: "field" | "office" }].
export const TEAMS = Object.freeze(['all', 'field', 'office']);
export const PAY_LINE = 'Pay depends on the role and your experience. We’ll go over it with you when we talk.';

/** "?team=field" -> a known team, else "all" (anything else is ignored, never echoed). */
export const teamFromQuery = (search) => {
  const t = new URLSearchParams(search).get('team');
  return TEAMS.includes(t) ? t : 'all';
};
export const queryForTeam = (t) => (t === 'all' || !TEAMS.includes(t) ? '' : `?team=${t}`);

/** Only well-formed rows survive; the rest of a bad file is dropped, not guessed at. */
export const cleanRoles = (data) => (Array.isArray(data) ? data : [])
  .filter((r) => r && typeof r.title === 'string' && r.title.trim() && r.title.length <= 120 && (r.team === 'field' || r.team === 'office'))
  .map((r) => ({ title: r.title.trim(), team: r.team, ...(typeof r.note === 'string' && r.note.trim() && r.note.length <= 160 ? { note: r.note.trim() } : {}) }));

export const filterRoles = (roles, team) => (team === 'all' ? roles : roles.filter((r) => r.team === team));
export const countLine = (n) => `Showing ${n} ${n === 1 ? 'role' : 'roles'}`;
export const teamLabel = (t) => (t === 'field' ? 'Field' : 'Office');
/** A stable option value for a role title. */
export const roleId = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
