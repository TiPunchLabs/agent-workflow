// Agent Mission Workflow bindings for the TiPunch mods. Canonical copy:
// herdr-app/shared/amw.js in the agent-workflow repo; install.sh copies it into
// each tp-* mod (Herdr mods cannot import across mod folders). Do not edit the copies.
//
// Roles come only from herdr-core terminal labels written by `bin/aw herdr …`:
//   amw.role    pilot | worker | reviewer
//   amw.name    agent name (pilotage, exec-…, review)
//   amw.mission mission id (on the pilot: the active mission shown by the panels)
//   amw.root    on the pilot: folder holding the generated .amw-herdr.json

export const ROLE_GROUPS = [
  ["pilot", "Pilote"],
  ["worker", "Workers"],
  ["reviewer", "Revue"],
  ["unassigned", "À affecter"],
];
export const PILOT_TITLE = "Poste de pilotage";
export const STATUS_TEXT = {working: "En cours", idle: "Disponible", blocked: "Réponse attendue", done: "Terminé", offline: "Hors ligne"};

/** Labels of a terminal, never null. */
export function labelsOf(term) {
  return (term && typeof term.labels === "object" && term.labels) || {};
}

/** Strip a remote `machine/` prefix so ids compare with core labels. */
function localId(id) {
  const s = String(id || "");
  return s.includes("/") ? s.slice(s.lastIndexOf("/") + 1) : s;
}

/**
 * Who is who in one space, from terminals() labels joined with agents() status.
 * Returns {pilot, stale, problem, members, root, mission}; `problem` is
 * null | "none" | "stale" | "multiple". Never infers a pilot from anything but labels.
 */
export function roster(terms, agents, spaceId) {
  const sid = localId(spaceId);
  const inSpace = (terms || []).filter(t => localId(labelsOf(t)["herdr.space"]) === sid);
  const live = inSpace.filter(t => t.state === "live");
  const pilots = live.filter(t => labelsOf(t)["amw.role"] === "pilot");
  const stalePilots = inSpace.filter(t => t.state !== "live" && labelsOf(t)["amw.role"] === "pilot");
  const pilot = pilots.length === 1 ? pilots[0] : null;
  const problem = pilots.length > 1 ? "multiple" : pilot ? null : stalePilots.length ? "stale" : "none";
  const byAddress = new Map((agents || []).filter(a => a.space === spaceId).map(a => [a.address, a]));
  const members = [];
  const seen = new Set();
  const add = (address, term, agent) => {
    if (seen.has(address)) return;
    seen.add(address);
    const l = labelsOf(term);
    let role = ["pilot", "worker", "reviewer"].includes(l["amw.role"]) ? l["amw.role"] : "unassigned";
    if (role === "pilot" && pilot?.address !== address) role = "unassigned";
    members.push({
      address, role, agent: agent || null,
      name: l["amw.name"] || "",
      mission: l["amw.mission"] || "",
      status: agent ? agent.status : "offline",
      program: agent?.program?.name || agent?.app || term?.program?.name || "Terminal",
      tab: agent?.tab || localId(l["herdr.tab"]),
      tabName: agent?.tab_name || "",
      paneName: agent?.pane_name || "",
    });
  };
  const termByAddress = new Map(live.map(t => [t.address, t]));
  for (const a of byAddress.values()) add(a.address, termByAddress.get(a.address), a);
  for (const t of live) if (labelsOf(t)["amw.role"]) add(t.address, t, null);
  const source = pilot || (pilots.length ? null : stalePilots[stalePilots.length - 1]) || null;
  const sl = labelsOf(source);
  return {
    pilot, problem, members,
    stale: stalePilots.map(t => t.address),
    pilots: pilots.map(t => t.address),
    root: typeof sl["amw.root"] === "string" && sl["amw.root"].startsWith("/") ? sl["amw.root"] : "",
    mission: sl["amw.mission"] || "",
  };
}

/** One short French line telling the owner how to recover from a pilot problem. */
export function pilotHint(r) {
  if (r.problem === "multiple") return "Plusieurs pilotes étiquetés (" + r.pilots.join(", ") + ") : lancer « bin/aw herdr pilot <t> » depuis le bon terminal.";
  if (r.problem === "stale") return "Pilote " + r.stale.join(", ") + " arrêté. Dans le nouveau terminal du pilote : « bin/aw herdr pilot ».";
  if (r.problem === "none") return "Aucun pilote actif (jamais enregistré ou arrêté). Dans le terminal du pilote : « bin/aw herdr pilot ».";
  return "";
}

/** The card title: the pilot's fixed title, else the workflow name, never the terminal title. */
export function cardTitle(m) {
  if (m.role === "pilot") return PILOT_TITLE;
  return m.name || m.paneName || m.tabName || m.address;
}

/** Where the panels read .amw-herdr.json: the pilot's amw.root, else the space folder. */
export function dataRoot(r, space) {
  return r.root || (space && !space.machine ? (space.folder || "").replace(/\/+$/, "") : "");
}

/**
 * Read <root>/.amw-herdr.json and pick the active mission.
 * `read` is herdr's readTextFile. Resolves {key, data, mission, error}; never rejects.
 */
export async function loadMission(read, root, missionId) {
  const key = JSON.stringify([root, missionId]);
  if (!root) return {key, data: null, mission: null, error: ""};
  try {
    const raw = await read(root + "/.amw-herdr.json");
    if (raw == null) return {key, data: null, mission: null, error: ""};
    const data = JSON.parse(raw);
    return {key, data, mission: activeMission(data, missionId), error: ""};
  } catch {
    return {key, data: null, mission: null, error: "Lecture impossible de " + root + "/.amw-herdr.json."};
  }
}

export const LOAD_LIMIT_MS = 10000;

/**
 * One load at a time per panel, without freezing: start() returns null while a load runs,
 * unless it has run longer than `limitMs`; then one retry starts, its ticket marked `stale`
 * (the panel says so), and the late answer of the old load is dropped by finish().
 * The herdr bridge cannot cancel a read, so an unresolved one stays in flight: at most two
 * reads are outstanding (the hung one and one retry); no further retry until one settles.
 * No timer needed. Call finish() for every settled load, current or not.
 */
export function loadGuard(now = () => Date.now(), limitMs = LOAD_LIMIT_MS) {
  let gen = 0, since = 0, pending = false, outstanding = 0;
  return {
    start() {
      if (pending && (now() - since < limitMs || outstanding >= 2)) return null;
      const stale = pending;
      pending = true;
      since = now();
      outstanding++;
      return {id: ++gen, stale};
    },
    finish(ticket) {
      outstanding--;
      if (ticket.id !== gen) return false;
      pending = false;
      return true;
    },
    outstanding: () => outstanding,
    /** True when a load is overdue and no retry can start (two reads outstanding). */
    stalled: () => pending && outstanding >= 2 && now() - since >= limitMs,
  };
}

export function staleState(key) {
  return {key, data: null, mission: null, error: "Lecture sans réponse depuis " + LOAD_LIMIT_MS / 1000 + " s, nouvel essai…"};
}

export const STALLED_ERROR = "Lecture sans réponse, nouvel essai impossible : 2 lectures en attente.";

export function stalledState(key) {
  return {key, data: null, mission: null, error: STALLED_ERROR};
}

/**
 * One panel refresh for the current focus `key`. Starts a load when the guard allows it;
 * when the guard is stalled, the CURRENT focus gets an explicit stalled state (the guard is
 * never reset on a focus change, so the two-read bound holds). `load()` must not reject;
 * `apply(state, cx)` gets cx = null when called synchronously; `spawn(fn)` runs fn(cx) async.
 */
export function guardedRefresh(guard, current, key, load, apply, spawn) {
  const ticket = guard.start();
  if (!ticket) {
    if (guard.stalled() && !(current?.key === key && current.error === STALLED_ERROR)) apply(stalledState(key), null);
    return;
  }
  if (ticket.stale) apply(staleState(key), null);
  spawn(async cx => {
    const next = await load();
    if (guard.finish(ticket)) apply(next, cx);
  });
}

const DIALOG_LABEL = "Dialogue bloqué";

function plural(n, word) {
  return n + " " + word + (n > 1 ? "s" : "");
}

/**
 * R2, live half: the only place deciding that a live agent waits for the owner.
 * Published items (decisions, mission states, pilot messages) are classified only by bin/aw
 * attention_items(); agent states change between publications, so they are classified here.
 * `blocked` (a trust, permission or question dialog) → one "dialog" item. Every other state —
 * working, idle, done, offline, or a state this code does not know — is not waiting: the Team
 * panel shows it. Returns an item or null.
 */
export function liveWaiting(member, missions, labels) {
  if (!member || member.status !== "blocked") return null;
  return {
    kind: "dialog", label: labels?.dialog || DIALOG_LABEL, mission: member.mission || "",
    project: missions?.[member.mission]?.project || "", text: "Réponse attendue · " + cardTitle(member),
    address: member.address, since: typeof member.agent?.since === "number" ? member.agent.since : null,
  };
}

/**
 * What waits for the owner, for the decision zone: the published attention list (bin/aw)
 * plus live dialogs (liveWaiting). Items of the focused mission come first, then items with
 * no mission, then the others; nothing is dropped. A payload without `attention` (written
 * before schema 3) asks for a republish instead of claiming nothing waits.
 * Returns {items, summary, outdated}.
 */
export function attentionView(data, focusId, members) {
  const missions = data && typeof data.missions === "object" && data.missions || {};
  const labels = data && typeof data.attention_labels === "object" && data.attention_labels || {};
  const outdated = !!data && typeof data === "object" && !Array.isArray(data.attention);
  const published = outdated ? [] : data ? data.attention.filter(i => i && typeof i.text === "string") : [];
  const dialogs = (members || []).map(a => liveWaiting(a, missions, labels)).filter(Boolean);
  const rank = i => i.mission && i.mission === focusId ? 0 : i.mission ? 2 : 1;
  const items = [...dialogs, ...published].map((i, n) => [rank(i), n, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
  if (outdated) return {items, outdated, summary: "Données à republier : bin/aw herdr publish"};
  if (!items.length) return {items, outdated, summary: "Rien en attente"};
  const projects = new Set(items.map(i => i.project).filter(Boolean));
  const count = k => items.filter(i => i.kind === k).length;
  const parts = [[count("decision"), "décision"], [count("dialog"), "dialogue"], [count("message"), "message"],
    [items.length - count("decision") - count("dialog") - count("message"), "mission"]].filter(([n]) => n).map(([n, w]) => plural(n, w));
  return {items, outdated, summary: plural(items.length, "élément") + " en attente · " + plural(projects.size, "projet") + " — " + parts.join(", ")};
}

/** One line for an item: project · mission slug · text (decision id and recommendation kept; `withId` false: shown apart). */
export function attentionLine(i, withId = true) {
  const slug = i.mission ? i.mission.slice(i.mission.indexOf("/") + 1) : "";
  const text = (withId && i.id ? i.id + " — " : "") + i.text + (i.recommendation ? " (reco : " + i.recommendation + ")" : "");
  return [i.project, slug, text].filter(Boolean).join(" · ");
}

/** How long « copié » shows after a decision id is copied. */
export const COPIED_MS = 1500;

/**
 * The text one click on a decision's id puts on the clipboard (owner scope change 2026-12-11): the
 * recorded id without edge spaces, the same in every panel and view. "" when the item is not a
 * decision or has no id.
 */
export function copyableId(i) {
  return i?.kind === "decision" && typeof i.id === "string" ? i.id.trim() : "";
}

/**
 * A published mission by id: open (`missions`) first, else recently closed (`closed`, report
 * access only, absent from payloads written before it). Lists and counters read `missions` only.
 */
function publishedMission(data, id) {
  if (!id || !data || typeof data !== "object") return null;
  for (const key of ["missions", "closed"]) {
    const map = data[key];
    if (map && typeof map === "object" && map[id] && typeof map[id] === "object") return map[id];
  }
  return null;
}

/** The active mission's record from a generated .amw-herdr.json (or a legacy single-mission file). */
export function activeMission(data, missionId) {
  if (!data || typeof data !== "object") return null;
  if (data.missions && typeof data.missions === "object") return publishedMission(data, missionId);
  return typeof data.title === "string" ? data : null;
}

/**
 * Criteria of every published mission, for the Validation overview. The only place that
 * counts, groups, sorts and filters them; the mod only renders the result.
 * - A criterion needs a string `label`; its status is `passed`, `failed`, or else `pending`.
 * - Order: the focused mission, then the others by project then id; `on_hold` missions last.
 * - `todoOnly` keeps pending and failed criteria in `shown`; counts always cover all of them.
 * - A mission with no criterion stays in the list (`counts.total === 0`) and is counted in
 *   `totals.without`; the summary says so instead of hiding it.
 * Returns {summary, totals: {missions, criteria, passed, pending, failed, without},
 * groups: [{id, project, title, status, focused, onHold, counts: {total, passed, pending,
 * failed}, shown: [{id, label, status, evidence}]}]}.
 */
export function criteriaOverview(data, focusId, todoOnly) {
  const missions = data && typeof data === "object" && data.missions && typeof data.missions === "object" ? data.missions : {};
  const totals = {missions: 0, criteria: 0, passed: 0, pending: 0, failed: 0, without: 0};
  const groups = Object.entries(missions).filter(([, m]) => m && typeof m === "object").map(([id, m]) => {
    const all = (Array.isArray(m.criteria) ? m.criteria : []).filter(c => typeof c?.label === "string").map(c => ({
      id: typeof c.id === "string" ? c.id : "", label: c.label,
      status: c.status === "passed" || c.status === "failed" ? c.status : "pending",
      evidence: typeof c.evidence === "string" ? c.evidence : "",
    }));
    const counts = {total: all.length, passed: 0, pending: 0, failed: 0};
    for (const c of all) counts[c.status]++;
    totals.missions++;
    totals.criteria += counts.total;
    totals.passed += counts.passed;
    totals.pending += counts.pending;
    totals.failed += counts.failed;
    if (!counts.total) totals.without++;
    return {
      id, counts, project: typeof m.project === "string" ? m.project : "",
      title: typeof m.title === "string" && m.title ? m.title : id,
      status: typeof m.status === "string" ? m.status : "",
      focused: !!focusId && id === focusId, onHold: m.status === "on_hold",
      shown: todoOnly ? all.filter(c => c.status !== "passed") : all,
    };
  });
  const rank = g => g.focused ? 0 : g.onHold ? 2 : 1;
  groups.sort((a, b) => rank(a) - rank(b) || a.project.localeCompare(b.project) || a.id.localeCompare(b.id));
  const parts = [plural(totals.criteria, "critère"), totals.passed + " OK", totals.pending + " à faire"];
  if (totals.failed) parts.push(totals.failed + " en échec");
  if (totals.without) parts.push(plural(totals.without, "mission") + " sans critères");
  return {groups, totals, summary: totals.missions ? parts.join(" · ") : "Aucune mission publiée"};
}

/** One short line for a mission group: "3/5 OK", plus failures when there are some. */
export function criteriaRatio(counts) {
  return counts.passed + "/" + counts.total + " OK" + (counts.failed ? " · " + counts.failed + " en échec" : "");
}

// ---------------------------------------------------------------------------
// S2 — native layout (tipunch-native). Everything below is pure or takes the host
// functions as arguments, so it runs under node --test. Mods opt in with props.native.

/** True when the mod copy belongs to the S2 layout (tipunch-native sets props.native). */
export function isNative(props) {
  return !!props && props.native === true;
}

/** Strip trailing slashes ("/" stays "/"). */
function trimPath(p) {
  const s = String(p || "");
  return s.length > 1 ? s.replace(/\/+$/, "") : s;
}

/** True when `path` is `root` or inside it, on path-segment boundaries ("/a" does not hold "/a-b"). */
export function withinFolder(path, root) {
  const p = trimPath(path), r = trimPath(root);
  if (!p || !r || !p.startsWith("/") || !r.startsWith("/")) return false;
  return p === r || p.startsWith(r === "/" ? "/" : r + "/");
}

export const SELECTED_KEY = "amw.selected";

/**
 * The mission the panels show. A click stores {id, base} in shared state (UI state only);
 * it wins while `base` is still the pilot's amw.mission and the mission is still published
 * (open, or among the recently closed ones). A later `bin/aw herdr focus` (another pilot
 * mission) or a mission no longer published falls back to the pilot's mission, without
 * writing anything. Returns {id, source: "click"|"pilot"|"none"}.
 */
export function selectedMission(value, pilotMission, data) {
  const pilot = typeof pilotMission === "string" ? pilotMission : "";
  if (value && typeof value === "object" && typeof value.id === "string" && value.id
    && (value.base || "") === pilot && publishedMission(data, value.id)) return {id: value.id, source: "click"};
  if (pilot && publishedMission(data, pilot)) return {id: pilot, source: "pilot"};
  if (pilot && !data) return {id: pilot, source: "pilot"};
  return {id: "", source: "none"};
}

/** The shared value a click on mission `id` stores. */
export function selectionValue(id, pilotMission) {
  return {id: String(id || ""), base: typeof pilotMission === "string" ? pilotMission : ""};
}

/** Folder a mission's work happens in: its worktree, else its project's path, else "". */
export function expectedFolder(data, id) {
  const m = data?.missions?.[id];
  if (!m) return "";
  if (typeof m.worktree === "string" && m.worktree.startsWith("/")) return trimPath(m.worktree);
  const p = data?.projects?.[m.project]?.path;
  return typeof p === "string" && p.startsWith("/") ? trimPath(p) : "";
}

/**
 * What the native Files and Changes tabs show compared with the selected mission.
 * `where` = {folder, on}: the folder those mods resolve (pane cwd, else focused cwd, else
 * space folder) and its machine. The most specific published mission folder holding `folder`
 * owns it. Returns {state, folder, expected, executors, sharedWith}; state is one of
 * none | remote | unknown | match | shared | mismatch.
 */
export function nativeContext(where, selectedId, data, members) {
  const folder = trimPath(where?.folder);
  const base = {folder, expected: "", executors: [], sharedWith: 0};
  if (!selectedId) return {...base, state: "none"};
  // roster() lists live terminals only: a worker without a detected agent program is still focusable.
  const executors = (members || []).filter(m => m.role === "worker" && m.mission === selectedId)
    .map(m => ({address: m.address, name: m.name || m.address}));
  if (where?.on) return {...base, executors, state: "remote"};
  const expected = expectedFolder(data, selectedId);
  if (!expected || !folder) return {...base, expected, executors, state: "unknown"};
  const ids = Object.keys(data?.missions || {});
  const owners = ids.map(id => [id, expectedFolder(data, id)]).filter(([, f]) => f && withinFolder(folder, f));
  const longest = Math.max(-1, ...owners.map(([, f]) => f.length));
  const best = owners.filter(([, f]) => f.length === longest);
  if (best.some(([id]) => id === selectedId)) {
    const sharedWith = best.length - 1;
    return {...base, expected, executors, sharedWith, state: sharedWith ? "shared" : "match"};
  }
  return {...base, expected, executors, state: "mismatch"};
}

/** The French line tp-context shows for a nativeContext() result (never names the mission on a mismatch). */
export function nativeContextLine(c) {
  const f = c.folder || "?";
  switch (c.state) {
    case "none": return "Files/Changes montrent " + f + " (aucune mission sélectionnée)";
    case "remote": return "Files/Changes montrent un dossier distant (" + f + ") : comparaison impossible";
    case "unknown": return "Dossier de la mission inconnu ; Files/Changes montrent " + f;
    case "match": return "Files/Changes : " + f + " = dossier de la mission";
    case "shared": return "Files/Changes : " + f + " = dossier du projet, partagé avec " + plural(c.sharedWith, "autre mission");
    default: return c.executors.length
      ? "Files/Changes montrent " + f + ", pas " + c.expected
      : "Aucun terminal pour cette mission : Files/Changes montrent " + f;
  }
}

const ACTIVE_STATUSES = new Set(["in_progress", "in_review", "correcting"]);

/**
 * Header counters, each from one explicit field (s2a-design.md §6). A field missing from the
 * data gives null (shown "—"), never 0. `view` is attentionView(); `members` roster().members.
 */
export function metricsView(data, view, members) {
  const missions = data && typeof data.missions === "object" && data.missions ? Object.values(data.missions).filter(m => m && typeof m === "object") : null;
  const workers = (members || []).filter(m => m.role === "worker");
  const items = view?.items || [];
  return {
    open: missions ? missions.length : null,
    active: missions ? missions.filter(m => ACTIVE_STATUSES.has(m.status)).length : null,
    blocked: missions ? missions.filter(m => m.status === "blocked").length : null,
    attention: data && !view?.outdated ? items.length : null,
    waitingMissions: data && !view?.outdated ? new Set(items.map(i => i.mission).filter(Boolean)).size : null,
    decisions: missions ? missions.reduce((n, m) => n + (Array.isArray(m.decisions) ? m.decisions.length : 0), 0) : null,
    workers: workers.length,
    working: workers.filter(m => m.status === "working").length,
    done: Number.isInteger(data?.counts?.done) ? data.counts.done : null,
  };
}

/** Short header pieces for metricsView(): [[text, emphasis]]; null counts read "—". */
export function metricsParts(m, short = false) {
  const n = v => v == null ? "—" : String(v);
  if (short) return [
    [n(m.open) + " ouv.", false],
    [n(m.blocked) + " bloq.", !!m.blocked],
    [m.working + "/" + m.workers + " act.", false],
    [n(m.done) + " term.", false],
  ];
  return [
    [n(m.open) + " ouvertes", false],
    [n(m.blocked) + " bloquée" + (m.blocked > 1 ? "s" : ""), !!m.blocked],
    [m.working + "/" + m.workers + " workers actifs", false],
    [n(m.done) + " terminées", false],
  ];
}

/**
 * Papier top bar compaction (charter « Bandeau » and layout rule: when space runs out, compact the
 * margins, then the secondary labels; attention and the column buttons stay). The bar shows the logo
 * only (mission 2026-12-19-amw-topbar-name): no expanded name and no PD-17 credit; the wordmark keeps
 * both in its accessible name and tooltip.
 * Width thresholds of the bar, measured with the vendored fonts on the fixture strings: the full bar
 * needs about 875 px, about 840 px with 8 px margins. Tiers: 0 full; 1 margins 8 px; 2 + short counter
 * labels. At every tier the session text truncates with an ellipsis and the counters clip last, so the
 * right column button never leaves the window. Nothing persisted is hidden: the counters option keeps
 * its effect at every width.
 */
export const BAR_TIERS = [920, 880];
export function barTier(width) {
  if (!(width > 0)) return 0;
  return BAR_TIERS.filter(w => width < w).length;
}

/**
 * Left-column list: projects that have open missions, their missions (selected and waiting
 * ones flagged), and how many other onboarded projects have none. Order: project id, then
 * mission id. `waitingCount` = the mission's attention items (same count as attentionCounts()).
 * Returns {groups: [{project, missions: [{id, title, status, decisions, waiting, waitingCount,
 * selected}]}], idleProjects}.
 */
export function missionList(data, selectedId, items) {
  const missions = data && typeof data.missions === "object" && data.missions || {};
  const waiting = {};
  for (const i of items || []) if (i.mission) waiting[i.mission] = (waiting[i.mission] || 0) + 1;
  const byProject = new Map();
  for (const [id, m] of Object.entries(missions)) {
    if (!m || typeof m !== "object") continue;
    const p = typeof m.project === "string" ? m.project : "";
    if (!byProject.has(p)) byProject.set(p, []);
    byProject.get(p).push({
      id, title: typeof m.title === "string" && m.title ? m.title : id, status: typeof m.status === "string" ? m.status : "",
      decisions: Array.isArray(m.decisions) ? m.decisions.length : 0, waiting: !!waiting[id], waitingCount: waiting[id] || 0,
      selected: id === selectedId,
    });
  }
  const groups = [...byProject.entries()].sort((a, b) => a[0].localeCompare(b[0]))
    .map(([project, list]) => ({project, missions: list.sort((a, b) => a.id.localeCompare(b.id))}));
  const known = data && typeof data.projects === "object" && data.projects ? Object.keys(data.projects) : null;
  return {groups, idleProjects: known ? known.filter(p => !byProject.has(p)).length : null};
}

/**
 * Artifacts the Report tab can show for a mission folder, probed with readTextFile (no folder
 * listing exists): report.md, then review-N.md / review-N-claude.md for N = 1.. until both are
 * missing (at most 9), latest first, then mission.md. Resolves [{key, label, path, text}].
 */
export async function reportSources(read, dir) {
  const d = trimPath(dir);
  if (!d.startsWith("/") || d.split("/").includes("..")) return [];
  const get = async name => {
    try { const text = await read(d + "/" + name); return typeof text === "string" ? text : null; } catch { return null; }
  };
  // Reviews live in reviews/ since LIGHT-02 (the reviewer's only writable folder), before beside the report.
  const getReview = async key => {
    for (const name of ["reviews/" + key + ".md", key + ".md"]) {
      const text = await get(name);
      if (text != null) return {path: d + "/" + name, text};
    }
    return null;
  };
  const out = [];
  const report = await get("report.md");
  if (report != null) out.push({key: "report", label: "Rapport", path: d + "/report.md", text: report});
  const reviews = [];
  for (let n = 1; n <= 9; n++) {
    const codex = await getReview("review-" + n), claude = await getReview("review-" + n + "-claude");
    if (codex == null && claude == null) break;
    if (codex != null) reviews.push({key: "review-" + n, label: "Revue " + n, ...codex});
    if (claude != null) reviews.push({key: "review-" + n + "-claude", label: "Revue " + n + " (Claude)", ...claude});
  }
  out.push(...reviews.reverse());
  const mission = await get("mission.md");
  if (mission != null) out.push({key: "mission", label: "Mission", path: d + "/mission.md", text: mission});
  return out;
}

export const DATA_FILE = ".amw-herdr.json";

// One object per evaluation of this file: a hot reload (install.sh, any save) evaluates it again.
const BUILD = {};

/**
 * The lifetime of one mod copy (AC-29). Every wait a copy starts goes through it, so all of them
 * can be released at once: `end()` resolves the copy's pending sleeps (cancelling their timer) and
 * settles its `wait()` promises; loops see `dead` after their await and return without
 * touching `cx`. `end()` is called from the View's `close(cx)` (pane, layout slot, overlay, quit)
 * and, for a hot reload (no close), by the next build's first copy through `globalThis`.
 * `key` names the mod; copies of an older build under the same key are ended.
 */
export function copyLife(key) {
  const all = (globalThis.__amwLife ??= {});
  const prev = all[key];
  if (prev && prev.build !== BUILD) for (const c of [...prev.copies]) c.end();
  if (!all[key] || all[key].build !== BUILD) all[key] = {build: BUILD, copies: new Set()};
  const copies = all[key].copies;
  const pending = new Set();
  const life = {
    dead: false,
    end() {
      if (life.dead) return;
      life.dead = true;
      for (const stop of [...pending]) stop();
      pending.clear();
      copies.delete(life);
    },
    /** Resolves after `ms`, or at once when the copy ends; never leaves a timer behind. */
    sleep(cx, ms) {
      if (life.dead) return Promise.resolve();
      return new Promise(resolve => {
        let task = null;
        const stop = () => { pending.delete(stop); task?.cancel?.(); task = null; resolve(); };
        pending.add(stop);
        task = cx.timer.after(ms, () => stop());
      });
    },
    /** `promise` behind a script promise that settles with `onEnd` when the copy ends. */
    wait(promise, onEnd) {
      return new Promise((resolve, reject) => {
        if (life.dead) return resolve(onEnd);
        const stop = () => { pending.delete(stop); resolve(onEnd); };
        pending.add(stop);
        Promise.resolve(promise).then(v => { pending.delete(stop); resolve(v); }, e => { pending.delete(stop); reject(e); });
      });
    },
  };
  copies.add(life);
  return life;
}

export const POLL_MS = 3000;

/**
 * Keeps a panel's data current: every POLL_MS while the window is visible, re-reads
 * <root>/.amw-herdr.json and calls `changed(cx)` when its text differs from the last one seen (the
 * first read counts as a change: a write just after the first render load is not missed)
 * (the mod marks itself dirty and its render loads). AC-29 attempt 3: no watchFolder. A task
 * waiting on a host call (watchFolder, cx.sleep, nextCommand) is reported stranded on reload and
 * close even behind a script promise (sandbox probe c1b), while a cancellable timer is not; the
 * watch was also silent for the first session after install.sh (report R5). Returns the copy's
 * lifetime: the mod's close(cx) calls `end()`.
 */
export function followData(host, cx, rootOf, changed, key = "amw") {
  const life = copyLife(key);
  if (host.checking?.()) return life;
  cx.spawn(async cx => {
    let seen = null;
    for (;;) {
      await life.sleep(cx, POLL_MS);
      if (life.dead) return;
      const root = rootOf();
      if (!root || host.window?.()?.visible === false) continue;
      let text = null;
      try { text = await life.wait(host.readTextFile(root + "/" + DATA_FILE), null); } catch { text = ""; }
      if (life.dead) return;
      const mark = root + "\n" + (text ?? "");
      if (mark !== seen) changed(cx);
      seen = mark;
    }
  });
  return life;
}

export const MISSION_STATUS_TEXT = {
  framing: "cadrage", planned: "prévue", in_progress: "en cours", in_review: "en revue", correcting: "corrections",
  awaiting_decision: "décision attendue", blocked: "bloquée", on_hold: "en pause", done: "close",
};

/** A path for a narrow column: home as "~", and only the last `keep` segments after "…/". */
export function shortPath(path, home = "", keep = 3) {
  let p = trimPath(path);
  const h = trimPath(home);
  if (h && h !== "/" && withinFolder(p, h)) p = "~" + p.slice(h.length);
  const parts = p.split("/");
  return parts.length > keep + 1 ? "…/" + parts.slice(-keep).join("/") : p;
}

/**
 * The same facts as nativeContextLine(), split for the 320 px column: a short headline, then the
 * folder Files/Changes show (always named) and, when it is not the mission's, the mission folder.
 * Returns {headline, warn, shown, expected}; shown/expected are "" when not relevant.
 */
export function nativeContextRows(c, home = "") {
  const heads = {
    none: "Aucune mission sélectionnée", remote: "Dossier distant : comparaison impossible",
    unknown: "Dossier de la mission inconnu", match: "Files/Changes = dossier de la mission",
    shared: "Files/Changes = dossier du projet, partagé avec " + plural(c.sharedWith, "autre mission"),
    mismatch: c.executors?.length ? "Files/Changes ≠ dossier de la mission" : "Aucun terminal pour cette mission",
  };
  const differs = c.state === "mismatch";
  return {
    headline: heads[c.state] || heads.mismatch,
    warn: differs || c.state === "unknown" || c.state === "remote",
    shown: "Files/Changes montrent " + (shortPath(c.folder, home) || "?"),
    expected: differs && c.expected ? "Mission : " + shortPath(c.expected, home) : "",
  };
}

// ---------------------------------------------------------------------------
// S3 — Attention Center (tp-attention), header trigger and notifications (tp-brand), markers
// (tp-missions). Everything derives from ONE attentionView(); nothing here decides that an item
// waits (bin/aw attention_items() and liveWaiting() do). Pure, run under node --test.

export const ATTENTION_MOD = "tp-attention";
/** The one entry point of the Attention Center: header, toast action, S4 palette. */
export const OPEN_CENTER = {name: "mod.open", args: {name: ATTENTION_MOD}};

/*
 * Navigation entry points (S3, for S4's palette and any other caller). Pure descriptors: a command
 * is {name, args}, run with `run(c.name, c.args)` (runCommands below); a shared write is
 * {key, value}, applied with `setShared(w.key, w.value)`. Only navigation and UI state: never a
 * label, a file, the registry or keystrokes. The center uses these same functions.
 */

/** UI state read by the Attention Center: the attentionKey() of the item to show (decision view). */
export const PICK_KEY = "amw.attention.pick";
/** Context tabs the center and S4 can show (S2 stack "context" in tipunch-native). */
export const CONTEXT_TABS = {report: "ctx-report", validation: "ctx-validation"};

/** Focus the live pilot of a roster(); null when there is none (never another agent). */
export function focusPilotCommand(r) {
  const address = r?.pilot?.address;
  return address ? {name: "agent.focus", args: {terminal: address}} : null;
}

/** Focus one terminal (a blocked agent's dialog), by its address `t<N>`; null without one. */
export function focusAgentCommand(address) {
  return typeof address === "string" && address ? {name: "agent.focus", args: {terminal: address}} : null;
}

/** Show the mission context column on tab `report` or `validation`; [] for any other tab. */
export function contextCommands(tab) {
  const child = CONTEXT_TABS[tab];
  return child ? [{name: "layout.show", args: {id: "validation"}}, {name: "layout.select", args: {stack: "context", child}}] : [];
}

/** Select mission `id` in the S2 panels (same write as a click in 04 — Missions). */
export function selectMissionWrite(id, pilotMission) {
  return {key: SELECTED_KEY, value: selectionValue(id, pilotMission)};
}

/** Ask the center to show decision `id` of `mission`: write it, then run OPEN_CENTER if the center is closed. */
export function pickDecisionWrite(mission, id) {
  return {key: PICK_KEY, value: attentionKey({kind: "decision", mission, id})};
}

/** Runs command descriptors in order with the host's run(); skips nulls. */
export function runCommands(run, commands) {
  for (const c of [].concat(commands)) if (c) run(c.name, c.args);
}

/** A short stable hash of a text (djb2, base 36). */
function hashText(text) {
  let h = 5381;
  for (const ch of String(text || "")) h = ((h * 33) ^ ch.codePointAt(0)) >>> 0;
  return h.toString(36);
}

/**
 * Stable identity of an attention item, shared by notification dedup and the « nouveau » marker.
 * decision d|mission|id · message s|at|mission|hash(text) · live dialog a|address ·
 * mission-level item m|mission|kind.
 */
export function attentionKey(i) {
  if (!i) return "";
  if (i.kind === "decision") return "d|" + (i.mission || "") + "|" + (i.id || "");
  if (i.kind === "message") return "s|" + (i.at || "") + "|" + (i.mission || "") + "|" + hashText(i.text);
  if (i.kind === "dialog") return "a|" + (i.address || "");
  return "m|" + (i.mission || "") + "|" + (i.kind || "");
}

/**
 * Counts of one attentionView(): the header shows `total`, the center lists `total` rows, the
 * missions column marks byMission[id]; `general` holds items without a mission.
 * total === general + sum(byMission) by construction. Null when the view has no data.
 */
export function attentionCounts(view) {
  if (!view || view.outdated) return null;
  const byMission = {};
  let general = 0;
  for (const i of view.items) {
    if (i.mission) byMission[i.mission] = (byMission[i.mission] || 0) + 1;
    else general++;
  }
  return {total: view.items.length, byMission, general};
}

/**
 * Center groups, independent of the selection: items without a mission first (« Général »), then
 * by project id, then mission id — the order of the missions column. Inside a group the view's
 * order holds (live dialog, decisions in registry order, mission-level item).
 * Returns [{key, project, mission, title, items}].
 */
export function attentionGroups(view, data) {
  const missions = data && typeof data.missions === "object" && data.missions || {};
  const groups = new Map();
  for (const i of view?.items || []) {
    const id = i.mission || "";
    if (!groups.has(id)) {
      const m = missions[id];
      groups.set(id, {
        key: id || "general", mission: id, project: id ? (i.project || m?.project || "") : "",
        title: id ? (typeof m?.title === "string" && m.title ? m.title : id) : "Général", items: [],
      });
    }
    groups.get(id).items.push(i);
  }
  return [...groups.values()].sort((a, b) => (a.mission ? 1 : 0) - (b.mission ? 1 : 0)
    || a.project.localeCompare(b.project) || a.mission.localeCompare(b.mission));
}

// Same pattern as OPENED_AT_RE in bin/aw: bounded month, day, hour, minute, second and offset.
export const ISO_TIME = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])T([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?(Z|[+-]([01]\d|2[0-3]):[0-5]\d)$/;

/** Start of the owner's wait in ms: a message's `at`, a decision's `opened_at`; else null. Never an agent time. */
export function waitStart(i) {
  const v = i?.kind === "message" ? i.at : i?.kind === "decision" ? i.opened_at : "";
  const m = typeof v === "string" ? ISO_TIME.exec(v) : null;
  if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  if (y < 1) return null;  // year 0000: Python datetime has no year 0
  if (new Date(Date.UTC(y, mo - 1, d)).getUTCDate() !== d) return null;  // 2026-02-30: no such day (as Python)
  const ms = Date.parse(v);
  return Number.isFinite(ms) ? ms : null;
}

/** "12 min", "3 h", "2 j", "moins d'une minute" for a duration in ms ("" when negative). */
export function durationText(ms) {
  if (!(ms >= 0)) return "";
  const min = Math.floor(ms / 60000);
  if (min < 1) return "moins d'une minute";
  if (min < 60) return min + " min";
  const h = Math.floor(min / 60);
  return h < 48 ? h + " h" : Math.floor(h / 24) + " j";
}

/** "en attente depuis 12 min", or "" without a reliable start (or a start in the future). */
export function waitText(i, now) {
  const start = waitStart(i);
  if (start == null || start > now + 60000) return "";
  return "en attente depuis " + durationText(Math.max(0, now - start));
}

/** For a live dialog only: the agent's own state time (Herdr AgentInfo.since), labelled as such. */
export function agentStateText(i, now) {
  if (i?.kind !== "dialog" || typeof i.since !== "number" || i.since > now + 60000) return "";
  return "agent bloqué depuis " + durationText(Math.max(0, now - i.since)) + " (état Herdr)";
}

/** Kinds that notify (s3a-design §8.2). Live dialogs do not: Herdr notifies them natively. */
export const NOTIFY_KINDS = new Set(["decision", "blocked", "awaiting_decision", "owner", "message"]);
export const NOTIFY_TIMEOUT_MS = 60000;
/*
 * The shipped toast mod colours its dot by level (error → blocked, warning → working, success → done,
 * info → accent). In the TiPunch themes « blocked » is the lime of items waiting for the owner and
 * « done » is neutral white: decisions, blocked and owner missions get the lime dot, messages a
 * neutral one. The level is used for its colour only; AMW toasts carry no error or success meaning.
 */
export const URGENT_LEVEL = "error";
export const MESSAGE_LEVEL = "success";
const MESSAGE_KEYS_KEPT = 50;

/**
 * One notification decision per read. `stored` = keys already notified (null: never stored, the
 * first read only seeds them, so an existing backlog is never notified). Returns {toast, known}:
 * `toast` = notify() argument or null; `known` = keys to store. Decision and mission keys that left
 * are dropped (a reopened decision is a new request); message keys are kept (the 5 published
 * messages can bring an older one back after a --clear), the latest MESSAGE_KEYS_KEPT only.
 * `enabled` false keeps the keys current without a toast. Call only with loaded, current data.
 */
export function notifyPlan(items, stored, enabled = true) {
  const present = new Map();
  for (const i of items || []) if (NOTIFY_KINDS.has(i.kind)) present.set(attentionKey(i), i);
  if (!Array.isArray(stored)) return {toast: null, known: [...present.keys()]};
  const before = new Set(stored);
  const fresh = [...present.entries()].filter(([k]) => !before.has(k)).map(([, i]) => i);
  const messages = [...new Set([...stored.filter(k => k.startsWith("s|")), ...[...present.keys()].filter(k => k.startsWith("s|"))])]
    .sort().reverse().slice(0, MESSAGE_KEYS_KEPT);
  const known = [...messages, ...[...present.keys()].filter(k => !k.startsWith("s|"))];
  if (!enabled || !fresh.length) return {toast: null, known};
  const urgent = fresh.some(i => i.kind !== "message");
  const what = i => (i.label || i.kind) + (i.project ? " — " + i.project : "");
  const toast = fresh.length === 1
    ? {title: "AMW · " + what(fresh[0]), body: fresh[0].text}
    : {title: "AMW · " + fresh.length + " nouvelles demandes", body: fresh.map(what).join(" · ")};
  return {toast: {...toast, level: urgent ? URGENT_LEVEL : MESSAGE_LEVEL, ...(urgent ? {timeout: NOTIFY_TIMEOUT_MS} : {}), action: OPEN_CENTER}, known};
}

/** Parses a stored JSON key list; null when absent or unreadable (treated as never stored). */
export function parseKeys(text) {
  try { const v = JSON.parse(text); return Array.isArray(v) && v.every(k => typeof k === "string") ? v : null; } catch { return null; }
}

/** localStorage key of a per-data-root key set (switching spaces never mixes two registries). */
export function keysSlot(prefix, root) {
  return prefix + ":" + (root || "");
}

const DECISION_FIELDS = [["recommendation", "recommandation"], ["alternative", "alternative"], ["consequences", "conséquences"]];

/**
 * The decision behind a decision item, from the published mission (never invented):
 * {id, question, recommendation, alternative, consequences, evidence, opened_at, missing}.
 * `missing` lists the French names of the empty fields among recommendation, alternative,
 * consequences. Null when the item is not a decision or the decision is no longer published.
 */
export function decisionDetail(data, i) {
  if (i?.kind !== "decision") return null;
  const list = data?.missions?.[i.mission]?.decisions;
  const d = Array.isArray(list) ? list.find(x => x && x.id === i.id) : null;
  if (!d) return null;
  const str = k => typeof d[k] === "string" ? d[k].trim() : "";
  const out = {id: str("id"), question: str("question") || i.text || "", evidence: str("evidence"), opened_at: str("opened_at")};
  for (const [k] of DECISION_FIELDS) out[k] = str(k);
  out.missing = DECISION_FIELDS.filter(([k]) => !out[k]).map(([, name]) => name);
  return out;
}

/** One French line for the empty fields of a decision ("" when nothing is missing). */
export function missingLine(names) {
  if (!names?.length) return "";
  return "Non enregistré" + (names.length > 1 ? "es" : "e") + " : " + names.join(", ") + ".";
}

/*
 * S4 — native command palette. Entries live in mods/tp-brand/mod.json; the four that need live
 * state reach tp-brand's one listener as `tp-brand.<command>` and are mapped here to navigation
 * descriptors (the S3 whitelist) and an optional toast. Nothing here runs, writes or picks.
 */
export const PALETTE_COMMANDS = ["pilot", "missions", "validation", "report"];
export const STATS_MOD = "tp-stats";
export const OPEN_STATS = {name: "mod.open", args: {name: STATS_MOD}};
const NOT_NATIVE = {title: "AMW", body: "Commande AMW disponible seulement dans le layout TiPunch natif (tipunch-native)."};

/**
 * What a palette command does now: {commands, toast}. `native`: tipunch-native copy; `r`: roster();
 * `selected`: shared(SELECTED_KEY); `data`: the published data. Never another agent than the pilot,
 * never an arbitrary mission: the context views resolve the mission with selectedMission().
 */
export function paletteAction(command, {native, r, selected, data} = {}) {
  if (!PALETTE_COMMANDS.includes(command)) return {commands: [], toast: null};
  if (!native) return {commands: [], toast: NOT_NATIVE};
  if (command === "pilot") {
    const c = focusPilotCommand(r);
    return c ? {commands: [c], toast: null}
      : {commands: [], toast: {title: "AMW · pilote introuvable", body: r ? pilotHint(r) || "Aucun pilote actif." : "Aucun pilote actif."}};
  }
  if (command === "missions") return {commands: [{name: "layout.show", args: {id: "sidebar"}}], toast: null};
  const commands = contextCommands(command);
  if (command === "report" && selectedMission(selected, r?.mission || "", data).source === "none")
    return {commands, toast: {title: "AMW · aucune mission sélectionnée", body: "Choisis une mission dans 04 — MISSIONS."}};
  return {commands, toast: null};
}

/** "il y a 3 j" style age of a YYYY-MM-DD day at `now` (ms); "" when unknown or in the future. */
export function dayAge(day, now) {
  const t = typeof day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(day + "T00:00:00") : NaN;
  if (!Number.isFinite(t) || t > now) return "";
  return Math.floor((now - t) / 86400000) + " j";
}

const STATUS_WORDS = {in_progress: "en cours", planned: "prévue", in_review: "en revue", correcting: "en correction",
  on_hold: "en pause", blocked: "bloquée", awaiting_decision: "décision attendue"};

/** Attention breakdown rows for tp-stats: bar on estimated minutes when split, observed apart. */
function breakdownRows(rows, split) {
  const bar = r => (split ? r.estimated_minutes : r.minutes) || 0;
  const max = Math.max(1, ...rows.map(bar));
  return rows.map(r => ({
    label: r.label, share: bar(r) / max,
    value: (split ? r.estimated_minutes : r.minutes) + " min",
    extra: (split && r.observed_minutes ? "+ " + r.observed_minutes + " min observées · " : "")
      + r.entries + " sollicitation" + (r.entries > 1 ? "s" : ""),
  }));
}

/**
 * Display model of the published `stats` block (tp-stats). Pure: numbers only from the block,
 * null → {value: null, reason} shown « indisponible », never 0. Returns {state, ...}: state is
 * "absent" (no data), "error" (stats null with stats_error), "old" (no stats block) or "ok".
 */
export function statsView(data, now) {
  if (!data || typeof data !== "object") return {state: "absent"};
  if (!("stats" in data)) return {state: "old"};
  const st = data.stats;
  if (!st || typeof st !== "object") return {state: "error", reason: String(data.stats_error || "statistiques non calculées")};
  const un = st.unavailable || {};
  const m = st.missions || {};
  const att = st.attention || {};
  const statusParts = Object.entries(m.by_status || {}).filter(([k]) => k !== "done")
    .map(([k, v]) => v + " " + (STATUS_WORDS[k] || k) + (v > 1 && STATUS_WORDS[k] && !STATUS_WORDS[k].includes(" ") ? "s" : ""));
  const maxProject = Math.max(1, ...(st.projects || []).map(p => p.total || 0));
  const kinds = Object.entries(att.by_kind || {}).map(([kind, v]) => ({...v, kind}))
    .sort((a, b) => b.minutes - a.minutes || a.kind.localeCompare(b.kind));
  const weeks = att.by_week || [];
  const projectRows = (st.projects || []).filter(p => p.attention_entries)
    .map(p => ({label: p.id, entries: p.attention_entries, minutes: p.attention_minutes,
      estimated_minutes: p.attention_estimated_minutes, observed_minutes: p.attention_observed_minutes}));
  // Visual review 1 (F1): estimated and observed minutes never share a bar. A bin/aw that
  // publishes no split keeps the totals, labelled as such.
  const split = [...kinds, ...weeks, ...projectRows].every(r => Number.isFinite(r.estimated_minutes) && Number.isFinite(r.observed_minutes));
  return {
    state: "ok",
    counters: [
      {label: "OUVERTES", value: Number.isInteger(m.active) ? m.active : null, note: statusParts.join(" · ")},
      {label: "TERMINÉES", value: Number.isInteger(m.done) ? m.done : null, note: ""},
      {label: "ABANDONNÉES", value: m.abandoned ?? null, note: m.abandoned == null ? "indisponible : " + (un.abandoned || "aucune source") : ""},
    ],
    active: (st.active || []).map(a => ({
      id: a.id, project: a.project, status: STATUS_WORDS[a.status] || a.status, blocked: a.status === "blocked",
      opened: a.opened_on ? "ouverte le " + a.opened_on + (dayAge(a.opened_on, now) ? " (" + dayAge(a.opened_on, now) + ")" : "") : "date d'ouverture inconnue",
      activity: a.last_activity ? "dernière activité " + String(a.last_activity).slice(0, 16).replace("T", " ") : "aucune activité enregistrée",
    })),
    projects: (st.projects || []).map(p => ({id: p.id, total: p.total, active: p.active, share: (p.total || 0) / maxProject,
      minutes: p.attention_minutes, entries: p.attention_entries})),
    attention: {
      entries: att.entries ?? null,
      estimated: att.estimated?.minutes ?? null,
      observed: att.observed?.entries ? att.observed.minutes : null,
      observedText: att.observed?.entries ? att.observed.minutes + " min observées" : "aucune mesure observée",
      ratioText: (att.ratio || []).length ? "ratio sur baseline : " + att.ratio.map(x => x.mission + " " + Math.round(x.ratio * 100) + " %").join(" · ")
        : "ratio sur baseline indisponible : " + (un.attention_ratio || "aucune baseline"),
      split,
      unit: split ? "minutes estimées ; observées à part" : "minutes, estimées + observées",
      kinds: breakdownRows(kinds.map(k => ({...k, label: k.kind})), split),
      weeks: breakdownRows(weeks.map(w => ({...w, label: w.week})), split),
      projects: breakdownRows(projectRows, split),
      unattributed: att.unattributed || {entries: 0, minutes: 0, missions: []},
    },
    decisions: {open: st.decisions?.open ?? null, withOpenedAt: st.decisions?.open_with_opened_at ?? null,
      closedWait: "attente des décisions closes indisponible : " + (un.decision_wait || "aucune source")},
    reviews: st.reviews || null,
    charts: attentionCharts(att),
    gaps: [["Durée moyenne des missions terminées", un.done_duration], ["Consommation IA", un.ai_usage]]
      .filter(([, why]) => why).map(([what, why]) => what + " — " + why),
  };
}

/*
 * Attention charts (mission 2026-12-18-attention-charts). Pure shaping of the `attention.series`
 * block that bin/aw computes; colours by slot from the dataviz reference palette, light and dark
 * columns, picked from the theme's chrome lightness. Text never wears a series colour.
 */
export const CHART_PALETTE = {
  light: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"],
  dark: ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"],
};
export const KIND_WORDS = {framing: "cadrage", exchange: "échange", decision: "décision", review: "relecture",
  manual_fix: "correction manuelle", copy_paste: "copier-coller", context_recovery: "reprise de contexte",
  install: "installation", other: "autre type"};
/**
 * Fixed colour slot of each attention kind: a kind keeps its colour whatever kinds a week shows.
 * « installation » is rare and takes the outlined neutral (-2), so it never sits as a red next to the
 * pink of « correction manuelle »; « autre type » takes the filled neutral (-1).
 */
export const KIND_SLOTS = ["framing", "exchange", "decision", "review", "manual_fix", "copy_paste", "context_recovery"];
const kindSlot = key => (key === "install" ? -2 : KIND_SLOTS.indexOf(key));
export const CHART_WEEKS = 12;

/*
 * Series colours of a theme (PD-13): its own chart1…chart8 when it carries all eight (Papier: each
 * >= 3:1 on its surfaces, dataviz-validated), else the reference palette above for its lightness.
 */
export function chartColors(t, mode) {
  const own = Array.from({length: 8}, (_, i) => t?.["chart" + (i + 1)]);
  return own.every(c => typeof c === "string" && c) ? own : CHART_PALETTE[mode];
}

/**
 * Ink of the charts' own annotations (captions, per-week asides) in light mode: the theme's dim when
 * it reads at 4.5:1 on its chrome and raised surfaces, else its muted (paper: dim 3.5:1, muted 4.8:1).
 */
export function chartNoteInk(t) {
  return [t.chrome, t.raised].every(bg => contrast(t.dim, bg) >= 4.5) ? t.dim : t.muted;
}

/** WCAG contrast ratio of two #rrggbb colours. */
export function contrast(a, b) {
  const lum = hex => {
    const h = String(hex).replace("#", "").slice(0, 6);
    const lin = c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const [r, g, bl] = [0, 2, 4].map(i => lin(parseInt(h.slice(i, i + 2), 16) / 255));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/*
 * Resizable dialogs (owner request 2026-12-18, step A2: Statistics, then the Attention Center).
 * Herdr App sizes a dialog once, when it opens, with no resize handle and no runtime size change.
 * Such a dialog therefore opens frameless over the whole window (mod.json overlay
 * {kind: "dialog", width: 1, height: 1, frame: "none"}) and draws its own panel, whose size the owner
 * drags (bottom-right corner) or picks (presets). The size lives in the view while it is open.
 */
export const DIALOG_MIN_W = 760, DIALOG_MIN_H = 360, DIALOG_MARGIN = 12, CHARTS_FLOOR_W = 480;
export const DIALOG_SIZES = [["normal", "normale"], ["large", "large"], ["full", "plein écran"]];

/**
 * The panel size {width, height} clamped to a vw × vh window (12 px margin) and to the preferred
 * minimum. The window wins (review 4 F4): below 784 × 384 the panel is the window less its margin,
 * so its edges, grip and header stay on screen and the body scrolls. An unknown viewport (0) keeps
 * the minimum.
 */
export function clampDialogSize(width, height, vw, vh) {
  const room = (v, min) => (Number(v) > 0 ? Math.max(1, Math.round(Number(v)) - 2 * DIALOG_MARGIN) : min);
  const maxW = Math.max(room(vw, DIALOG_MIN_W), 1), maxH = Math.max(room(vh, DIALOG_MIN_H), 1);
  const fit = (v, lo, hi) => Math.round(Math.min(hi, Math.max(Math.min(lo, hi), Number.isFinite(v) ? v : lo)));
  return {width: fit(width, DIALOG_MIN_W, maxW), height: fit(height, DIALOG_MIN_H, maxH)};
}

/** Panel size of a preset in a vw × vh window: normale = the former dialogs (760 px wide). */
export function dialogSize(id, vw, vh) {
  const h = Math.round((Number(vh) || 0) * 0.85);
  if (id === "large") return clampDialogSize(Math.min(1280, Math.round((Number(vw) || 0) * 0.75)), h, vw, vh);
  if (id === "full") return clampDialogSize(Number(vw) || 0, Number(vh) || 0, vw, vh);
  return clampDialogSize(DIALOG_MIN_W, h, vw, vh);
}

/**
 * A corner drag: the panel is centred, so the corner follows the pointer when the size changes by
 * twice the pointer's move. `start` = {x, y, width, height} at the press.
 */
export function dragDialogSize(start, x, y, vw, vh) {
  return clampDialogSize(start.width + 2 * (x - start.x), start.height + 2 * (y - start.y), vw, vh);
}

/** The view's panel size for this render: kept while open, re-clamped to the window, else normale. */
export function dialogBox(view, viewport) {
  view.box = view.box ? clampDialogSize(view.box.width, view.box.height, viewport.width, viewport.height)
    : dialogSize("normal", viewport.width, viewport.height);
  return view.box;
}

/**
 * The size presets for a dialog header; the matching one is highlighted. `kit` carries the GPUI
 * builders of the calling mod ({div, h_flex}), so this module imports none.
 */
export function dialogSizeButtons(kit, t, view, viewport) {
  const row = kit.h_flex().gap(4).items_center().flex_none()
    .child(kit.div().text_size(11).text_color(t.dim).mr(2).child("taille"));
  for (const [id, label] of DIALOG_SIZES) {
    const preset = dialogSize(id, viewport.width, viewport.height);
    const on = !!view.box && preset.width === view.box.width && preset.height === view.box.height;
    row.child(control(kit.div(), t, kit.type, 4).id("size-" + id).flex_none().px(7).py(2).text_size(11).border(1)
      .border_color(on ? t.foreground : t.border).text_color(on ? t.foreground : t.muted)
      .hover(st => st.bg(t.hover).text_color(t.foreground)).cursor_pointer().role("button")
      .accessibility_label("taille " + label).on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { view.box = preset; cx.notify(); })
      .child(label));
  }
  return row;
}

/**
 * The frameless dialog: a centred panel of `view.box` holding `children`, a bottom-right grip, and
 * a window-wide layer that follows the drag and closes on a press beside the panel (as beside a
 * dialog). Esc still closes it: the overlay stays a dialog. `kit` = {div, v_flex, PathBuilder, type (TYPE entry or null),
 * paint(path, color), closeOverlay}; `overlay` = props().overlay read during render.
 */
export function resizableDialog(kit, t, view, viewport, overlay, children) {
  const box = view.box;
  const grip = kit.div().id("resize").absolute().right(0).bottom(0).w(18).h(18).cursor_nwse_resize()
    .accessibility_label("redimensionner")
    .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); view.drag = {x: e.position.x, y: e.position.y, ...box}; })
    .child(kit.paint(kit.PathBuilder.stroke(1.5).move_to(16, 6).line_to(6, 16).move_to(16, 11).line_to(11, 16).build(), t.muted));
  const frame = kit.v_flex().id("panel").relative().w(box.width).h(box.height).flex_none().bg(t.chrome);
  // Papier: square panel (charter); historical: the former rounded corners.
  const panel = (kit.type ? frame : frame.rounded(8)).border(1).border_color(t.border).shadow_lg().overflow_hidden()
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation());
  for (const c of children) panel.child(c);
  panel.child(grip);
  return kit.div().id("root").size_full().flex().items_center().justify_center()
    .on_mouse_down("left", () => { if (!view.drag) kit.closeOverlay(overlay); })
    .on_window_mouse_move((e, cx) => {
      if (!view.drag) return;
      if (e.pressed_button !== "left") { view.drag = null; return; }
      view.box = dragDialogSize(view.drag, e.position.x, e.position.y, viewport.width, viewport.height);
      cx.notify();
    })
    .on_window_mouse_up("left", () => { view.drag = null; })
    .child(panel);
}

/** Chart widths for a dialog `width` px wide (20 px padding each side); at 760 px, the original sizes. */
export function chartsLayout(width) {
  // Below 760 px only when the window imposes it (review 4 F4); never below a 480 px panel.
  const content = Math.max(CHARTS_FLOOR_W, width) - 40;
  return {plotW: content - 120, stackW: content - 320, barW: Math.round(220 + (content - 720) * 0.4)};
}

/** Top of a size-px mark centred on value v, clamped so the whole box stays inside a plotH-px plot. */
export function markTop(v, max, plotH, size = 8) {
  const y = plotH - (v / max) * plotH;
  return Math.min(plotH - size, Math.max(0, y - size / 2));
}

/** "light" or "dark" from a #rgb / #rrggbb(aa) surface colour (relative luminance); dark when unreadable. */
export function chartMode(hex) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(String(hex || "").trim());
  if (!m) return "dark";
  const h = m[1].length === 3 ? m[1].replace(/./g, c => c + c) : m[1].slice(0, 6);
  const lin = c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [r, g, b] = [0, 2, 4].map(i => lin(parseInt(h.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? "light" : "dark";
}

/** French number: one decimal at most, comma separator. */
export function frNum(n) {
  return (Math.round(n * 10) / 10).toString().replace(".", ",");
}

const pct = r => frNum(r * 100) + " %";
/** French week label: « S51 » for 2026-W51 (ISO week number kept). */
const weekShort = w => String(w).replace(/^\d{4}-W/, "S");

/** A round axis top at or above max (1, 2, 2.5, 5 × 10^k). */
export function niceMax(max) {
  if (!(max > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(max));
  return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map(f => f * p).find(v => v >= max);
}

/**
 * Display model of the four attention charts. {available: false, reason} when the published block
 * has no series (a bin/aw older than this mission). Numbers come from the block; ratios only for
 * missions with a baseline; estimated and observed minutes are separate segments.
 */
export function attentionCharts(att) {
  const se = att && att.series;
  if (!se || !Array.isArray(se.weekly)) return {available: false,
    reason: "graphiques indisponibles : données publiées par un bin/aw sans séries hebdomadaires. Dans le terminal du pilote : bin/aw herdr publish."};
  const target = Number.isFinite(se.target) ? se.target : 0.2;
  const weekly = se.weekly;
  const est = weekly.map(w => w.estimated_minutes || 0);
  const obs = weekly.map(w => w.observed_minutes || 0);
  const hasObs = obs.some(v => v > 0);
  const objective = weekly.map(w => (w.objective ? w.objective.budget : null));
  // The baselined missions' own minutes, estimated and observed apart: one mark each, never summed.
  const bEst = weekly.map(w => (w.objective ? w.objective.estimated_minutes || 0 : null));
  const bObs = weekly.map(w => (w.objective ? w.objective.observed_minutes || 0 : null));
  const objWeeks = weekly.filter(w => w.objective);
  const versus = o => (o.observed_minutes > 0
    ? frNum(o.estimated_minutes || 0) + " est. + " + frNum(o.observed_minutes) + " obs."
    : frNum(o.estimated_minutes || 0)) + " / " + frNum(o.budget) + " min";
  const plotted = [...est, ...(hasObs ? obs : []), ...[...objective, ...bEst, ...bObs].filter(v => v != null)];
  const curve = {
    weeks: weekly.map(w => weekShort(w.week)),
    estimated: est, observed: hasObs ? obs : null, objective,
    baselined: {estimated: bEst, observed: bObs.some(v => v > 0) ? bObs : null},
    versus: weekly.map(w => (w.objective ? versus(w.objective) : null)),
    max: niceMax(Math.max(0, ...plotted)),
    last: weekly.length ? {week: weekShort(weekly[weekly.length - 1].week), minutes: est[est.length - 1]} : null,
    objectiveText: objWeeks.length
      ? "objectif (tirets) : " + pct(target) + " de la baseline des missions qui en ont une, réparti à parts égales sur leurs semaines sollicitées. "
        + "Les carrés sont les minutes de ces seules missions (« minutes / budget » écrit sous chaque semaine, ligne « obj. ») : c'est à eux que se compare l'objectif, pas à la courbe, qui couvre toutes les missions."
      : "objectif non tracé : aucune mission avec baseline sollicitée sur la période",
  };

  const rows = (se.projects || []).map(p => {
    const b = p.with_baseline || {missions: 0};
    const n = p.without_baseline || {missions: 0, estimated_minutes: 0, observed_minutes: 0};
    const row = {project: p.project, active: p.active_missions, baselined: b.missions > 0,
      estimated: b.estimated_minutes || 0, observed: b.observed_minutes || 0, budget: b.budget ?? null,
      ratio: b.ratio ?? null, drift: b.drift === true,
      without: n.missions ? n.missions + " mission" + (n.missions > 1 ? "s" : "") + " sans baseline · "
        + frNum((n.estimated_minutes || 0) + (n.observed_minutes || 0)) + " min" : ""};
    row.value = !row.baselined ? "sans baseline"
      : (row.observed > 0 ? frNum(row.estimated) + " est. + " + frNum(row.observed) + " obs." : frNum(row.estimated) + " min")
        + " / budget " + frNum(row.budget) + " min";
    row.status = !row.baselined ? "" : (row.drift ? "dérive : " : "dans l'objectif : ") + pct(row.ratio)
      + " de la baseline (objectif ≤ " + pct(target) + ")";
    return row;
  });
  const scale = Math.max(1, ...rows.filter(r => r.baselined).flatMap(r => [r.estimated + r.observed, r.budget || 0]));
  for (const r of rows) {
    r.estShare = r.baselined ? r.estimated / scale : 0;
    r.obsShare = r.baselined ? r.observed / scale : 0;
    r.budgetShare = r.baselined ? (r.budget || 0) / scale : null;
  }

  const recent = weekly.slice(-CHART_WEEKS);
  const span = weekly.length > CHART_WEEKS ? "les " + CHART_WEEKS + " dernières semaines" : "toutes les semaines";
  const projectKeys = (se.project_keys || []).map((key, slot) => ({key, slot: key === "autres" ? -1 : key === "hors registre" ? -2 : slot, label: key}));
  const weight = recent.map(w => ({
    week: weekShort(w.week),
    total: frNum((w.estimated_minutes || 0) + (w.observed_minutes || 0)) + " min",
    segments: projectKeys.flatMap(k => {
      const v = (w.projects || {})[k.key] || {};
      const all = (v.estimated_minutes || 0) + (v.observed_minutes || 0);
      const share = (w.project_shares || {})[k.key] || 0;
      if (!(all > 0)) return [];
      return [["estimated", v.estimated_minutes || 0], ["observed", v.observed_minutes || 0]]
        .filter(([, m]) => m > 0).map(([split, m]) => ({key: k.key, slot: k.slot, split, share: share / 100 * m / all}));
    }),
    leader: w.leader ? "1er : " + w.leader.project + " " + frNum(w.leader.share) + " %" : "",
  }));
  const kindKeys = (se.kind_keys || []).map(key => ({key, slot: kindSlot(key), label: KIND_WORDS[key] || key}));
  const kmax = Math.max(1, ...recent.map(w => (w.estimated_minutes || 0) + (w.observed_minutes || 0)));
  const kinds = recent.map(w => ({
    week: weekShort(w.week),
    total: frNum((w.estimated_minutes || 0) + (w.observed_minutes || 0)) + " min",
    segments: kindKeys.flatMap(k => {
      const v = (w.kinds || {})[k.key] || {};
      return [["estimated", v.estimated_minutes || 0], ["observed", v.observed_minutes || 0]]
        .filter(([, m]) => m > 0).map(([split, m]) => ({key: k.key, slot: k.slot, split, share: m / kmax, minutes: m}));
    }),
  }));
  return {
    available: true, hasObserved: hasObs || rows.some(r => r.observed > 0),
    curve,
    projects: {rows, target: pct(target)},
    weight: {keys: projectKeys, rows: weight, window: span,
      folded: (se.folded_projects || []).length ? "autres : " + se.folded_projects.join(", ") : ""},
    kinds: {keys: kindKeys, rows: kinds, window: span},
  };
}

/*
 * Detached windows (mission 2026-12-18-attention-float, F10): the Attention Center and the Statistics
 * can open in their own OS window, a second herdr-app run with its own home (<main home>-amw-attention,
 * <main home>-amw-stats, provisioned by install.sh) whose one layout shows the mod full window
 * (props {detached: true}). Herdr App has no command that opens another app window, so this is the
 * one exec of the tp-* panels (pilot decision D-S0-1): launcherArgs() builds a fixed `sh -c` from the
 * mod's own constant table and the app's home folder only, never from .amw-herdr.json or user input.
 * The capability scan (tests/amw-s2.test.mjs) asserts this exact shape. Actions never cross homes
 * (D-S0-2): the detached window reaches the main one only through the « main » launch below.
 */
export const DETACHED = {
  "tp-attention": {suffix: "-amw-attention", layout: "amw-attention"},
  "tp-stats": {suffix: "-amw-stats", layout: "amw-stats"},
};

/** The detached window's home for `mod`, next to the main home. */
export function detachedHome(mainHome, mod) {
  return DETACHED[mod] && mainHome ? mainHome + DETACHED[mod].suffix : null;
}

/** The main home seen from a detached window's home; null when `home` is not `mod`'s detached home. */
export function mainHomeOf(home, mod) {
  const s = DETACHED[mod]?.suffix;
  return s && typeof home === "string" && home.length > s.length && home.endsWith(s) ? home.slice(0, -s.length) : null;
}

/*
 * PD-5 / PD-12: before each detach, the detached home takes the look of the main window: the main
 * home's `appearance` (removed when it has none, so both follow the system; a running detached
 * window follows this edit live) and the theme pick of the main window's AMW layout (the "theme" of
 * layouts/.state/<layout>.json, removed when there is none; read by the app at the window's start).
 * Runs with M (main home), D (detached home), L (its layout) set by launcherArgs. Every step is
 * guarded and non-fatal: a failure leaves the detached home as it was and the start goes on. jq reads
 * the files as data; nothing from them is spliced into this text. Nothing runs if D does not exist.
 */
export const LOOK_SYNC = [
  'if [ -d "$D" ] && command -v jq >/dev/null 2>&1; then',
  'if a=$(jq -c \'.appearance // null\' "$M/settings.json" 2>/dev/null); then case "$a" in \'"light"\'|\'"dark"\'|null)',
  'jq --argjson a "$a" \'if $a == null then del(.appearance) else .appearance = $a end\' "$D/settings.json" >"$D/settings.json.amw-new" 2>/dev/null'
    + ' && mv -f "$D/settings.json.amw-new" "$D/settings.json";; esac; fi;',
  'l=$(jq -r \'.layout // empty\' "$M/shared.json" 2>/dev/null); case "$l" in tipunch-native|tipunch-mission)',
  'p=$(jq -c \'.theme | if type == "object" then . else null end\' "$M/layouts/.state/$l.json" 2>/dev/null) || p=null;',
  's="$D/layouts/.state/$L.json"; mkdir -p "$D/layouts/.state" 2>/dev/null;',
  '{ if [ -f "$s" ]; then cat "$s"; else echo "{}"; fi; } | jq --argjson p "$p" \'if $p == null then del(.theme) else .theme = $p end\''
    + ' >"$s.amw-new" 2>/dev/null && mv -f "$s.amw-new" "$s";; esac;',
  "fi",
].join(" ");

/** A word for sh, single-quoted. */
export const shWord = s => "'" + String(s).replace(/'/g, "'\\''") + "'";

/**
 * The launcher's argv: `detach` starts `mod`'s detached window unless it already runs (no second
 * instance), its update notice marked seen; `main` makes sure `mod`'s dialog is open in the main window: `mod.open` toggles, so it
 * runs only when `herdr-app status` does not list the dialog among the overlays (review 1 F1). Exit
 * 0 = the dialog is open there; non-zero (main window gone, command failed) = nothing changed.
 * null for anything else.
 */
export function launcherArgs(kind, home, mod) {
  if (!DETACHED[mod] || typeof home !== "string" || !home) return null;
  const env = "HERDR_APP_HOME=" + shWord(home);
  const main = mainHomeOf(home, mod);
  const sync = main ? "M=" + shWord(main) + " D=" + shWord(home) + " L=" + shWord(DETACHED[mod].layout) + "; " + LOOK_SYNC + "; " : "";
  // Before a start, the running version's notes count as seen there: no « Updated to » pill, now or
  // after a Herdr update (visual review 1 F2). The home must exist (install.sh), else nothing starts.
  if (kind === "detach") return ["sh", ["-c", sync + env + " herdr-app status >/dev/null 2>&1 || { printf '{\"last_run\": \"%s\", \"presented\": []}\\n' \"$(herdr-app --version | cut -d' ' -f2)\" > "
    + shWord(home + "/update-notes.json") + " && " + env + " setsid -f herdr-app </dev/null >/dev/null 2>&1; }"]];
  if (kind === "main") return ["sh", ["-c", env + " herdr-app status </dev/null 2>/dev/null | tr -d ' \\n' | grep -q '\"overlays\":\\[[^]]*\"" + mod
    + "\"' || " + env + " herdr-app do mod.open --name " + mod + " </dev/null >/dev/null 2>&1"]];
  return null;
}

/** Runs the launcher from `host` (the herdr module): kind detach from the main window, main from a detached one. */
export function launchWindow(host, kind, mod) {
  const appHome = host.appHome();
  const args = launcherArgs(kind, kind === "detach" ? detachedHome(appHome, mod) : mainHomeOf(appHome, mod), mod);
  if (!args) return Promise.resolve(null);
  return host.exec(args[0], args[1], {timeout: 10000});
}

/**
 * « Rattacher » from a detached window: true once the dialog is open in the main window (then the
 * caller closes this window); false when the handoff failed, so the detached window stays.
 */
export async function handoffToMain(host, mod) {
  try {
    const r = await launchWindow(host, "main", mod);
    return r?.code === 0;
  } catch {
    return false;
  }
}

/** True in the copy a detached window's layout shows. */
export const isDetached = p => p?.detached === true;

/*
 * What a detached window takes from the main one (mission 2027-01-01-detached-window-empty). It is
 * another herdr-app run, with its own selected space: followed alone, that space may hold no pilot, so
 * no data. It therefore reads, never writes, two files Herdr keeps in the main home: view.json
 * (`active`: the space shown there) and shared.json (DETACH_PICK_KEY: the item open at « Détacher »).
 */

/** UI state the main window writes at « Détacher »: detachPick(). `at` tells a new request from one already shown. */
export const DETACH_PICK_KEY = "amw.detached.pick";

/** The value of DETACH_PICK_KEY: the attentionKey() being read, "" for the list. */
export function detachPick(pick, at = Date.now()) {
  return {pick: String(pick || ""), at};
}

/** {space, pick, at} from the texts of the main home's view.json and shared.json; an unreadable one keeps `last`. */
export function mainWindowState(viewText, sharedText, last = {space: "", pick: "", at: 0}) {
  const parse = text => { try { return JSON.parse(text) || {}; } catch { return {}; } };
  const active = parse(viewText).active;
  const asked = parse(sharedText)[DETACH_PICK_KEY];
  const valid = typeof asked?.pick === "string" && typeof asked?.at === "number";
  return {
    space: typeof active === "string" && active ? active : last.space,
    pick: valid ? asked.pick : last.pick,
    at: valid ? asked.at : last.at,
  };
}

/**
 * Keeps a detached window's mainWindowState() current: read at once, then every POLL_MS while visible.
 * `published`: the folder of the main window's space (`listOf()`: spaces()) holds a data file, which
 * the main window shows even without a pilot label. An unreadable file counts: the error is shown there.
 */
export function followMain(host, cx, mod, life, listOf, changed) {
  if (host.checking?.()) return;
  const home = mainHomeOf(host.appHome(), mod);
  if (!home) return;
  cx.spawn(async cx => {
    let last;
    for (let first = true; !life.dead; first = false) {
      if (first || host.window?.()?.visible !== false) {
        const texts = [];
        for (const file of ["/view.json", "/shared.json"]) {
          try { texts.push(await life.wait(host.readTextFile(home + file), null)); } catch { texts.push(null); }
          if (life.dead) return;
        }
        const next = mainWindowState(texts[0], texts[1], last);
        const folder = dataRoot({root: ""}, (listOf() || []).find(s => s.id === next.space));
        next.published = false;
        if (folder) {
          try { next.published = await life.wait(host.readTextFile(folder + "/" + DATA_FILE), null) != null; } catch { next.published = true; }
          if (life.dead) return;
        }
        if (JSON.stringify(next) !== JSON.stringify(last)) changed(next, cx);
        last = next;
      }
      await life.sleep(cx, POLL_MS);
    }
  });
}

/**
 * The space a detached window reads, from `main` (followMain()): the main window's when it has a pilot
 * label (live, stopped or several) or published data, so the same answer as there; else the only
 * space with a live pilot, else the only one with a stopped pilot, else the main window's or its own.
 * Two candidates are never told apart by a guess.
 */
export function detachedSpace(list, terms, main) {
  const all = list || [];
  const followed = all.find(s => s.id === main?.space);
  if (followed && main.published) return followed;
  const shown = followed || all.find(s => s.active) || null;
  const problem = s => roster(terms, [], s.id).problem;
  if (shown && problem(shown) !== "none") return shown;
  const live = all.filter(s => [null, "multiple"].includes(problem(s)));
  const found = live.length ? live : all.filter(s => problem(s) === "stale");
  return found.length === 1 ? found[0] : shown;
}

/** Why a detached window has no data, and what to do; "" when a pilot is there (its file is missing). */
export function detachedHint(r, terms, list) {
  if (!r?.problem) return "";
  const withPilot = (list || []).filter(s => roster(terms, [], s.id).problem !== "none");
  if (r.problem === "none" && withPilot.length > 1) {
    return "Plusieurs espaces ont un pilote : dans la fenêtre principale, afficher l'espace voulu. Cette fenêtre le suivra.";
  }
  return pilotHint(r);
}

/*
 * Papier themes (mission 2026-12-18-amw-papier, PD-1). Colours come from theme() only: a role is
 * the theme's own key when the theme defines it (themes/papier-*.json carry the AMW roles), else
 * the native name below. The fallbacks reproduce the historical look under themes/tipunch-ink.json
 * and keep any other theme (ink, graphite, paper…) usable. Text roles are attentionText, danger…;
 * attention and onAttention are a fill and the text on it (orange is under 3:1 as text on Light).
 * canvas, surface, raised, hover and selected are native names every theme carries: read as is.
 */
export const ROLE_FALLBACK = {
  text: "foreground", secondary: "muted", rule: "border", primary: "solid", onPrimary: "solid_foreground",
  link: "accent", focus: "ring", attention: "blocked", attentionText: "blocked", onAttention: "chrome",
  success: "done", danger: "blocked", review: "accent", warning: "working", brandSeparator: "dim",
  chartGood: "done", chartCritical: "blocked",
};

/** Colour of a semantic role in theme `t` (see ROLE_FALLBACK); the theme's foreground if unknown. */
export function role(t, name) {
  const own = t?.[name];
  if (typeof own === "string" && own) return own;
  const native = ROLE_FALLBACK[name];
  return (native && t?.[native]) || t?.foreground;
}

/** Style of a theme name: "tipunch" for the historical theme, "papier" for any other. */
export const THEME_STYLE = {default: "papier", themes: {"tipunch-ink": "tipunch"}};

export function styleOf(themeName) {
  return THEME_STYLE.themes[themeName] || THEME_STYLE.default;
}

/** The identity of a brand descriptor (mods/tp-brand/brand.js) for the active theme's name. */
export function identityFor(brand, themeName) {
  return brand?.identities?.[styleOf(themeName)] || null;
}

/*
 * Per-element type of the Papier charter (L2), by kind: title, group (block and card headings),
 * body, code (ids, addresses, paths). Only the vendored faces (mods/tp-brand/fonts: Anton 400,
 * Barlow Condensed 700, Barlow Semi Condensed 500) and JetBrains Mono (shipped with Herdr App).
 * The historical style has none: elements keep the layout's ui_font, as before (PD-3).
 */
export const TYPE = {
  papier: {
    title: {family: "Anton", weight: 400},
    group: {family: "Barlow Condensed", weight: 700},
    body: {family: "Barlow Semi Condensed", weight: 500},
    code: {family: "JetBrains Mono", weight: 400},
  },
};

export function typeFor(themeName) {
  return TYPE[styleOf(themeName)] || null;
}

/*
 * Panel headings under Papier (charter title role: Anton, capitals; visual review 1 F1, PD-15).
 * 22/26 px, below the charter's 28/34 because of the two fixed boxes the headings share with
 * their content (layout sizes are not changed: that would alter the historical look and drop the
 * stored theme picks): 05 — Contexte (146 px) must still show its executor buttons without
 * scrolling (28/34: 153 px of content, 24/28: 147, 22/26: 145), and zone 02 in compact mode
 * (96 px) must still show one attention row (28/34 leaves 18 px for a 22 px row; 22/26 leaves 26).
 * Historical (type null): `el` unchanged.
 */
export const PANEL_TITLE = {size: 22, line: 26};
export function panelTitle(el, type) {
  return type?.title ? typeset(el, type, "title").text_size(PANEL_TITLE.size).line_height(PANEL_TITLE.line + "px") : el;
}

/** Charter metadata type (PD-17a): the body family (Barlow Semi Condensed 500) at 13/18 px. */
export const META_TEXT = {size: 13, line: 18};
export function metadata(el, type) {
  return type?.body ? typeset(el, type, "body").text_size(META_TEXT.size).line_height(META_TEXT.line + "px") : el;
}

/** Sets the family and weight of `kind` from `type` on `el`; `el` unchanged when type is null. */
export function typeset(el, type, kind) {
  const f = type?.[kind];
  return f ? el.font_family(f.family).font_weight(f.weight) : el;
}

/*
 * PD-9: attention orange is for human decisions. Items of these kinds ask the owner to decide or
 * to unblock; pilot messages alone do not. "dialog" (an agent stopped on a permission or trust
 * dialog) is included: zone 02 already marks it strong, and only the owner may answer it.
 */
export const DECISION_KINDS = new Set(["decision", "awaiting_decision", "blocked", "owner", "dialog"]);

/*
 * Transversal states of an interactive element (L3). Papier: pressed = the selected background,
 * focus = a 2 px ring in the focus role (declared only: no tab stop is added, PD-14), square corners.
 * Historical (type null): only the element's former `rounded(radius)`, nothing else (PD-3).
 * `press` false: a filled control keeps its fill when pressed (onAttention on selected is 1.6:1 on Dark).
 */
export function control(el, t, type, radius = 0, press = true) {
  if (!type) return radius ? el.rounded(radius) : el;
  const ring = el.focus(s => s.border(2).border_color(role(t, "focus")));
  return press ? ring.active(s => s.bg(t.selected)) : ring;
}

export function needsDecision(items) {
  return (items || []).some(i => DECISION_KINDS.has(i?.kind));
}

/** Whether zone 02's summary takes the attention ink: data to republish, or items waiting (Papier: decision kinds only). */
export function summaryNeedsAttention(view, papier) {
  // Papier (review 1 F2): data to republish is a technical state, not a decision: no orange for it alone.
  if (papier) return needsDecision(view?.items || []);
  return !!(view?.outdated || view?.items?.length);
}

/**
 * The logo of an identity for a bar `available` px tall: the wordmark with a clearance of
 * `clearance` × its height above and below (charter: at least a quarter), capped at `max`;
 * the symbol alone when the wordmark would be under `symbol.below` px. Returns {path, w, h, symbol}.
 * An identity with a fixed logo ({file, w, h}) keeps its size.
 */
export function logoFor(identity, dark, available) {
  const mark = identity?.wordmark;
  if (!mark) return null;
  if (mark.w && mark.h) return {path: mark.file, w: mark.w, h: mark.h, symbol: false};
  const h = Math.min(mark.max || available, Math.floor(available / (1 + 2 * (identity.clearance ?? 0.25))));
  const sym = identity.symbol;
  if (sym && h < sym.below) {
    const sh = Math.max(1, Math.min(h, available));
    return {path: sym.file, w: Math.round(sh * sym.ratio), h: sh, symbol: true};
  }
  return {path: dark ? mark.dark : mark.light, w: Math.round(h * mark.ratio), h, symbol: false};
}

/*
 * Collapsible sections (mission 2026-12-19-amw-sidebar-collapse): 04 — Missions (block `missions`)
 * and 01 — Équipe (block `agents`) in the left column, 05 — Contexte (block `context-head`, S2)
 * above the context stack. The state is UI state in shared(): it
 * survives restarts (shared.json) and holds for every layout. Sizes follow it through the native
 * layout.resize; a size alone cannot tell a collapsed section from a small dragged one.
 */
export const COLLAPSED_KEY = "amw.collapsed";
export const SECTIONS = {missions: "04 — MISSIONS", agents: "01 — ÉQUIPE", "context-head": "05 — CONTEXTE"};
/** Expanded height of the 05 block: the size tipunch-native.json gives `context-head`. */
export const CONTEXT_PX = 146;

/** Whether section `id` is collapsed in the shared value; anything malformed reads as expanded. */
export function collapsedOf(value, id) {
  return !!(value && typeof value === "object" && value[id] === true);
}

/** The shared value after a click on the heading of section `id`; other sections keep their state. */
export function toggleCollapsed(value, id) {
  const base = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  return {...base, [id]: !collapsedOf(base, id)};
}

/** Height of a collapsed section: its heading line and 10 px above and below. */
export function collapsedPx(type) {
  return 20 + (type?.title ? PANEL_TITLE.line : 18);
}

/**
 * Wanted size of the 04 block: its heading when collapsed; the rest of the column while 01 is
 * collapsed (no cap, H3); otherwise its list fitted between `fit.min` and `fit.max` (`fit.px`
 * = list height + chrome). With no measured list (just reopened, no space, no data, read error)
 * it gets `fit.min`, a safe expanded size, until the list reports its height.
 */
export function missionsSize(value, type, fit) {
  if (collapsedOf(value, "missions")) return {px: collapsedPx(type)};
  if (collapsedOf(value, "agents")) return {weight: 1};
  if (!fit) return null;
  if (typeof fit.px !== "number") return {px: fit.min};
  return {px: Math.max(fit.min, Math.min(fit.max, Math.round(fit.px)))};
}

/** Wanted size of the 01 block: its heading when collapsed, otherwise the rest of the column. */
export function teamSize(value, type) {
  return collapsedOf(value, "agents") ? {px: collapsedPx(type)} : {weight: 1};
}

/** Wanted size of the 05 block: its heading when collapsed, else its fixed height; the stack below takes the rest. */
export function contextSize(value, type) {
  return {px: collapsedOf(value, "context-head") ? collapsedPx(type) : CONTEXT_PX};
}

/** Whether a layout node already has size `want` (px within 4; no size counts as weight 1). */
export function sizeMatches(node, want) {
  const size = node?.size || {weight: 1};
  if (want.px != null) return typeof size.px === "number" && Math.abs(size.px - want.px) <= 4;
  return size.px == null && (size.weight ?? 1) === want.weight;
}

/** Finds a layout node by id. */
export function findNode(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

/**
 * One reconcile step of block `id` towards `want` in the shown layout `tree` (named `scope`).
 * Returns {args, guard}: `args` = the layout.resize to run, or null; `guard` = what to keep for
 * the next step. A request stays outstanding (not repeated, so a resize that never takes cannot
 * loop) until the block is seen at the wanted size; that clears the guard, so a later reset,
 * divider drag or layout switch (another scope) is reconciled again.
 */
export function resizeStep(tree, id, want, guard, scope = "") {
  const node = want && findNode(tree, id);
  if (!node) return {args: null, guard};
  if (sizeMatches(node, want)) return {args: null, guard: null};
  const args = {id, ...want};
  const key = scope + " " + JSON.stringify(args);
  return key === guard ? {args: null, guard} : {args, guard: key};
}

/** R2 summary of a collapsed 04: open missions, then missions with a waiting item (« 4 · 3 en attente »). */
export function missionsSummary(list) {
  const missions = (list?.groups || []).flatMap(g => g.missions);
  const waiting = missions.filter(m => m.waiting).length;
  return {text: String(missions.length) + (waiting ? " · " + waiting + " en attente" : ""), waiting};
}

/**
 * R2 summary of a collapsed 01, every member counted (idle_workers hidden ones included): agents,
 * then those waiting for an answer (blocked), then those offline (« 3 · 1 en attente · 2 hors ligne »).
 */
export function teamSummary(members) {
  const all = members || [];
  const waiting = all.filter(m => m.status === "blocked").length;
  const offline = all.filter(m => m.status === "offline").length;
  return {text: [String(all.length), waiting && waiting + " en attente", offline && offline + " hors ligne"].filter(Boolean).join(" · "), waiting};
}

/**
 * Clickable heading of a collapsible section: chevron, title and, collapsed, the summary on the
 * same line (truncated when narrow). `ui` = {div, h_flex}; `summary` = {text, attention, color?}
 * or null (no data yet: nothing rather than « 0 »); `always`: the summary also shows expanded
 * (05, whose heading line already is its summary); `bold` false keeps a regular-weight title
 * (05's historical heading). The caller adds siblings (« ← pilote ») to the returned row,
 * outside the click target.
 */
export function sectionHead(ui, t, type, {id, collapsed, summary, onToggle, always = false, bold = true}) {
  const title = SECTIONS[id];
  const text = ui.div().text_size(12).text_color(t.foreground);
  const label = panelTitle(typeset(bold ? text.font_semibold() : text, type, "group"), type)
    .flex_none().child(title);
  const target = control(ui.h_flex(), t, type).id("toggle-" + id).flex_1().min_w_0().gap(5).items_center()
    .cursor_pointer().role("button").on_click(onToggle)
    .child(ui.div().flex_none().w(12).text_size(12).text_color(t.muted).child(collapsed ? "▸" : "▾"))
    .child(label);
  const full = (collapsed ? "Déplier " : "Replier ") + title + ((collapsed || always) && summary ? " : " + summary.text : "");
  // The whole summary stays readable where a narrow column truncates it (Papier title at 232 px).
  target.accessibility_label(full).tooltip(full);
  if ((collapsed || always) && summary) {
    target.child(ui.div().min_w_0().truncate().text_size(11)
      .text_color(summary.attention ? role(t, "attentionText") : summary.color || t.muted).child(summary.text));
  }
  return ui.h_flex().flex_none().gap(8).items_center().child(target);
}
