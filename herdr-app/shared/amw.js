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
 * `read` is herdr's readTextFile. Resolves {key, mission, audit, error}; never rejects.
 */
export async function loadMission(read, root, missionId, withAudit) {
  const key = JSON.stringify([root, missionId]);
  if (!root) return {key, mission: null, audit: null, error: ""};
  try {
    const raw = await read(root + "/.amw-herdr.json");
    if (raw == null) return {key, mission: null, audit: null, error: ""};
    const data = JSON.parse(raw);
    const mission = activeMission(data, missionId);
    let audit = null;
    const path = mission && typeof mission.audit === "string" ? mission.audit : "";
    if (withAudit && path) {
      const full = path.startsWith("/") ? path : root + "/" + path;
      if (/\.md$/.test(full) && !full.split("/").includes("..")) audit = await read(full);
    }
    return {key, mission, audit, error: ""};
  } catch {
    return {key, mission: null, audit: null, error: "Lecture impossible de " + root + "/.amw-herdr.json."};
  }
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
