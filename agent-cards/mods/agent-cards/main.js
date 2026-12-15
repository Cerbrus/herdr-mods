// Agents in grouped or priority views; parents take their most urgent sub-agent's place.

import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import * as config from "./config.js";
import { Z_COLOR, accentColor, avatarUrl, styleName, tuckIn } from "./avatars.js";
import { keys, notify, agents, terminals, panes, focused, spaces, run, theme, shared, setShared, setAgentOrder, nextCommand, openOverlay, closeOverlay, props, window, layout, appHome, checking, exec, readTextFile, writeTextFile, watchFolder } from "herdr";

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// The sidebar's rail goes by its width, not a flag: dragging its edge narrows it too.
const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

// To the rail (on macOS wide enough for the traffic lights), or back to the width it had.
function toggleSidebar() {
  const width = find(layout(), "sidebar")?.size?.px;
  if (!narrow()) setShared("sidebar.width", width);
  // Mods edited before the rail went by width still read the flag.
  setShared("sidebar.collapsed", !narrow());
  run("layout.resize", { id: "sidebar", px: narrow() ? (shared("sidebar.width") ?? 268) : window()?.platform === "macos" ? 76 : 44 });
}

// Drops what an agent puts before its title: a status glyph or spinner and the separator
// after it ("✦  Working", "⠋ - Thinking"), and Codex's blinking "[ ! ] " / "[ . ] " mark.
// Stops at an opening bracket or quote, so a title that starts with one ("[web] login") keeps it,
// and at an emoji ("🔴 login", "❤️ deploy"), except for known status marks.
const clean = (s) => (s ?? "").replace(/^(?:\[ [!.] \] |[✋⏳]\uFE0F?(?=\s)|(?!(?:\p{Emoji}\uFE0F|[#*]\u20E3))[^\p{L}\p{N}\p{Ps}\p{Pi}\p{Emoji_Presentation}])+/u, "").trim();

function leadPanes(all) {
  const leads = new Map();
  for (const p of all) {
    if (!p.terminal) continue;
    const current = leads.get(p.tab);
    // First agent, else first focused terminal, else first terminal in the tab.
    if (!current || (!current.program?.agent && (p.program?.agent || (!current.focused && p.focused)))) leads.set(p.tab, p);
  }
  return leads;
}

function title(tab, l) {
  const prog = l?.program?.name;
  const live = clean(l?.title);
  // clean() would strip a path's leading ~ or /: test the title with only its status glyph gone.
  const path = /^[~/]|^[A-Za-z]:\\/.test((l?.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
  const telling = live && live !== (l?.terminal ?? l?.address) && live !== prog && !path && !live.includes("@") && live.toLowerCase() !== l?.program?.key;
  return (tab.name === prog || !tab.named) && telling ? live : tab.name;
}
const RANK = { blocked: 5, done: 4, working: 3, waiting: 2, idle: 1 };
// A sub-agent without a pane isn't in agents(): its raw word, error counting as
// blocked. It's never done: it reports to its parent, and the parent's done is the news.
// A kept sub-agent (one with a pane) is in agents() too: it keeps its own status, done included.
const kidStatus = (k, listed) => {
  if (listed.has(k.address)) return listed.get(k.address);
  const s = k.status;
  return s === "error" ? "blocked" : s === "done" ? "idle" : s;
};
const SORTS = [
  { id: "priority", label: "Priority", icon: "clock" },
  { id: "grouped", label: "Grouped by space", icon: "layers" },
];
const sortOf = () => SORTS.find((s) => s.id === shared("agents.sort")) ?? SORTS[0];
const SECTION = { 5: "Needs you", 4: "Done", 3: "Working", 2: "Waiting", 1: "Idle" };
const SECTION_STATUS = { 5: "blocked", 4: "done", 3: "working" };

const TASK_WORDS = { shell: "shell", monitor: "watcher", subagent: "agent", workflow: "workflow", teammate: "teammate" };
function waitingOn(info) {
  const tasks = Array.isArray(info?.tasks) ? info.tasks : [];
  const counts = {};
  for (const k of tasks) { const w = TASK_WORDS[k?.type] ?? "task"; counts[w] = (counts[w] ?? 0) + 1; }
  if (Number(info?.crons) > 0) counts.wakeup = Number(info.crons);
  const text = Object.entries(counts).map(([w, n]) => `${n} ${w}${n === 1 ? "" : "s"}`).join(" · ");
  if (!text) return null;
  const tip = tasks.map((k) => k?.description).filter(Boolean).join("\n");
  return { text, tip: tip || text };
}

function duration(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 1) return "<1m";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

// The agent's icon from the app's program table: a one-color glyph or a picture.
function icon(p, size, color) {
  if (!p?.icon) return null;
  return p.tint ? svg(p.icon).size(size).flex_none().text_color(color) : image(p.icon).w(size).h(size).flex_none();
}

const AVATAR_DIR = "data/agent-cards/avatars";
const CONTEXT_DIR = "data/claude-statusline";
const STYLE = styleName(config.STYLE);
const AVATAR_URL = avatarUrl(STYLE, config.OPTIONS ?? "");
const LOCAL_ID = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const AVATAR = 44;
const RAIL_AVATAR = 26;
const RAIL_CELL = 32;
// Room for the list's scrollbar on the rail, so the cells clear it.
const RAIL_BAR = 6;
const Z_PERIOD = 2700;
const Z_COUNT = 3;
const INACTIVE_AFTER = 16 * 3600000;

function hash(text) {
  let x = 0x811c9dc5;
  let y = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    x = Math.imul(x ^ c, 0x01000193);
    y = Math.imul(y + c, 0x85ebca6b) ^ (y >>> 13);
  }
  return (x >>> 0).toString(16).padStart(8, "0") + (y >>> 0).toString(16).padStart(8, "0");
}

const AVATAR_STYLE = hash(AVATAR_URL).slice(0, 6);
const avatarKey = (a) => hash(`${a.space_name}\u0000${a.tab_name}`);
const avatarFile = (key, asleep) => `${AVATAR_DIR}/${key}-${AVATAR_STYLE}${asleep ? "-asleep-bed6" : ""}.svg`;

function contextColor(pct) {
  const f = Math.max(0, Math.min(1, pct / 100));
  const mix = (from, to, at) => Math.round(from + (to - from) * at).toString(16).padStart(2, "0");
  const [from, to, at] = f < 0.5 ? [[0x8e, 0xa7, 0x65], [0xd9, 0xb3, 0x5c], f * 2] : [[0xd9, 0xb3, 0x5c], [0xc8, 0x55, 0x4f], (f - 0.5) * 2];
  return `#${mix(from[0], to[0], at)}${mix(from[1], to[1], at)}${mix(from[2], to[2], at)}`;
}

async function makeFolder(path) {
  const windows = /^[A-Za-z]:/.test(path);
  await (windows ? exec("cmd", ["/c", "mkdir", path.replaceAll("/", "\\")]) : exec("mkdir", ["-p", path])).catch(() => null);
}

const SLEEPING = "agents.sleeping";
const SLEEP_NOW = "agents.sleepNow";
const FORGET_AFTER = 30 * 86400000;
const SLEEPERS_SHOWN = 10;
const SESSION_ID = /^[A-Za-z0-9-]+$/;
const samePath = (path) => String(path ?? "").replace(/\//g, "\\").replace(/\\+$/, "").toLowerCase();
const sleepingList = () => (Array.isArray(shared(SLEEPING)) ? shared(SLEEPING) : []);

const startAgent = () => openOverlay({ mod: "project-picker", kind: "dialog", width: 560, props: { agent: true } });

function startKey() {
  const k = keys().find((b) => b.action === "agent-cards.start");
  return k ? k.keys.split("-").map((part) => (part.length === 1 ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1))).join("+") : null;
}

function forget(id) {
  setShared(SLEEPING, sleepingList().filter((e) => e.id !== id));
}

// Back in the space it slept in, or one open on its folder, else a new space
// in the space folder it was in.
function wake(e) {
  forget(e.id);
  const argv = ["claude", "--resume", e.id];
  const local = spaces().filter((s) => !s.machine);
  const space = local.find((s) => s.id === e.space) ?? local.find((s) => samePath(s.folder) === samePath(e.cwd));
  if (space) {
    run("tab.new", { space: space.id, folder: e.cwd, argv, ...(e.tab_named ? { name: e.tab_name } : {}) });
    return;
  }
  if (e.folder) setShared("spaces.folders.incoming", { folder: e.folder, path: samePath(e.cwd), at: Date.now() });
  run("space.new", { name: e.space_name, folder: e.cwd, argv, ...(e.tab_named ? { tab: e.tab_name } : {}) });
}

function copyText(text) {
  if (SESSION_ID.test(text)) exec("cmd", ["/d", "/c", `echo|set /p=${text}|clip`]).catch(() => null);
}

export default class Agents extends View {
  init(_props, cx) {
    if (props()?.sortMenu) return;
    if (props()?.menu) return;
    cx.spawn(async () => {
      for (;;) {
        const command = await nextCommand();
        if (command === "top" && this.top) run("pane.focus", { pane: this.top.pane });
        if (command === "start" && this.picker) startAgent();
      }
    });
    this.idleAt = new Map();
    this.started = Date.now();
    this.noSession = new Set();
    this.sleeping = new Set();
    this.slept = new Set();
    this.picker = false;
    cx.spawn(async (cx) => {
      this.picker = Boolean(await readTextFile(`${appHome()}/mods/project-picker/start-agent.js`).catch(() => null));
      cx.notify();
    });
    this.folded = new Set(["inactive"]);
    this.allSleepers = false;
    // Each agent's last state and when it changed (ms), kept across restarts.
    try { this.changed = JSON.parse(localStorage.getItem("changed") ?? "{}"); } catch { this.changed = {}; }
    if (!this.changed || typeof this.changed !== "object" || Array.isArray(this.changed)) this.changed = {};
    try { this.pendingPins = JSON.parse(localStorage.getItem("pins") ?? "[]"); } catch { this.pendingPins = []; }
    if (!Array.isArray(this.pendingPins)) this.pendingPins = [];
    if (!this.pendingPins.length) localStorage.removeItem("pins");
    this.migratingPins = new Set();
    cx.timer.every(30000, (cx) => cx.notify());
    this.zHeld = -1;
    this.zNext = 0;
    cx.timer.every(Z_PERIOD / Z_COUNT, (cx) => {
      if (!this.sleepers) return;
      this.zHeld = this.zNext;
      this.zNext = (this.zNext + 1) % Z_COUNT;
      cx.notify();
      cx.timer.after(50, (cx) => { this.zHeld = -1; cx.notify(); });
    });
    setShared("agents.changed", this.changed);
    this.avatars = new Set();
    this.eyes = new Map();
    this.loading = new Set();
    this.context = {};
    this.tasks = {};
    if (checking()) return;
    cx.spawn(async (cx) => {
      const folder = `${appHome()}/${CONTEXT_DIR}`;
      await makeFolder(`${appHome()}/${AVATAR_DIR}`);
      await makeFolder(folder);
      for (;;) {
        await this.readContext();
        cx.notify();
        await watchFolder(folder);
      }
    });
  }

  async readContext() {
    const context = {}, tasks = {};
    for (const a of agents()) {
      if (!LOCAL_ID.test(a.address)) continue;
      const [text, pending] = await Promise.all(["json", "tasks.json"].map((ext) =>
        readTextFile(`${appHome()}/${CONTEXT_DIR}/${a.address}.${ext}`).catch(() => null)));
      try {
        const pct = JSON.parse(text ?? "null")?.pct;
        if (Number.isFinite(pct)) context[a.address] = Math.max(0, Math.min(100, pct));
      } catch {}
      try {
        const waiting = waitingOn(JSON.parse(pending ?? "null"));
        if (waiting) tasks[a.address] = waiting;
      } catch {}
    }
    this.context = context;
    this.tasks = tasks;
  }

  async awakeText(key) {
    const path = `${appHome()}/${avatarFile(key, false)}`;
    const cached = await readTextFile(path).catch(() => null);
    if (cached) return cached;
    const response = await fetch(`${AVATAR_URL}${key}`);
    if (!response.ok) return null;
    const text = await response.text();
    await writeTextFile(path, text, null);
    return text;
  }

  loadAvatar(key, asleep, cx) {
    const file = avatarFile(key, asleep);
    if (this.loading.has(file) || checking()) return;
    this.loading.add(file);
    cx.spawn(async (cx) => {
      const path = `${appHome()}/${file}`;
      let text = asleep ? await readTextFile(path).catch(() => null) : await this.awakeText(key);
      if (!text && asleep) {
        const awake = await this.awakeText(key);
        if (!awake) return;
        text = tuckIn(awake, STYLE);
        await writeTextFile(path, text, null);
      }
      if (!text) return;
      this.eyes.set(file, accentColor(text, STYLE));
      this.avatars.add(file);
      cx.notify();
    });
  }

  zzz(key, color) {
    return Array.from({ length: Z_COUNT }, (_, i) => {
      const up = this.zHeld !== i, ms = up ? Z_PERIOD - 100 : 1, size = up ? 0 : 10;
      const id = (part) => `z${i}${part}-${key}`;
      return div().id(id("x")).absolute().top(0).left(up ? 0 : 11).text_color(color).transition("left", ms)
        .child(div().id(id("y")).relative().top(up ? 0 : 11).transition("top", ms)
          .child(div().id(id("w")).w(size).transition("width", ms)
            .child(div().id(id("h")).w_full().h(size).transition("height", ms).child(svg("mods/agent-cards/z.svg").size_full()))));
    });
  }

  avatar(a, t, cx, asleep = false, size = AVATAR) {
    const key = avatarKey(a), file = avatarFile(key, asleep);
    if (!this.avatars.has(file)) {
      this.loadAvatar(key, asleep, cx);
      return div().size(size).flex_none().bg(t.raised);
    }
    const picture = image(file).w(size).h(size).flex_none();
    if (asleep && size !== AVATAR) return picture.opacity(0.5);
    if (asleep) {
      this.sleepers += 1;
      return div().relative().size(AVATAR).flex_none().child(picture.opacity(0.5)).children(this.zzz(key, this.eyes.get(file) ?? Z_COLOR));
    }
    if (a.status === "working") return picture.relative().loop("top", { from: -1.5, to: 1.5, period: 1100 });
    if (a.status === "idle") return picture.opacity(0.5);
    if (a.status !== "blocked") return picture;
    return div().relative().flex_none().loop("left", { from: -1.5, to: 1.5, period: 200, easing: "linear" })
      .child(picture.relative().loop("left", { from: 1.5, to: -1.5, period: 230, easing: "linear" }));
  }

  contextBar(a, t) {
    const pct = this.context[a.address];
    const known = pct != null;
    const waiting = a.status === "waiting" ? this.tasks[a.address] : null;
    return h_flex().gap(6).items_center()
      .when(Boolean(waiting), (el) => el.child(div().id(`wait-${a.address}`).flex_none().max_w(150).truncate()
        .text_size(10.5).text_color(t.muted).tooltip(waiting.tip).child(waiting.text)))
      .child(div().flex_1().h(4).bg(t.border).when(known, (el) => el.child(div().h_full().w(`${pct}%`).bg(contextColor(pct)))))
      .child(div().w(28).flex_none().text_right().text_size(10.5).text_color(t.dim).child(known ? `${Math.round(pct)}%` : ""));
  }

  // Stamps agents whose state changed. Done and idle count as one: looking at a
  // finished agent turns done into idle, and looking isn't the agent doing anything.
  track(list, now) {
    let dirty = false;
    for (const a of list) {
      const s = a.status === "done" ? "idle" : a.status;
      if (this.changed[a.address]?.s === s) continue;
      this.changed[a.address] = { s, at: now };
      dirty = true;
    }
    if (!dirty) return;
    // Gone and old: the list alone is empty right after a start.
    const listed = new Set(list.map((a) => a.address));
    for (const [k, c] of Object.entries(this.changed)) if (!listed.has(k) && now - c.at > 30 * 86400000) delete this.changed[k];
    localStorage.setItem("changed", JSON.stringify(this.changed));
    setShared("agents.changed", this.changed);
  }

  // Keep offline pins until their terminal returns, and keep each pending until
  // core echoes the label so a failed write doesn't erase the old pin.
  migratePins(all) {
    const listed = new Map(all.filter((t) => t.state === "live").map((t) => [t.address, t]));
    const pending = this.pendingPins.filter((address) => {
      const terminal = listed.get(address);
      if (!terminal) return true;
      if (terminal.labels?.["herdr.pinned"]) return false;
      if (!this.migratingPins.has(address)) {
        this.migratingPins.add(address);
        run("terminal.pin", { terminal: address, pinned: true });
      }
      return true;
    });
    if (pending.length === this.pendingPins.length) return;
    this.pendingPins = pending;
    if (pending.length) localStorage.setItem("pins", JSON.stringify(pending));
    else localStorage.removeItem("pins");
  }

  since(a) {
    return this.changed[a.address]?.at ?? 0;
  }

  rank(a) {
    return RANK[a.status] ?? 0;
  }

  // Sleeping sessions, newest first; those slept over a month ago are forgotten.
  sleepers_(now) {
    const all = sleepingList();
    const kept = all.filter((e) => e && SESSION_ID.test(e.id ?? "") && now - (e.at ?? 0) < FORGET_AFTER);
    if (kept.length !== all.length) setShared(SLEEPING, kept);
    return kept.map((e) => ({ ...e, address: `sleep-${e.id}` })).sort((a, b) => b.at - a.at);
  }

  // Idle counts from when the agent was last idle out of sight: looking at it, or
  // at its tab, starts the hour again. Right after a start, the stored time counts.
  drowse(list, rankOf, sleepAfter, now, cx) {
    const here = focused()?.tab;
    const fresh = now - this.started < 60000;
    const asked = shared(SLEEP_NOW);
    if (asked) setShared(SLEEP_NOW, null);
    const listed = new Set();
    for (const a of list) {
      listed.add(a.address);
      if (asked === a.address) { cx.spawn(async () => this.sleep(a, true)); continue; }
      const out = a.status === "idle" && !a.focused && a.tab !== here;
      if (!out) { this.idleAt.delete(a.address); continue; }
      if (!this.idleAt.has(a.address)) this.idleAt.set(a.address, fresh ? this.since(a) || now : now);
      if (a.pinned || rankOf(a) > RANK.idle || a.app !== "claude-code" || !LOCAL_ID.test(a.address)) continue;
      if (this.noSession.has(a.address) || now - this.idleAt.get(a.address) < sleepAfter * 60000) continue;
      cx.spawn(async () => this.sleep(a, false));
    }
    for (const k of this.idleAt.keys()) if (!listed.has(k)) this.idleAt.delete(k);
  }

  // Keeps what restoring it takes, then closes its pane, or its tab when it was
  // alone there; a space with nothing else goes with it.
  async sleep(a, asked) {
    if (this.sleeping.has(a.address) || this.slept.has(a.address)) return;
    this.sleeping.add(a.address);
    try {
      const text = await readTextFile(`${appHome()}/${CONTEXT_DIR}/${a.address}.session.json`).catch(() => null);
      let session = null;
      try { session = JSON.parse(text ?? "null"); } catch {}
      if (!SESSION_ID.test(session?.session_id ?? "") || !session.cwd) {
        this.noSession.add(a.address);
        if (asked) notify({ title: "Can't put this agent to sleep", body: "No Claude Code session is known for it, so it couldn't be restored.", level: "warning" });
        return;
      }
      const space = spaces().find((s) => s.id === a.space);
      const tab = space?.tabs.find((x) => x.id === a.tab);
      const name = this.labels?.get(a.address) || clean(a.title) || a.tab_name;
      const entry = {
        id: session.session_id,
        cwd: session.cwd,
        space: a.space,
        space_name: a.space_name,
        folder: shared("spaces.folders")?.of?.[a.space] ?? null,
        tab_name: a.tab_name,
        tab_named: Boolean(tab?.named),
        name,
        at: Date.now(),
      };
      setShared(SLEEPING, [entry, ...sleepingList().filter((e) => e.id !== entry.id)]);
      this.slept.add(a.address);
      const alone = panes().filter((p) => p.tab === a.tab).length <= 1;
      if (alone) run("tab.close", { id: a.tab, confirmed: true });
      else run("pane.close", { pane: a.pane });
    } finally {
      this.sleeping.delete(a.address);
    }
  }

  sleeperRow(e, t, cx, now, rail) {
    const ago = duration(now - e.at);
    const detail = e.name && !/^\d+$/.test(e.name) && e.name !== e.space_name ? e.name : null;
    const tip = [e.space_name, detail].filter(Boolean).join(" · ");
    const menu = () => openOverlay({ mod: "agent-cards", kind: "popup", width: 200, height: 118, props: { menu: { sleeper: e } } });
    if (rail) {
      return h_flex().flex_none().justify_center().child(v_flex()
        .id(`ag-${e.address}`).w(RAIL_CELL).h(40).rounded(6).items_center().justify_center().gap(3)
        .cursor_pointer().hover((s) => s.bg(t.hover))
        .tooltip(`${tip} · asleep ${ago}`)
        .on_click(() => wake(e))
        .on_mouse_down("right", menu)
        .child(this.avatar(e, t, cx, true, RAIL_AVATAR)));
    }
    return h_flex()
      .id(`ag-${e.address}`).px(8).h(52).flex_none().rounded(8).items_center().gap(10)
      .cursor_pointer().hover((s) => s.bg(t.hover))
      .tooltip("Click to restore this session")
      .on_click(() => wake(e))
      .on_mouse_down("right", menu)
      .child(this.avatar(e, t, cx, true))
      .child(v_flex().flex_1().min_w(0).gap(2)
        .child(h_flex().h(18).gap(5).items_center()
          .child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(e.space_name || e.name))
          .child(div().flex_none().text_size(11).text_color(t.dim).child(ago)))
        .when(Boolean(detail), (el) => el.child(div().h(16).truncate().text_size(11.5).text_color(t.dim).child(detail))));
  }

  // The newest sleepers, then a row that shows the rest, or hides them again.
  sleeperRows(list, t, cx, now, rail) {
    const hidden = list.length - SLEEPERS_SHOWN;
    if (hidden <= 0) return list.map((e) => this.sleeperRow(e, t, cx, now, rail));
    const shown = this.allSleepers ? list : list.slice(0, SLEEPERS_SHOWN);
    const toggle = (_e, cx) => { this.allSleepers = !this.allSleepers; cx.notify(); };
    const more = rail
      ? h_flex().flex_none().justify_center().child(h_flex()
          .id("rail-asleep-more").w(RAIL_CELL).h(22).rounded(6).items_center().justify_center()
          .text_size(10.5).text_color(t.dim).cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
          .tooltip(this.allSleepers ? "Show fewer" : `${hidden} more asleep`)
          .on_click(toggle)
          .child(this.allSleepers ? svg("mods/workspace-chrome/chevron-down.svg").size(11).flex_none() : `+${hidden}`))
      : h_flex()
          .id("asleep-more").px(8).h(28).flex_none().rounded(8).items_center()
          .text_size(11.5).text_color(t.dim).cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
          .on_click(toggle)
          .child(this.allSleepers ? "Show fewer" : `${hidden} more`);
    return [...shown.map((e) => this.sleeperRow(e, t, cx, now, rail)), more];
  }

  menu(t, m) {
    const close = () => closeOverlay(props().overlay);
    const item = (id, icon, text, act) => h_flex()
      .id(id).h(31).px(8).gap(9).rounded(7).items_center().text_color(t.foreground)
      .hover((el) => el.bg(t.hover))
      .on_click(() => { close(); act(); })
      .child(svg(icon.includes("/") ? icon : `mods/workspace-chrome/${icon}.svg`).size(14).flex_none().text_color(t.muted))
      .child(div().flex_1().child(text));
    const items = m.sleeper
      ? [
          item("m-wake", "terminal", "Restore", () => wake(m.sleeper)),
          item("m-copy", "file-text", "Copy session id", () => copyText(m.sleeper.id)),
          item("m-forget", "x", "Stop tracking", () => forget(m.sleeper.id)),
        ]
      : [item("m-sleep", "mods/agent-cards/zzz.svg", "Sleep now", () => setShared(SLEEP_NOW, m.address))];
    return v_flex().w_full().p(5).bg(t.popover).text_size(12.8).children(items);
  }

  sortMenu(t) {
    const on = sortOf().id;
    return v_flex()
      .w_full()
      .p(5)
      .bg(t.popover)
      .text_size(12.8)
      .child(div().px(8).pt(4).pb(6).text_size(11).text_color(t.dim).child("Sort agents"))
      .children(SORTS.map((s) => h_flex()
        .id(`sort-${s.id}`)
        .h(31)
        .px(8)
        .gap(9)
        .rounded(7)
        .items_center()
        .text_color(t.foreground)
        .hover((el) => el.bg(t.hover))
        .on_click(() => {
          setShared("agents.sort", s.id);
          closeOverlay(props().overlay);
        })
        .child(svg(`mods/workspace-chrome/${s.icon}.svg`).size(14).flex_none().text_color(t.muted))
        .child(div().flex_1().child(s.label))
        .when(s.id === on, (el) => el.child(svg("mods/workspace-chrome/check.svg").size(14).flex_none().text_color(t.foreground)))));
  }

  peek(addr) {
    run("terminal.peek", { terminal: addr });
  }

  // Live sub-agents of `addr`, depth first, each with the tree lines in front of it.
  tree(all, addr, lead = []) {
    const kids = all.filter((k) => k.parent === addr && k.state === "live");
    return kids.flatMap((k, i) => {
      const last = i === kids.length - 1;
      return [
        { t: k, lines: [...lead, last ? "└" : "├"] },
        ...this.tree(all, k.address, [...lead, last ? "" : "│"]),
      ];
    });
  }

  subRow(t, s, shown, compact) {
    const k = s.t;
    const st = kidStatus(k, this.listed);
    const pic = icon(k.program, 14, t.foreground);
    const on = k.address === shown;
    return h_flex()
      .id(`sub-${k.address}`)
      .pl(70)
      .pr(8)
      .rounded(8)
      .h(26)
      .flex_none()
      .gap(0)
      .items_center()
      .text_size(12.5)
      .when(on, (el) => el.bg(t.raised))
      .hover((s) => s.bg(t.hover))
      .on_click(() => (this.listed.has(k.address) ? run("pane.focus", { terminal: k.address }) : this.peek(k.address)))
      .children(s.lines.map(l => div().self_start().mt(-4).w(9).h(17).mr(4).flex_none()
        .when(Boolean(l), el => el.border_l(1.5).border_color(t.input))
        .when(l === "└" || l === "├", el => el.border_b(1.5).rounded_bl(6))))
      .when(Boolean(pic), el => el.child(div().mr(8).child(pic)))
      .child(div().flex_1().truncate().text_color(on ? t.foreground : t.muted).child(k.name || k.template || k.program?.name || k.address))
      .child(this.status(t, { status: st }, compact));
  }

  // compact: a ! for blocked where a header already says "Needs you".
  status(t, a, compact = false) {
    const color = t[a.status] ?? t.dim;
    if (a.status === "working") return svg("mods/workspace-chrome/spinner.svg").size(12).mx(1).flex_none().text_color(t.working).spin(900);
    if (a.status === "waiting") return svg("mods/workspace-chrome/clock.svg").size(12).mx(1).flex_none().text_color(t.muted);
    if (a.status === "blocked" && compact) return div().size(14).flex_none().rounded(4).bg(t.blocked + "26").text_size(10.5).font_bold().text_color(t.blocked).flex().items_center().justify_center().child("!");
    if (a.status === "blocked") return div().flex_none().px(6).h(18).rounded(5).bg(t.blocked + "26").text_size(10.5).font_semibold().text_color(t.blocked).flex().items_center().child("Needs you");
    // Idle: a ring; done: a dot.
    if (a.status === "idle") return div().size(7).mx(3).flex_none().rounded(4).border(1.5).border_color(t.idle ?? t.dim);
    return div().size(7).mx(3).flex_none().rounded(4).bg(a.status === "done" ? color : t.dim + "00");
  }

  render(cx) {
    const t = theme();
    if (props()?.sortMenu) return this.sortMenu(t);
    if (props()?.menu) return this.menu(t, props().menu);
    this.sleepers = 0;
    const collapsed = narrow();
    const sort = sortOf();
    let list = agents();
    const all = terminals();
    this.migratePins(all);
    const shown = focused()?.agent;
    const now = Date.now();
    this.track(list, now);
    const reported = new Map(all.map((k) => [k.address, k.report?.msg ?? ""]));
    const onlyBackground = (a) => a.status === "idle" || (a.status === "working" && / still running$/.test(reported.get(a.address) ?? ""));
    list = list.map((a) => (this.tasks[a.address] && onlyBackground(a) ? { ...a, status: "waiting" } : a));
    this.listed = new Map(list.map((a) => [a.address, a.status]));
    // A kept sub-agent (one with a pane) is in agents() too: where a tree shows
    // it, it gets no row of its own, unless it's pinned.
    const nested = new Set(collapsed ? [] : list.flatMap((a) => this.tree(all, a.address).map((s) => s.t.address)));
    list = list.filter((a) => a.pinned || !nested.has(a.address));
    const tabCounts = new Map();
    for (const a of list) tabCounts.set(a.tab, (tabCounts.get(a.tab) ?? 0) + 1);
    const byPriority = sort.id === "priority";
    // A helper's done is its own row's news: it doesn't pull a working parent out of Working.
    const kidRank = (k) => { const s = kidStatus(k, this.listed); return RANK[s === "done" ? "idle" : s] ?? 0; };
    const urgency = new Map(list.map((a) => [a.address, Math.max(this.rank(a), ...this.tree(all, a.address).map((s) => kidRank(s.t)))]));
    const rankOf = (a) => urgency.get(a.address);
    if (byPriority) list = [...list].sort((x, y) => rankOf(y) - rankOf(x) || this.since(y) - this.since(x) || y.seq - x.seq);
    const pinned = list.filter((a) => a.pinned);
    const sleepAfter = Number(props()?.sleepAfter) || 0;
    const stale = (a) => !sleepAfter && !a.pinned && !a.focused && a.status === "idle" && rankOf(a) <= RANK.idle && this.since(a) && now - this.since(a) > INACTIVE_AFTER;
    const inactive = list.filter(stale);
    const sleepers = sleepAfter ? this.sleepers_(now) : [];
    const canSleep = (a) => Boolean(sleepAfter) && a.app === "claude-code" && LOCAL_ID.test(a.address);
    const sleepMenu = (a) => openOverlay({ mod: "agent-cards", kind: "popup", width: 200, height: 42, props: { menu: { address: a.address } } });
    if (sleepAfter) this.drowse(list, rankOf, sleepAfter, now, cx);
    const dormant = new Set(inactive.map((a) => a.address));
    const rest = list.filter((a) => !a.pinned && !dormant.has(a.address));
    list = [...pinned, ...rest, ...inactive];
    this.top = list.find((a) => rankOf(a) >= RANK.done);
    setAgentOrder(list.map((a) => a.address));

    const withKids = (a, i) => {
      const subs = collapsed ? [] : this.tree(all, a.address);
      const r = row(a, i, subs);
      if (this.folded.has(a.address)) return [r];
      return [r, ...subs.map((s) => this.subRow(t, s, shown, byPriority))];
    };

    // The fold chevron; folded, the count too, colored by the most urgent one.
    const fold = (a, subs) => {
      const sts = subs.map((s) => kidStatus(s.t, this.listed));
      const top = sts.reduce((m, s) => ((RANK[s] ?? 0) > (RANK[m] ?? 0) ? s : m), null);
      const open = !this.folded.has(a.address);
      return div()
        .id(`fold-${a.address}`)
        .h(18)
        .px(3)
        .gap(3)
        .flex()
        .items_center()
        .rounded(4)
        .text_size(11)
        .text_color(open ? t.dim : (t[top] ?? t.dim))
        .cursor_pointer()
        .hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_click((_e, cx) => {
          cx.stop_propagation();
          open ? this.folded.add(a.address) : this.folded.delete(a.address);
          cx.notify();
        })
        .child(svg(`mods/workspace-chrome/chevron-${open ? "down" : "right"}.svg`).size(11).flex_none())
        .when(!open, (el) => el.child(String(subs.length)));
    };

    // A row reads "space \u00b7 detail": the detail is a tab someone named or the
    // agent's own title, never an automatic tab number unless two rows would
    // otherwise read the same.
    // Read the pane snapshot once: every host read copies the whole list into JS.
    const leads = leadPanes(panes());
    const tabs = new Map(spaces().flatMap(s => s.tabs).map(tab => [tab.id, tab]));
    const labels = new Map(list.map(a => {
      const tab = tabs.get(a.tab);
      const many = tabCounts.get(a.tab) > 1;
      return [a.address, tab ? title(many ? { ...tab, named: false } : tab, many ? a : leads.get(a.tab)) : (a.title || a.program?.name || "")];
    }));
    const label = (a) => labels.get(a.address);
    this.labels = labels;
    const detail = new Map(list.map(a => [a.address, /^\d+$/.test(label(a)) ? null : label(a)]));
    const seen = {};
    for (const a of list) { const k = `${a.space_name}\u0000${detail.get(a.address) ?? ""}`; seen[k] = (seen[k] ?? 0) + 1; }
    for (const a of list) {
      if (detail.get(a.address) == null && seen[`${a.space_name}\u0000`] > 1) detail.set(a.address, label(a));
    }

    const row = (a, i, subs = []) => {
      const more = detail.get(a.address);
      // An agent on another machine (`vps/t7`) says which.
      const machine = a.address.includes("/") ? a.address.split("/")[0] : null;
      if (collapsed) {
        const pct = this.context[a.address];
        return h_flex().flex_none().justify_center().child(v_flex()
          .id(`ag-${a.address}`)
          .w(RAIL_CELL)
          .h(40)
          .rounded(6)
          .items_center()
          .justify_center()
          .gap(3)
          .when(a.focused, (el) => el.bg(t.selected))
          .cursor_pointer()
          .hover((s) => s.bg(t.hover))
          .tooltip([a.space_name, more, a.status === "waiting" ? this.tasks[a.address]?.text : null].filter(Boolean).join(" \u00b7 ") || label(a))
          .on_click(() => run("pane.focus", { pane: a.pane }))
          .when(canSleep(a), (el) => el.on_mouse_down("right", () => sleepMenu(a)))
          .child(div().relative().size(RAIL_AVATAR).flex_none()
            .child(this.avatar(a, t, cx, dormant.has(a.address), RAIL_AVATAR))
            .when(a.status !== "idle", (el) => el.child(h_flex().absolute().right(-3).bottom(-3).size(15).rounded(8).bg(t.chrome).items_center().justify_center().child(this.status(t, a, true)))))
          .child(div().w(RAIL_AVATAR - 2).h(3).flex_none().when(pct != null, (el) => el.bg(t.border).child(div().h_full().w(`${pct}%`).bg(contextColor(pct))))));
      }
      const when = this.since(a);
      const idle = a.status === "idle" && !a.focused;
      const isPinned = a.pinned;
      const pin = div()
        .id(`pin-${a.address}`)
        .flex_none()
        .p(2)
        .rounded(4)
        .text_color(t.dim)
        .cursor_pointer()
        .hover((s) => s.bg(t.hover).text_color(t.foreground))
        .tooltip(isPinned ? "Unpin" : "Pin to the top")
        .on_click((_e, cx) => {
          cx.stop_propagation();
          run("terminal.pin", { terminal: a.address, pinned: !isPinned });
          // The row moves away from under the pointer, and no hover-out comes.
          this.hovered = null;
          cx.notify();
        })
        .child(svg(`mods/workspace-chrome/${isPinned ? "pin-off" : "pin"}.svg`).size(13));
      // Under a space header the space goes without saying; an automatic tab number says nothing.
      // Without a space header above (priority, pinned) the row names its space.
      const full = byPriority || isPinned || dormant.has(a.address);
      const name = full ? a.space_name || label(a) : more ?? (/^\d+$/.test(label(a)) ? a.program?.name || label(a) : label(a));
      return h_flex()
        .id(`ag-${a.address}`)
        .px(8)
        .h(52)
        .flex_none()
        .rounded(8)
        .items_center()
        .gap(10)
        .when(a.focused, (el) => el.bg(t.selected))
        .cursor_pointer()
        .hover((s) => s.bg(t.hover))
        .on_hover((on, cx) => {
          if (on) this.hovered = a.address;
          else if (this.hovered === a.address) this.hovered = null;
          cx.notify();
        })
        .on_click(() => run("pane.focus", { pane: a.pane }))
        .when(canSleep(a), (el) => el.on_mouse_down("right", () => sleepMenu(a)))
        .child(div().id(`agent-fold-${a.address}`).flex_none()
          .when(subs.length > 0, el => el.on_click((_e, cx) => {
            cx.stop_propagation();
            this.folded.has(a.address) ? this.folded.delete(a.address) : this.folded.add(a.address);
            cx.notify();
          })).child(this.avatar(a, t, cx, dormant.has(a.address))))
        .child(v_flex().flex_1().min_w(0).gap(6)
          .child(h_flex().h(18).gap(9).items_center()
            .child(h_flex().flex_1().min_w(0).gap(5).items_center()
              .child(div().min_w(0).max_w(full && more ? 120 : 200).truncate().text_color(idle ? t.muted : t.foreground).child(name))
              .when(full && Boolean(more), el => el.child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(`\u00b7 ${more}`))))
            .when(Boolean(machine), el => el.child(div().text_size(10).text_color(t.dim).child(machine)))
            .when(subs.length > 0, el => el.child(fold(a, subs)))
            .when(this.hovered === a.address, el => el.child(pin))
            .when(this.hovered !== a.address && Boolean(when), el => el.child(div().flex_none().text_size(11).text_color(t.dim).child(duration(now - when))))
            .child(this.status(t, a, byPriority && !isPinned)))
          .child(this.contextBar(a, t)));
    };

    // Groups in list order: spaces (grouped) or priority sections. Agents of a
    // space are next to each other in agents(), so neighbours make a group.
    const groups = pinned.length ? [{ id: "pinned", label: "Pinned", status: null, members: pinned }] : [];
    for (const a of rest) {
      const r = rankOf(a) || RANK.idle;
      const id = byPriority ? `sec-${r}` : `sp-${a.space}`;
      if (groups.at(-1)?.id === id) groups.at(-1).members.push(a);
      else groups.push({ id, label: byPriority ? SECTION[r] : a.space_name || "", status: byPriority ? SECTION_STATUS[r] : null, members: [a] });
    }
    if (inactive.length) groups.push({ id: "inactive", label: "Inactive", status: null, members: inactive });
    if (sleepers.length) groups.push({ id: "asleep", label: "Asleep", status: null, members: sleepers, asleep: true });

    // A group's header; it folds the group. Folded, it says how many and the most urgent state.
    const header = (g) => {
      const open = !this.folded.has(g.id);
      const top = g.members.reduce((m, a) => ((RANK[a.status] ?? 0) > (RANK[m] ?? 0) ? a.status : m), null);
      return h_flex()
        .id(g.id)
        .px(8)
        .pt(8)
        .h(30)
        .flex_none()
        .gap(6)
        .items_center()
        .text_size(11)
        .font_medium()
        .cursor_pointer()
        .hover((s) => s.text_color(t.foreground))
        .on_click((_e, cx) => {
          open ? this.folded.add(g.id) : this.folded.delete(g.id);
          cx.notify();
        })
        .child(div().truncate().text_color(t[g.status] ?? t.dim).child(g.label))
        .when(byPriority || !open, (el) => el.child(div().text_color(t.dim).child(String(g.members.length))))
        .child(div().flex_1())
        .when(!open, (el) => el
          .when(!byPriority && top && top !== "idle", (el) => el.child(this.status(t, { status: top }, true)))
          .child(svg("mods/workspace-chrome/chevron-right.svg").size(11).flex_none().text_color(t.dim)));
    };
    // On the rail a line parts the groups, and only Inactive folds.
    const railGroup = (g, n) => {
      const open = g.id !== "inactive" || !this.folded.has(g.id);
      return [
        ...(n ? [div().h(1).mx(12).my(4).flex_none().bg(t.border)] : []),
        ...(g.id === "inactive" ? [h_flex().flex_none().justify_center().child(h_flex()
          .id("rail-inactive").w(RAIL_CELL).h(22).rounded(6).items_center().justify_center()
          .text_size(10.5).text_color(t.dim).cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
          .tooltip(`Inactive \u00b7 ${g.members.length}`)
          .on_click((_e, cx) => { open ? this.folded.add(g.id) : this.folded.delete(g.id); cx.notify(); })
          .child(open ? svg("mods/workspace-chrome/chevron-down.svg").size(11).flex_none() : `+${g.members.length}`))] : []),
        ...(!open ? [] : g.asleep ? this.sleeperRows(g.members, t, cx, now, true) : g.members.map((a, i) => row(a, i))),
      ];
    };
    const rows = collapsed
      ? groups.flatMap(railGroup)
      : groups.flatMap((g) => [header(g), ...(this.folded.has(g.id) ? [] : g.asleep ? this.sleeperRows(g.members, t, cx, now, false) : g.members.flatMap(withKids))]);

    return v_flex()
      .size_full()
      .min_h(0)
      .bg(t.chrome)
      .border_t(1)
      .border_color(t.border)
      .text_size(13)
      .when(!collapsed && !props()?.start, (el) =>
        el.child(
          h_flex()
            .px(16)
            .h(41)
            .pt(14)
            .pb(5)
            .flex_none()
            .items_center()
            .justify_between()
            .child(div().text_size(11.5).font_medium().text_color(t.dim).child("Agents"))
            .child(
              div()
                .id("ag-sort")
                .text_size(11)
                .text_color(t.dim)
                .hover((s) => s.text_color(t.foreground))
                .on_click(() => openOverlay({ mod: "agent-cards", kind: "popup", width: 200, height: 140, props: { sortMenu: true } }))
                .tooltip(`Sort agents: ${sort.label}`)
                .child(svg(`mods/workspace-chrome/${sort.icon}.svg`).size(14)),
            ),
        ),
      )
      .when(Boolean(props()?.start) && this.picker && !collapsed, (el) =>
        el.child(div().flex_none().mb(6).child(h_flex()
          .id("ag-start-wide")
          .h(42)
          .px(20)
          .gap(8)
          .items_center()
          .border_b(1)
          .border_color(t.border)
          .text_size(12.5)
          .text_color(t.foreground)
          .cursor_pointer()
          .hover((s) => s.bg(t.hover))
          .on_click(() => startAgent())
          .child(svg("mods/workspace-chrome/plus.svg").size(14).flex_none().text_color(t.muted))
          .child(div().flex_1().child("New agent"))
          .when(Boolean(startKey()), (el) => el.child(div().flex_none().px(6).h(20).rounded(5).border_1().border_color(t.border).bg(t.chrome)
            .flex().items_center().text_size(10.5).text_color(t.dim).child(startKey()))))),
      )
      .when(Boolean(props()?.start) && this.picker && collapsed, (el) =>
        el.child(h_flex().flex_none().pt(8).pb(4).pr(RAIL_BAR).justify_center().child(div()
          .id("rail-start")
          .size(RAIL_CELL)
          .rounded(6)
          .flex()
          .items_center()
          .justify_center()
          .text_color(t.dim)
          .hover((s) => s.bg(t.hover).text_color(t.foreground))
          .tooltip(startKey() ? `New agent (${startKey()})` : "New agent")
          .on_click(() => startAgent())
          .child(svg("mods/workspace-chrome/plus.svg").size(14)))),
      )
      .when(list.length === 0 && !sleepers.length && !collapsed, (el) =>
        el.child(div().px(12).text_size(12).text_color(t.dim).child("No agent status yet. Agents show up here when they report their status. Older versions and agents inside tmux may not.")),
      )
      .child(v_flex().id("ag-list").flex_1().min_h(0).px(collapsed ? 0 : 8).when(collapsed, (el) => el.pr(RAIL_BAR)).overflow_y_scrollbar().mode("always").children(rows))
      .when(collapsed, (el) =>
        el.child(
          h_flex()
            .h(28)
            .pr(RAIL_BAR)
            .items_center()
            .justify_center()
            .child(
              div()
                .id("collapse")
                .text_size(13)
                .text_color(t.dim)
                .hover((s) => s.text_color(t.foreground))
                .on_click(toggleSidebar)
                .child("»"),
            ),
        ),
      );
  }
}
