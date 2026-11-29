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
 * Read <root>/.amw-herdr.json and, when asked, the active mission's journal.
 * `read` is herdr's readTextFile. Resolves {key, data, mission, audit, error}; never rejects.
 */
export async function loadMission(read, root, missionId, withAudit) {
  const key = JSON.stringify([root, missionId]);
  if (!root) return {key, data: null, mission: null, audit: null, error: ""};
  try {
    const raw = await read(root + "/.amw-herdr.json");
    if (raw == null) return {key, data: null, mission: null, audit: null, error: ""};
    const data = JSON.parse(raw);
    const mission = activeMission(data, missionId);
    let audit = null;
    const path = mission && typeof mission.audit === "string" ? mission.audit : "";
    if (withAudit && path) {
      const full = path.startsWith("/") ? path : root + "/" + path;
      if (/\.md$/.test(full) && !full.split("/").includes("..")) audit = await read(full);
    }
    return {key, data, mission, audit, error: ""};
  } catch {
    return {key, data: null, mission: null, audit: null, error: "Lecture impossible de " + root + "/.amw-herdr.json."};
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
  return {key, data: null, mission: null, audit: null, error: "Lecture sans réponse depuis " + LOAD_LIMIT_MS / 1000 + " s, nouvel essai…"};
}

export const STALLED_ERROR = "Lecture sans réponse, nouvel essai impossible : 2 lectures en attente.";

export function stalledState(key) {
  return {key, data: null, mission: null, audit: null, error: STALLED_ERROR};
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

/** The last `n` lines of a journal, oldest first, with a marker when cut. */
export function journalTail(text, n) {
  const lines = String(text || "").replace(/\s+$/, "").split("\n");
  return lines.length > n ? "…\n" + lines.slice(-n).join("\n") : lines.join("\n");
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
