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
    address: member.address,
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

/** One line for an item: project · mission slug · text (decision id and recommendation kept). */
export function attentionLine(i) {
  const slug = i.mission ? i.mission.slice(i.mission.indexOf("/") + 1) : "";
  const text = (i.id ? i.id + " — " : "") + i.text + (i.recommendation ? " (reco : " + i.recommendation + ")" : "");
  return [i.project, slug, text].filter(Boolean).join(" · ");
}

/** The active mission's record from a generated .amw-herdr.json (or a legacy single-mission file). */
export function activeMission(data, missionId) {
  if (!data || typeof data !== "object") return null;
  if (data.missions && typeof data.missions === "object") {
    return missionId && typeof data.missions[missionId] === "object" ? data.missions[missionId] : null;
  }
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
 * it wins while `base` is still the pilot's amw.mission and the mission is still published.
 * A later `bin/aw herdr focus` (another pilot mission) or a closed mission falls back to the
 * pilot's mission, without writing anything. Returns {id, source: "click"|"pilot"|"none"}.
 */
export function selectedMission(value, pilotMission, data) {
  const missions = data && typeof data.missions === "object" && data.missions || {};
  const pilot = typeof pilotMission === "string" ? pilotMission : "";
  if (value && typeof value === "object" && typeof value.id === "string" && value.id
    && (value.base || "") === pilot && missions[value.id]) return {id: value.id, source: "click"};
  if (pilot && missions[pilot]) return {id: pilot, source: "pilot"};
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
export function metricsParts(m) {
  const n = v => v == null ? "—" : String(v);
  return [
    [n(m.open) + " ouvertes", false],
    [n(m.blocked) + " bloquée" + (m.blocked > 1 ? "s" : ""), !!m.blocked],
    [m.working + "/" + m.workers + " workers actifs", false],
    [n(m.done) + " terminées", false],
  ];
}

/**
 * Left-column list: projects that have open missions, their missions (selected and waiting
 * ones flagged), and how many other onboarded projects have none. Order: project id, then
 * mission id. Returns {groups: [{project, missions: [{id, title, status, decisions, waiting,
 * selected}]}], idleProjects}.
 */
export function missionList(data, selectedId, items) {
  const missions = data && typeof data.missions === "object" && data.missions || {};
  const waiting = new Set((items || []).map(i => i.mission).filter(Boolean));
  const byProject = new Map();
  for (const [id, m] of Object.entries(missions)) {
    if (!m || typeof m !== "object") continue;
    const p = typeof m.project === "string" ? m.project : "";
    if (!byProject.has(p)) byProject.set(p, []);
    byProject.get(p).push({
      id, title: typeof m.title === "string" && m.title ? m.title : id, status: typeof m.status === "string" ? m.status : "",
      decisions: Array.isArray(m.decisions) ? m.decisions.length : 0, waiting: waiting.has(id), selected: id === selectedId,
    });
  }
  const groups = [...byProject.entries()].sort((a, b) => a[0].localeCompare(b[0]))
    .map(([project, list]) => ({project, missions: list.sort((a, b) => a.id.localeCompare(b.id))}));
  const known = data && typeof data.projects === "object" && data.projects ? Object.keys(data.projects) : null;
  return {groups, idleProjects: known ? known.filter(p => !byProject.has(p)).length : null};
}

/** True when a watchFolder batch may concern `file` (in folder `root`): the root itself (overflow) or that file. */
export function batchTouches(batch, root, file) {
  const r = trimPath(root);
  return (batch || []).some(p => trimPath(p) === r || p === r + "/" + file);
}

/**
 * Reloads on writes instead of polling. Loops `watchFolder(root())` and calls `onChange()` when
 * a batch touches `file`; a new root is picked up at the next batch (call the returned cancel()
 * to wake it). If a watch is rejected (tree too big, remote), calls `onFail(error)` once and ends:
 * the mod then falls back to a slow timer. `alive()` false ends the loop.
 */
export function watchData(watchFolder, root, file, onChange, onFail, alive = () => true) {
  let current = null, stopped = false;
  const loop = (async () => {
    while (!stopped && alive()) {
      const dir = root();
      if (!dir) return;
      try {
        current = watchFolder(dir);
        const batch = await current;
        if (stopped || !alive()) return;
        if (!batch.length || batchTouches(batch, dir, file)) onChange();
      } catch (e) {
        onFail(e);
        return;
      }
    }
  })();
  return {
    loop,
    wake() { current?.cancel?.(); },
    stop() { stopped = true; current?.cancel?.(); },
  };
}

/**
 * Artifacts the Report tab can show for a mission folder, probed with readTextFile (no folder
 * listing exists): report.md, then review-N.md / review-N-claude.md for N = 1.. until both are
 * missing (at most 9), latest first, then mission.md. Resolves [{key, label, path, text}].
 */
export async function reportSources(read, dir) {
  const d = trimPath(dir);
  if (!d.startsWith("/")) return [];
  const get = async name => {
    try { const text = await read(d + "/" + name); return typeof text === "string" ? text : null; } catch { return null; }
  };
  const out = [];
  const report = await get("report.md");
  if (report != null) out.push({key: "report", label: "Rapport", path: d + "/report.md", text: report});
  const reviews = [];
  for (let n = 1; n <= 9; n++) {
    const codex = await get("review-" + n + ".md"), claude = await get("review-" + n + "-claude.md");
    if (codex == null && claude == null) break;
    if (codex != null) reviews.push({key: "review-" + n, label: "Revue " + n, path: d + "/review-" + n + ".md", text: codex});
    if (claude != null) reviews.push({key: "review-" + n + "-claude", label: "Revue " + n + " (Claude)", path: d + "/review-" + n + "-claude.md", text: claude});
  }
  out.push(...reviews.reverse());
  const mission = await get("mission.md");
  if (mission != null) out.push({key: "mission", label: "Mission", path: d + "/mission.md", text: mission});
  return out;
}

export const DATA_FILE = ".amw-herdr.json";
export const SLOW_MS = 15000;

// One object per evaluation of this file: a hot reload (install.sh, any save) evaluates it again.
const BUILD = {};

/**
 * The lifetime of one mod copy (AC-29). Every wait a copy starts goes through it, so all of them
 * can be released at once: `end()` resolves the copy's pending sleeps (cancelling their timer) and
 * cancels its pending watchFolder calls; loops see `dead` after their await and return without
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
    /**
     * watchFolder(dir) behind a script promise, cancelled when the copy ends. Tasks never await a
     * host promise directly: the c1 probe showed a task blocked on a host call (cx.sleep,
     * nextCommand) is reported stranded on reload/switch/close, a task on a script promise is not.
     */
    watch(watchFolder, dir) {
      const w = watchFolder(dir);
      const p = life.wait(w, []);
      const stop = () => w.cancel?.();
      pending.add(stop);
      p.then(() => pending.delete(stop));
      p.cancel = () => { stop(); pending.delete(stop); };
      return p;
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

/**
 * Keeps a panel's data current: calls `changed(cx)` on every write of <root>/.amw-herdr.json seen
 * by watchFolder, and every SLOW_MS while the window is visible (the watch stayed silent for the
 * first session after install.sh in the sandbox, report R5); the mod marks itself dirty and its
 * render loads. A watch that ends is re-armed after 2 s with a reload (SLOW_MS after three
 * failures in a row). Returns the copy's lifetime (copyLife): the mod's close(cx) calls `end()`.
 */
export function followData(host, cx, rootOf, changed, key = "amw") {
  const life = copyLife(key);
  if (host.checking?.()) return life;
  cx.spawn(async cx => {
    for (;;) {
      await life.sleep(cx, SLOW_MS);
      if (life.dead) return;
      if (rootOf() && host.window?.()?.visible !== false) changed(cx);
    }
  });
  cx.spawn(async cx => {
    let failures = 0;
    for (;;) {
      while (!rootOf()) { await life.sleep(cx, 1000); if (life.dead) return; }
      let failed = false;
      const w = watchData(dir => life.watch(host.watchFolder, dir), rootOf, DATA_FILE,
        () => { failures = 0; changed(cx); }, () => { failed = true; }, () => !life.dead);
      await w.loop;
      if (life.dead) return;
      changed(cx);
      failures = failed ? failures + 1 : 0;
      await life.sleep(cx, failures >= 3 ? SLOW_MS : 2000);
      if (life.dead) return;
      if (failures >= 3) failures = 0;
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
