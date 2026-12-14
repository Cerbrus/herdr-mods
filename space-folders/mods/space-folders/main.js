// Workspace spaces: stable colored avatars, worktrees under their checkout,
// grouped by machine when more than one is known. After a space's name, the repo
// its first terminal is in now, only where unusual: branch, ahead/behind, a branch
// not pushed yet or one whose upstream is gone. Agent state lives in the agents list, not here. Click to
// switch, right-click for its menu, drag to reorder.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle } from "gpui-base";
import { spaces, machines, panes, agents, run, openOverlay, exec, hc, notify, knownAgents, theme, shared, setShared, nextCommand, watchFolder, window, layout, checking, props } from "herdr";
import { state, seeded, seed, folderOf, assign, placeFolder, childrenOf, parentOf, subtree, walk, fits, claimIncoming } from "./folders.js";
import { FolderEdit } from "./folder-edit.js";
import * as config from "./config.js";

const GUIDE_X = 13;
const INDENT = 16;
const FOLDER_HIGH = 28;
// How far a row's content moves right when it is `depth` folders deep.
const inset = (depth) => (depth ? depth * INDENT + 4 : 0);
const FOLDED_KEY = "spaces.folders.folded";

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

// Where a space is now: its first terminal's live folder, else where it was made.
// `ps`: panes(), read once by the caller (each read copies every pane).
function place(s, ps) {
  const tabs = new Set((s.tabs ?? []).map((c) => c.id));
  return ps.find((p) => tabs.has(p.tab) && p.cwd)?.cwd || s.folder;
}
const rowHeight = ({ tree }) => (tree ? 28 : 30);
const RAIL_CELL = 34;
// What the rail's tree may spend on indenting: the cell less an avatar and its margins.
const RAIL_INDENT = 14;
// Room for the list's scrollbar on the rail, so the cells clear it.
const RAIL_BAR = 6;
// A space's name and its git tail never shrink below this, so a short one ("api")
// stays readable instead of turning into an ellipsis next to a long branch.
const SIDE_MIN = 48;
const FOLD_BAR = 31;
const railCell = (el) => h_flex().flex_none().justify_center().child(el);
const where = (s, ps) => JSON.stringify([s.machine ?? null, place(s, ps)]);
const base = (path) => path.replace(/\/+$/, "").split("/").pop();
// A repo's name from its git folder: the folder holding .git, a bare repo's own
// name, or the folder holding a hidden bare repo (<project>/.bare).
const repoName = (common) => {
  if (common.endsWith("/.git")) return base(common.slice(0, -5));
  const own = base(common);
  return own === ".bare" ? base(common.slice(0, -own.length - 1)) : own.replace(/\.git$/, "");
};
// The GitHub page of a remote URL: https, ssh:// or scp-style (git@github.com:owner/repo.git).
const github = (url) => {
  const m = /github\.com[:/]([^/\s]+\/[^/\s]+?)(?:\.git)?\/?$/.exec(url);
  return m ? `https://github.com/${m[1]}` : null;
};
// Changes made outside Herdr (an editor's save, a commit in another app): looked
// for this often, in repos the list shows, while the window is in front.
const FALLBACK = 60000;
// Places looked at together (two git runs each). All at once, a few hundred spaces
// run out of the app's open files (256 when started from the Dock on macOS) or
// past a machine core's 16 running execs, and those spaces wait for FALLBACK.
const AT_ONCE = 6;
const FETCH_EVERY = 5 * 60000;
const GIT_SLOW = 60000;
const NO_PROMPT = ["-c", "credential.interactive=never"];
const LOG = 8;
const ARGV = config.ARGV ?? null;
const PULL_ASK = "spaces.folders.pull";
const PULLABLE = "spaces.folders.pullable";
const PUSH_ASK = "spaces.folders.push";
const PUSH_SLOW = 5 * 60000;
const ASK_FOR = 10 * 60000;
const PROMPT = "❯", RULE = /^─+$/, CLEARED = /^❯ \/clear$/;
const TASKS = {
  rebase: (g) => `Rebase ${g.branch} onto its upstream branch (it is ${g.ahead} ahead and ${g.behind} behind) and resolve any conflicts. Don't push.`,
  gone: (g) => `Clean up ${g.branch}: its upstream branch was deleted. Check whether its work reached the default branch (it may have been squashed or rebased). If it did, ${g.linked ? "remove this worktree and delete the branch" : "switch to the default branch, pull it and delete the branch"}. If not, tell me what would be lost.`,
};

function awaitsFirstMessage(screen, turn) {
  const lines = screen.split(/\r?\n/).map((line) => line.replace(/ /g, " ").trim());
  const prompt = lines.map((line, at) => line.startsWith(PROMPT) && RULE.test(lines[at - 1] ?? "") && RULE.test(lines[at + 1] ?? "")).lastIndexOf(true);
  if (prompt < 0 || lines[prompt] !== PROMPT) return false;
  return !turn || CLEARED.test(lines.slice(0, prompt - 1).filter((line) => line).pop() ?? "");
}

const failure = (r) => (r.stderr || r.stdout).trim().split("\n").slice(-3).join("\n") || `git exited with ${r.code}`;
const commits = (count, list) => [...list, ...(count > list.length ? [`…and ${count - list.length} more`] : [])].join("\n");

// Every run, finished: a place isn't done while one of its runs still holds a slot.
async function all(...runs) {
  const done = await Promise.allSettled(runs);
  const failed = done.find((d) => d.status === "rejected");
  if (failed) throw failed.reason;
  return done.map((d) => d.value);
}

// What a stored color name looks like on an avatar (the same in every mod
// that draws space avatars): one strong color per hue, light and dark alike.
const MARK = { ansi6: "#22a99a", ansi3: "#e3814f", ansi4: "#5b8def", ansi5: "#8b7cf6", ansi2: "#3fae6a", ansi1: "#d9649a" };

// Keep the whole leading emoji in the avatar (same rule in spaces and picker).
// Newer pictographs such as 🖥 may be drawn as emoji without VS16. A trailing
// selector, modifier or joiner can signal that we matched only part of a glyph.
const EMOJI = /^(?:[#*0-9]\uFE0F?\u20E3|\p{Regional_Indicator}{2}|(?:\p{Emoji_Presentation}|(?=[\u{1F000}-\u{1FFFF}])\p{Extended_Pictographic}|\p{Extended_Pictographic}(?=\uFE0F)|\p{Emoji_Modifier_Base}(?=\p{Emoji_Modifier}))\uFE0F?[\p{Emoji_Modifier}\u{E0020}-\u{E007F}]*(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*)(?![\p{Grapheme_Extend}\p{Emoji_Modifier}\u200D])/u;
const PREFIXES = (config.AVATAR_PREFIXES ?? []).map((prefix) => prefix.toLowerCase());
function spaceAvatar(name) {
  const prefix = PREFIXES.find((candidate) => name.length > candidate.length && name.toLowerCase().startsWith(candidate));
  const rest = prefix ? name.slice(prefix.length) : name;
  return EMOJI.exec(rest)?.[0] ?? ([...rest][0]?.toUpperCase() ?? "?");
}

// A space speaks up only when something in it needs you.
export function glyph(status) {
  return status === "blocked" || status === "done" ? "●" : "·";
}

export function tone(t, status) {
  return t[status] ?? t.unknown;
}

export default class Spaces extends View {
  init(_props, cx) {
    if (props()?.mode) { this.edit = new FolderEdit(); this.edit.init(cx); return; }
    this.git = {}; // where() -> { name, branch, ahead, behind, repo, linked }, null: not a repo
    this.checked = {}; // where() -> when it was last looked at
    this.unsure = new Set(); // where()s git couldn't answer for (a machine away)
    this.pending = new Set(); // where()s to look at next
    this.busy = {}; // pane -> an agent working or a program in front of its shell
    this.ready = {}; // machine -> its layout was readable at the last look
    this.at = {}; // space -> its where() at the last look
    this.watching = new Map(); // local repos' pending folder watches
    this.fetched = {}; // repo -> when it was last fetched
    this.fetching = false;
    this.pulling = new Set(); // where()s being fast-forwarded
    this.pushing = new Set(); // where()s being pushed
    this.pullable = {}; // folder -> [{ key, name }] that can fast-forward
    this.asked = Date.now();
    // Spaces made while this runs wait (at most a moment) for their git, so a
    // worktree appears under its repo instead of jumping there.
    this.shown = new Set(spaces().map((s) => s.id));
    this.born = {};
    this.pressed = null;
    this.over = null;
    this.scroll = ScrollHandle.new(); // the list's position: the active space is brought into view through it
    this.activeAt = -1; // the active space's place among the list's children (headers and rows), -1 when not drawn
    this.machines = [];
    try {
      this.reconnecting = JSON.parse(localStorage.getItem("machines.reconnecting") ?? "{}");
      if (!this.reconnecting || typeof this.reconnecting !== "object" || Array.isArray(this.reconnecting)) this.reconnecting = {};
      for (const state of Object.values(this.reconnecting)) state.busy = false;
    } catch { this.reconnecting = {}; }
    try { this.folded = new Set(JSON.parse(localStorage.getItem("machines.folded") ?? "[]")); } catch { this.folded = new Set(); }
    try { this.foldersFolded = new Set(JSON.parse(localStorage.getItem(FOLDED_KEY) ?? "[]")); } catch { this.foldersFolded = new Set(); }
    this.refreshMachines(cx);
    cx.timer.every(15000, cx => this.refreshMachines(cx));
    // Refresh only when the refs could have changed (see `due`).
    cx.timer.every(250, (cx) => this.checkNew(cx));
    cx.spawn(async (cx) => {
      for (;;) {
        const command = await nextCommand();
        const ask = shared(PUSH_ASK);
        if (command !== "push" || !ask) continue;
        setShared(PUSH_ASK, null);
        if (Date.now() - ask.at < ASK_FOR && ask.key in this.git) this.push(ask, cx);
      }
    });
  }

  checkNew(cx) {
    const now = Date.now();
    const sp = spaces();
    if (!seeded() && sp.length && !checking()) seed(sp);
    claimIncoming(sp);
    for (const s of sp) if (!this.shown.has(s.id)) this.born[s.id] ??= now;
    const due = this.due(now, sp, panes());
    if (due.size) this.refreshGit(due, cx);
    this.fetchDue(now, cx);
    const ask = shared(PULL_ASK);
    if (ask?.at > this.asked) {
      this.asked = ask.at;
      setShared(PULL_ASK, null);
      this.pull(this.pullable[ask.folder] ?? [], cx);
    }
    if (sp.some((s) => !this.shown.has(s.id)) || this.orderingDue(now)) cx.notify();
  }

  // Places whose git could have changed: new ones (a new space, a cd), where a
  // command or an agent's turn just ended (a checkout, a commit, edits), those on
  // a machine that is back, and repos in view whose fallback is due.
  due(now, sp, ps) {
    // Moved there: what it knew of that place may be old.
    const at = {};
    for (const s of sp) at[s.id] = where(s, ps);
    const keys = new Set(Object.values(at).filter((k) => JSON.parse(k)[1]));
    for (const k of Object.keys(this.git)) if (!keys.has(k)) {
      delete this.git[k];
      delete this.checked[k];
      this.unsure.delete(k);
    }
    const repos = new Set(Object.values(this.git).filter(Boolean).map((g) => g.repo));
    for (const [repo, pending] of this.watching) if (!repos.has(JSON.stringify([null, repo]))) {
      this.watching.delete(repo);
      pending.cancel();
    }
    const due = new Set([...keys].filter((k) => !(k in this.git)));
    for (const [id, k] of Object.entries(at)) if (this.at[id] && this.at[id] !== k && keys.has(k)) due.add(k);
    this.at = at;
    const spaceOf = {};
    for (const s of sp) for (const t of s.tabs ?? []) spaceOf[t.id] = s;
    const busy = {};
    for (const p of ps) {
      if (!p.terminal || !spaceOf[p.tab]) continue;
      busy[p.pane] = p.status === "working" || !(p.program?.shell || p.program?.agent);
      if (this.busy[p.pane] && !busy[p.pane]) this.sameRepo(at[spaceOf[p.tab].id], keys).forEach((k) => due.add(k));
    }
    this.busy = busy;
    for (const m of machines()) {
      const ready = m.layout === "ready";
      if (ready && this.ready[m.name] === false) for (const k of keys) if (JSON.parse(k)[0] === m.name) due.add(k);
      this.ready[m.name] = ready;
    }
    if (window().active) {
      for (const k of keys) {
        const asks = this.git[k] || this.unsure.has(k);
        if (asks && !this.folded.has(JSON.parse(k)[0]) && now - (this.checked[k] ?? 0) > FALLBACK) due.add(k);
      }
    }
    return due;
  }

  // `key` and the other places in its repo (a commit there moves their ahead/behind).
  sameRepo(key, keys) {
    const repo = this.git[key]?.repo;
    return [key, ...(repo ? [...keys].filter((k) => this.git[k]?.repo === repo) : [])];
  }

  refreshMachines(cx) {
    cx.spawn(async cx => {
      try { const r = await hc(["machine", "ls", "--json"]); if (r.code === 0) this.machines = (JSON.parse(r.stdout).machines ?? []).filter((m) => !m.temporary); } catch {}
      cx.notify();
    });
  }

  rebuilt(machine) {
    return machine?.state === "unreachable" && /^a different core answers there \("[^"]+"\)$/.test(machine.why ?? "");
  }

  reconnect(machine, cx) {
    const name = machine.name;
    if (this.reconnecting[name]?.busy) return;
    const state = this.reconnecting[name] ??= { machine, removed: false };
    state.busy = true;
    state.error = null;
    localStorage.setItem("machines.reconnecting", JSON.stringify(this.reconnecting));
    cx.notify();
    cx.spawn(async cx => {
      try {
        const ask = async args => {
          const r = await hc([...args, "--json"]);
          if (r.code !== 0) {
            let error;
            try { error = JSON.parse(r.stdout || r.stderr).error?.message; } catch {}
            throw new Error(error || r.stderr || r.stdout || "Couldn't connect.");
          }
        };
        if (!state.removed) {
          await ask(["machine", "rm", name]);
          state.removed = true;
          localStorage.setItem("machines.reconnecting", JSON.stringify(this.reconnecting));
        }
        const args = ["machine", "add"];
        if (machine.via) args.push("--via", machine.target);
        else args.push(machine.target);
        args.push("--name", name);
        if (machine.session) args.push("--session", machine.session);
        if (machine.temporary) args.push("--temp");
        await ask(args);
        this.folded.delete(name);
        localStorage.setItem("machines.folded", JSON.stringify([...this.folded]));
        delete this.reconnecting[name];
      } catch (e) {
        state.error = String(e.message ?? e);
        state.busy = false;
      }
      localStorage.setItem("machines.reconnecting", JSON.stringify(this.reconnecting));
      this.refreshMachines(cx);
      cx.notify();
    });
  }

  // One look at a time, each place once however often it was asked for meanwhile.
  refreshGit(keys, cx) {
    for (const k of keys) this.pending.add(k);
    if (this.refreshing) return;
    this.refreshing = true;
    cx.spawn(async (cx) => {
      while (this.pending.size) {
        const keys = [...this.pending];
        this.pending.clear();
        let next = 0;
        await Promise.all(Array.from({ length: Math.min(AT_ONCE, keys.length) }, async () => {
          while (next < keys.length) await this.check(keys[next++], cx);
        }));
      }
      this.refreshing = false;
      cx.notify();
    });
  }

  // One place's git: branch, ahead/behind, its repo.
  async check(key, cx) {
    const [on, cwd] = JSON.parse(key);
    this.checked[key] = Date.now();
    this.unsure.delete(key);
    try {
      // Ref-only reads avoid scanning the worktree or waking its index watch.
      // Two reads: a folder name may itself contain a newline.
      const [r, common] = await all(
        exec("git", ["rev-parse", "--path-format=absolute", "--show-toplevel"], { cwd, on }),
        exec("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd, on }),
      );
      if (r.code !== 0 || common.code !== 0) {
        // Only git's own "no" is remembered as no repo; anything else is asked again.
        if (!/not a git repository/i.test(r.code !== 0 ? r.stderr : common.stderr)) {
          this.unsure.add(key);
          this.git[key] ??= null;
        } else this.git[key] = null;
        return;
      }
      // The repo's own .git folder names it; a worktree's top differs from it.
      const top = r.stdout.replace(/\n$/, ""), repo = common.stdout.replace(/\n$/, "");
      const [branch, counts, origin] = await all(
        exec("git", ["symbolic-ref", "-q", "HEAD"], { cwd, on }),
        exec("git", ["rev-list", "--left-right", "--count", "HEAD...@{upstream}"], { cwd, on }),
        exec("git", ["remote", "get-url", "origin"], { cwd, on }),
      );
      const name = repoName(repo);
      const ref = branch.code === 0 ? branch.stdout.trim() : null;
      const [ahead, behind] = counts.code === 0 ? counts.stdout.trim().split(/\s+/).map(Number) : [0, 0];
      let upstream = counts.code === 0 ? "ok" : null;
      if (!upstream && ref) {
        const set = await exec("git", ["for-each-ref", "--format=%(upstream)", ref], { cwd, on });
        upstream = set.code === 0 && set.stdout.trim() ? "gone" : origin.code === 0 ? "none" : null;
      }
      const log = (count, range) => count ? exec("git", ["log", `--max-count=${LOG}`, "--format=%h %s", range], { cwd, on })
        .then((l) => l.code === 0 ? l.stdout.trim().split("\n").filter(Boolean) : []) : [];
      const [out, incoming] = await all(log(ahead, "@{upstream}..HEAD"), log(behind, "HEAD..@{upstream}"));
      const info = { name, branch: ref ? ref.replace(/^refs\/heads\//, "") : "(detached)", ahead, behind, upstream, out, incoming, remote: origin.code === 0, repo: JSON.stringify([on, repo]), linked: repo !== `${top}/.git`, web: origin.code === 0 ? github(origin.stdout.trim()) : null };
      this.git[key] = info;
      if (!on) this.watch(repo, cx);
    } catch {
      // Couldn't ask (the machine is away): keep what it showed, look again later.
      this.git[key] ??= null;
      this.unsure.add(key);
    }
  }

  watch(repo, cx) {
    if (this.watching.has(repo)) return;
    const pending = watchFolder(repo);
    this.watching.set(repo, pending);
    cx.spawn(async (cx) => {
      let current = pending;
      try {
        for (;;) {
          await current;
          if (this.watching.get(repo) !== current) return;
          const mine = JSON.stringify([null, repo]);
          const keys = Object.keys(this.git).filter((k) => this.git[k]?.repo === mine);
          if (!keys.length) break;
          this.refreshGit(keys, cx);
          current = watchFolder(repo);
          this.watching.set(repo, current);
        }
      } catch {}
      if (this.watching.get(repo) === current) this.watching.delete(repo);
    });
  }

  fetchDue(now, cx) {
    if (this.fetching || !window().active) return;
    const keys = Object.keys(this.git);
    const repos = new Map();
    for (const k of keys) {
      const g = this.git[k];
      if (g?.remote && !this.folded.has(JSON.parse(k)[0]) && !repos.has(g.repo) && now - (this.fetched[g.repo] ?? 0) > FETCH_EVERY) repos.set(g.repo, k);
    }
    if (!repos.size) return;
    this.fetching = true;
    cx.spawn(async (cx) => {
      for (const [repo, k] of repos) {
        this.fetched[repo] = Date.now();
        const [on, cwd] = JSON.parse(k);
        try { await exec("git", [...NO_PROMPT, "fetch", "--prune", "--quiet"], { cwd, on, timeout: GIT_SLOW }); } catch {}
        this.refreshGit(this.sameRepo(k, Object.keys(this.git)), cx);
      }
      this.fetching = false;
    });
  }

  working() {
    const ps = panes();
    const busy = new Set(agents().filter((a) => a.status === "working").map((a) => a.space));
    return new Set(spaces().filter((s) => busy.has(s.id)).map((s) => where(s, ps)));
  }

  pull(targets, cx) {
    const working = this.working();
    const busy = targets.filter((p) => working.has(p.key));
    const go = targets.filter((p) => !working.has(p.key) && !this.pulling.has(p.key));
    if (busy.length && !go.length) {
      notify({ title: `An agent is working in ${busy.map((p) => p.name).join(", ")}`, body: "Pull once it is done.", level: "warning" });
      return;
    }
    if (!go.length) return;
    for (const p of go) this.pulling.add(p.key);
    cx.notify();
    cx.spawn(async (cx) => {
      const failed = [];
      for (const p of go) {
        const [on, cwd] = JSON.parse(p.key);
        let error = null;
        try {
          const fetched = await exec("git", [...NO_PROMPT, "fetch", "--quiet"], { cwd, on, timeout: GIT_SLOW });
          const merged = fetched.code ? fetched : await exec("git", ["merge", "--ff-only", "--quiet", "@{upstream}"], { cwd, on, timeout: GIT_SLOW });
          if (merged.code) error = failure(merged);
        } catch (e) { error = String(e?.message ?? e); }
        if (error) failed.push({ name: p.name, error });
        this.pulling.delete(p.key);
        this.refreshGit(this.sameRepo(p.key, Object.keys(this.git)), cx);
        cx.notify();
      }
      const skipped = busy.length ? `Skipped, an agent is working: ${busy.map((p) => p.name).join(", ")}` : "";
      const pulled = go.filter((p) => !failed.some((f) => f.name === p.name));
      if (failed.length) notify({ title: `Couldn't pull ${failed.length === 1 ? failed[0].name : `${failed.length} spaces`}`, body: [...failed.map((f) => `${f.name}: ${f.error}`), skipped].filter(Boolean).join("\n"), level: "error" });
      else if (go.length > 1 || skipped) notify({ title: `Pulled ${pulled.map((p) => p.name).join(", ")}`, body: skipped, level: skipped ? "warning" : "success" });
    });
  }

  askPush(w, key, g, cx) {
    const [on, cwd] = JSON.parse(key);
    const publish = g.upstream === "none";
    cx.spawn(async () => {
      const head = await exec("git", ["symbolic-ref", "--short", "refs/remotes/origin/HEAD"], { cwd, on }).catch(() => null);
      const main = head && !head.code ? head.stdout.trim().replace(/^origin\//, "") : null;
      const base = main ? g.branch === main : g.branch === "master" || g.branch === "main";
      const detail = [
        ...(base ? [`${g.branch} is the default branch: this lands on it without a pull request.`] : []),
        ...(publish ? [`Creates origin/${g.branch} and makes it the branch's upstream.`] : [`${g.ahead} to push to its upstream:`, commits(g.ahead, g.out ?? [])]),
      ].join("\n");
      setShared(PUSH_ASK, { key, branch: g.branch, publish, at: Date.now() });
      openOverlay({ mod: "confirm", kind: "dialog", width: 460, height: Math.min(420, 150 + 19 * detail.split("\n").length), props: {
        title: base ? `Push to ${g.branch}, the default branch?` : publish ? `Publish ${g.branch}?` : `Push ${g.branch}?`,
        detail, command: { name: "space-folders.push" },
      } });
    });
  }

  push(ask, cx) {
    const [on, cwd] = JSON.parse(ask.key);
    this.pushing.add(ask.key);
    cx.notify();
    cx.spawn(async (cx) => {
      let error = null;
      try {
        const pushed = await exec("git", ask.publish ? ["push", "--quiet", "-u", "origin", "HEAD"] : ["push", "--quiet"], { cwd, on, timeout: PUSH_SLOW });
        if (pushed.code) error = failure(pushed);
      } catch (e) { error = String(e?.message ?? e); }
      this.pushing.delete(ask.key);
      this.refreshGit(this.sameRepo(ask.key, Object.keys(this.git)), cx);
      notify(error ? { title: `Couldn't push ${ask.branch}`, body: error, level: "error" } : { title: `${ask.publish ? "Published" : "Pushed"} ${ask.branch}`, level: "success" });
      cx.notify();
    });
  }

  handOff(w, key, task, cx) {
    const [on, cwd] = JSON.parse(key);
    cx.spawn(async () => {
      run("space.select", { id: w.id });
      if (await this.reuse(w, task)) return;
      let argv = ARGV;
      if (!argv) { try { argv = (await knownAgents({ on })).find((a) => a.installed)?.run; } catch {} }
      run("tab.new", { space: w.id, folder: cwd, argv: argv ?? ["claude"], task });
    });
  }

  async reuse(w, task) {
    const idle = agents().filter((a) => a.space === w.id && a.status === "idle");
    if (!idle.length) return false;
    const listed = await hc(["ls", "--all", "--json"]).catch(() => null);
    if (!listed || listed.code) return false;
    const turns = new Map((JSON.parse(listed.stdout).terminals ?? []).map((terminal) => [terminal.address, terminal.turn]));
    for (const agent of [...idle.filter((a) => a.focused), ...idle.filter((a) => !a.focused)]) {
      const screen = await hc(["read", agent.address]).catch(() => null);
      if (!screen || screen.code || !awaitsFirstMessage(screen.stdout, turns.get(agent.address))) continue;
      const sent = await hc(["send", "--if", "idle", agent.address, task]).catch(() => null);
      if (!sent || sent.code) return false;
      run("tab.select", { id: agent.tab });
      run("pane.focus", { terminal: agent.address });
      return true;
    }
    return false;
  }

  menu(w) {
    const ps = panes();
    const g = this.git[where(w, ps)];
    openOverlay({ mod: "space-folders", kind: "popup", width: 210, height: 290, props: { mode: "space", space: w.id, path: w.machine ? null : place(w, ps), git: g ? (g.linked ? "linked" : "main") : null } });
  }

  orderingDue(now) {
    return this.ordering && now - this.ordering.at >= 1000
      && this.ordering.machines.every(name => machines().some(m => m.name === name && m.layout === "ready"));
  }

  // Spaces in order, each worktree space moved under its main checkout's.
  ordered() {
    const sp = spaces(), ps = panes();
    const ready = (w) => this.shown.has(w.id) || where(w, ps) in this.git || Date.now() - (this.born[w.id] ??= Date.now()) > 1500;
    for (const w of sp) if (!this.shown.has(w.id) && ready(w)) this.shown.add(w.id);
    const list = sp.map((w, i) => {
      const key = where(w, ps);
      return { w, i, key, g: this.git[key] ?? null };
    });
    const mains = new Set(list.filter((r) => r.g && !r.g.linked).map((r) => r.g.repo));
    const nested = (r) => r.g?.linked && mains.has(r.g.repo);
    const groups = [];
    const st = state();
    const placed = new Set(); // repos whose worktrees are listed (under the first of its spaces)
    for (const r of list) {
      if (nested(r)) continue;
      const folder = folderOf(r.w, st);
      const group = [{ ...r, tree: null, folder }];
      groups.push(group);
      if (!r.g || r.g.linked || placed.has(r.g.repo)) continue;
      placed.add(r.g.repo);
      const kids = list.filter((k) => nested(k) && k.g.repo === r.g.repo);
      kids.forEach((k, n) => group.push({ ...k, tree: n === kids.length - 1 ? "└─" : "├─", folder }));
    }
    const shownOrder = walk(st).map((f) => f.id);
    const rank = (id) => shownOrder.indexOf(id);
    const out = groups.map((group, n) => ({ group, n })).sort((a, b) => rank(a.group[0].folder) - rank(b.group[0].folder) || a.n - b.n).flatMap((s) => s.group);
    // Simulate the batch so later indexes include earlier moves. An attempted
    // write can lose a sync conflict: allow the echo to settle before retrying.
    const order = sp.map(w => w.id);
    const target = out.map(r => r.w.id);
    const key = JSON.stringify([order, target, machines()]);
    if (order.every((id, i) => id === target[i])) {
      this.ordering = null;
    } else if (this.ordering?.key !== key || this.orderingDue(Date.now())) {
      const moved = new Set();
      this.ordering = { key, at: Date.now(), machines: [] };
      for (let i = 0; i < out.length; i++) {
        const from = order.indexOf(out[i].w.id);
        if (from === i) continue;
        run("space.move", { id: out[i].w.id, index: i + 1 });
        moved.add(out[i].w.machine ?? null);
        order.splice(i, 0, order.splice(from, 1)[0]);
      }
      this.ordering.machines = [...moved];
    }
    return out.filter(r => this.shown.has(r.w.id));
  }

  // The rows, under a header per machine once one isn't this computer.
  grouped(t, collapsed) {
    const rows = this.ordered();
    const draw = (r) => (collapsed ? this.compact(r, t) : this.row(r, t));
    // Where the active space's row lands among the children this returns: the list scrolls by its direct
    // children, and machine headers, login notes and loading rows count too.
    this.activeAt = -1;
    let before = 0;
    const remote = [...new Set([...rows.map(r => r.w.machine).filter(Boolean), ...this.machines.map(m => m.name), ...Object.keys(this.reconnecting)])].sort();
    const loading = m => {
      const layout = machines().find(k => k.name === m)?.layout;
      return layout === "loading" || (!layout && this.machines.some(k => k.name === m && k.state === "connected"))
        || spaces().some(s => (s.machine ?? null) === m && !this.shown.has(s.id));
    };
    const loadingRow = m => h_flex().id(`machine-loading-${m ?? "local"}`).h(28).flex_none().px(collapsed ? 0 : 8).items_center().when(collapsed, el => el.justify_center()).text_size(12).text_color(t.dim).child(collapsed ? "…" : "Loading…");
    if (!remote.length) {
      if (loading(null) && !rows.length) return [loadingRow(null)];
      const local = this.foldered(rows, t, collapsed);
      this.activeAt = local.active;
      return local.items;
    }
    const machineNames = [null, ...remote];
    return machineNames.flatMap((m) => {
      const mine = rows.filter((r) => (r.w.machine ?? null) === m);
      const repair = this.reconnecting[m];
      const machine = this.machines.find(k => k.name === m) ?? repair?.machine;
      const connected = !m || machine?.state === "connected";
      const rebuilt = this.rebuilt(machine) || !!repair;
      const login = machine?.state === "needs_login" ? `hc machine login ${m}` : null;
      const folded = this.folded.has(m);
      const icon = svg(`mods/workspace-chrome/${m ? "server" : "monitor"}.svg`).size(13).flex_none();
      const badge = div().absolute().right(-3).bottom(-2).size(6).rounded(3).border_1().border_color(t.chrome).bg(connected ? t.ansi2 : t.dim);
      const head = h_flex().id(`machine-${m ?? "local"}`).h(26).flex_none().px(collapsed ? 0 : 8).gap(7).items_center().text_size(11).text_color(t.dim)
        .when(collapsed, el => el.mt(4).w(RAIL_CELL).justify_center().rounded(6).tooltip(login ? `${m} needs a login: run ${login}. Click for Copy.` : m ? `${m} · ${connected ? "connected" : (machine?.state ?? "asleep").replace(/_/g, " ")}` : "This computer"))
        .cursor_pointer().hover(s => s.bg(t.hover))
        .on_click((_e, cx) => {
          if (collapsed && login) { run("app.settings", { section: "machines" }); return; }
          folded ? this.folded.delete(m) : this.folded.add(m);
          localStorage.setItem("machines.folded", JSON.stringify([...this.folded]));
          cx.notify();
        })
        .when(machine?.keeps_running_after_logout === false, el => el.child(div().id(`machine-logout-${m}`)
          .flex_none().text_color(t.blocked).tooltip("Agents stop when you disconnect. Click for the fix.")
          .on_click((_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "machine-add", kind: "dialog", width: 560 }); }).child("⚠")))
        .when(!collapsed, el => el.child(icon))
        .when(collapsed, el => el.child(div().relative().flex_none().child(icon).when(Boolean(m), el => el.child(badge))))
        .when(!collapsed, el => el.child(div().flex_1().truncate().child(m ?? "This computer"))
          .when(!connected && !rebuilt && !login, el => el.child(div().flex_none().child((machine?.state ?? "asleep").replace(/_/g, " "))))
          .when(rebuilt, el => el.child(h_flex().flex_none().gap(3).items_center()
            .child(div().max_w(140).truncate().child(repair?.error || "rebuilt ·"))
            .child(div().id(`machine-connect-${m}`).text_color(repair?.error ? t.blocked : t.muted)
              .hover(s => s.text_color(t.foreground))
              .tooltip(repair?.error || "This machine was rebuilt or replaced. Click to connect to the new one.")
              .on_click((_e, cx) => { cx.stop_propagation(); this.reconnect(machine, cx); })
              .child(repair?.busy ? "Connecting…" : "Connect"))))
          .when(connected, el => el.child(div().id(`machine-add-${m ?? "local"}`).flex_none().px(4).rounded(4).hover(s => s.bg(t.hover).text_color(t.foreground))
            .on_click((_e, cx) => { cx.stop_propagation(); run("space.new", { machine: m ?? "" }); }).child("+")))
          .child(div().size(6).rounded(3).flex_none().bg(connected ? t.ansi2 : t.dim))
          .child(svg(`mods/workspace-chrome/chevron-${folded ? "right" : "down"}.svg`).size(11).flex_none()));
      const empty = h_flex().id(`machine-new-${m ?? "local"}`).h(28).flex_none().px(collapsed ? 0 : 8).gap(7).items_center().rounded(7)
        .text_size(12).text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
        .on_click(() => run("space.new", { machine: m ?? "" }))
        .when(collapsed, el => el.w(RAIL_CELL).rounded(6).justify_center().tooltip(`New space on ${m ?? "this computer"}`)
          .child(h_flex().size(18).rounded(5).border_1().border_color(t.dim).items_center().justify_center()
            .child(svg("mods/workspace-chrome/plus.svg").size(10))))
        .when(!collapsed, el => el.child(svg("mods/workspace-chrome/plus.svg").size(12)).child("New space there"));
      if (!collapsed && rebuilt) { before += 1; return [head]; }
      const cell = collapsed ? railCell : (el) => el;
      const guidance = !collapsed && login ? [v_flex().px(8).pb(6).gap(3).flex_none()
        .child(div().text_size(11).text_color(t.blocked).child("needs a login: run"))
        .child(h_flex().gap(5).items_center()
          .child(div().flex_1().min_w(0).truncate().tooltip(login).text_size(11).text_color(t.muted).child(login))
          .child(div().id(`machine-login-copy-${m}`).flex_none().px(5).py(2).rounded(4)
            .text_size(11).text_color(t.foreground).bg(t.raised).cursor_pointer().hover(s => s.bg(t.hover))
            .on_click((_e, cx) => { cx.stop_propagation(); cx.write_to_clipboard(login); this.copiedLogin = login; cx.notify(); })
            .child(this.copiedLogin === login ? "Copied" : "Copy")))] : [];
      const local = !m && !folded && mine.length ? this.foldered(mine, t, collapsed) : null;
      const items = [cell(head), ...guidance, ...(folded ? [] : local ? local.items : mine.length ? mine.map(draw) : [loading(m) ? loadingRow(m) : cell(empty)])];
      const first = folded ? -1 : local ? local.active : mine.findIndex(r => r.w.active);
      if (first >= 0) this.activeAt = before + 1 + guidance.length + first;
      before += items.length;
      return items;
    });
  }

  // This computer's rows as a file tree: loose spaces first, then the folders,
  // each a header that folds on a click with its spaces and then its subfolders
  // under it on guide lines.
  // A dragged space lands in the folder of the header or row it is dropped on,
  // and out of every folder when dropped on a loose row or below the list.
  // A dragged header goes before or after the header whose top or bottom edge
  // it is dropped on, and into the one whose middle it is dropped on.
  // The folders around the space being looked at unfold when that changes.
  // `active`: where the active space's row lands among `items`, -1 when not drawn.
  foldered(rows, t, collapsed) {
    const items = [];
    let active = -1;
    const add = (r, nest) => {
      if (r.w.active) active = items.length;
      items.push(this.row({ ...r, nest }, t));
    };
    const dragging = this.pressed !== null;
    const moving = this.pressedFolder ?? null;
    const hover = (key) => (_e, cx) => {
      if (dragging && this.over !== key) { this.over = key; cx.notify(); }
    };
    const drop = (folder) => (_e, cx) => {
      if (!dragging) return;
      assign(this.pressed, folder);
      this.pressed = null;
      this.over = null;
      cx.notify();
    };
    const st = state();
    const shown = rows.find((r) => r.w.active);
    if (shown && shown.w.id !== this.looking) {
      this.looking = shown.w.id;
      this.peeked = new Set();
      for (let id = shown.folder; id; id = parentOf(st, id)) if (this.foldersFolded.has(id)) this.peeked.add(id);
    }
    this.pullable = {};
    for (const f of st.folders) {
      const under = new Set(subtree(st, f.id));
      const seen = new Set();
      this.pullable[f.id] = rows.filter((r) => under.has(r.folder) && r.g?.upstream === "ok" && r.g.behind && !r.g.ahead && !seen.has(r.key) && seen.add(r.key))
        .map((r) => ({ key: r.key, name: r.w.name }));
    }
    const counts = Object.fromEntries(Object.entries(this.pullable).filter(([, list]) => list.length).map(([id, list]) => [id, list.length]));
    if (JSON.stringify(counts) !== JSON.stringify(shared(PULLABLE) ?? {})) setShared(PULLABLE, counts);
    if (collapsed) return this.rail(rows, st, t);
    for (const r of rows) if (!r.folder) add(r, null);
    // `trail`: for the folder and each folder around it, outermost first, whether it is the last one at its level.
    const draw = (f, trail) => {
      const under = new Set(subtree(st, f.id));
      const within = rows.filter((r) => under.has(r.folder));
      const mine = rows.filter((r) => r.folder === f.id);
      const subs = childrenOf(st, f.id);
      const siblings = childrenOf(st, f.parent).map((k) => k.id);
      const folded = this.foldersFolded.has(f.id) && !this.peeked?.has(f.id);
      const asks = within.find((r) => r.w.status === "blocked") ?? within.find((r) => r.w.status === "done");
      const key = `folder:${f.id}`;
      const spot = (name) => {
        const parent = name === "in" ? f.id : f.parent;
        const zone = `${key}:${name}`;
        return div().id(`${zone}-zone`).absolute().left(0).right(0)
          .on_mouse_move((_e, cx) => {
            const over = fits(st, moving, parent) ? zone : null;
            if (this.over !== over) { this.over = over; cx.notify(); }
          })
          .on_mouse_up("left", (_e, cx) => {
            const before = name === "in" ? null : name === "before" ? f.id : siblings.filter((id) => id !== moving)[siblings.filter((id) => id !== moving).indexOf(f.id) + 1] ?? null;
            placeFolder(moving, parent, before);
            this.pressedFolder = null;
            this.over = null;
            cx.notify();
          });
      };
      items.push(h_flex().id(`folder-${f.id}`).relative().h(FOLDER_HIGH).flex_none().pl(8 + inset(trail.length)).pr(8).gap(7).items_center().rounded(7)
        .text_size(12).text_color(t.muted).cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
        .when((dragging && this.over === key) || this.over === `${key}:in`, (el) => el.bg(t.selected).text_color(t.foreground))
        .when(moving === f.id, (el) => el.opacity(0.5))
        .children(this.guides({ trail }, FOLDER_HIGH, t))
        .when(this.over === `${key}:before`, (el) => el.child(div().absolute().left(0).right(0).top(0).h(2).bg(t.accent)))
        .when(this.over === `${key}:after`, (el) => el.child(div().absolute().left(0).right(0).bottom(0).h(2).bg(t.accent)))
        .on_mouse_down("right", () => openOverlay({ mod: "space-folders", kind: "popup", width: 210, height: 290, props: { mode: "menu", folder: f.id } }))
        .on_mouse_down("left", (_e, cx) => { this.pressedFolder = f.id; cx.notify(); })
        .on_mouse_move(hover(key))
        .on_mouse_up("left", (e, cx) => {
          if (dragging) return drop(f.id)(e, cx);
          const pressed = this.pressedFolder;
          this.pressedFolder = null;
          this.over = null;
          if (pressed === f.id) this.foldFolder(f.id, folded);
          cx.notify();
        })
        .child(svg(`mods/workspace-chrome/chevron-${folded ? "right" : "down"}.svg`).size(11).flex_none())
        .child(svg("mods/workspace-chrome/folder.svg").size(13).flex_none())
        .child(div().flex_1().min_w(0).truncate().font_semibold().child(f.name))
        .when(folded && Boolean(asks), (el) => el.child(div().flex_none().text_color(tone(t, asks?.status)).child("●")))
        .when(Boolean(this.pullable[f.id]?.length), (el) => el.child(this.pullFolder(f, t)))
        .child(div().flex_none().text_size(11).text_color(t.dim).child(String(within.length)))
        .when(Boolean(moving) && moving !== f.id, (el) => el
          .child(spot("before").top(0).h(8))
          .child(spot("in").top(8).h(FOLDER_HIGH - 16))
          .child(spot("after").bottom(0).h(8))));
      if (folded) return;
      const total = mine.filter((r) => !r.tree).length + subs.length;
      let seen = 0;
      let last = false;
      for (const r of mine) {
        if (!r.tree) last = ++seen === total;
        add(r, { trail: [...trail, last], kid: Boolean(r.tree) });
      }
      for (const sub of subs) draw(sub, [...trail, ++seen === total]);
    };
    for (const f of childrenOf(st, null)) draw(f, []);
    const filed = dragging && Boolean(st.of[this.pressed]);
    items.push(v_flex().id("spaces-loose").flex_1().min_h(filed ? 40 : 0).px(8).pt(filed ? 4 : 0)
      .on_mouse_move(hover("loose"))
      .on_mouse_up("left", drop(null))
      .when(filed && this.over === "loose", (el) => el
        .child(div().h(2).flex_none().rounded(1).bg(t.accent))
        .child(div().pt(5).text_size(11).text_color(t.dim).child("Out of its folder"))));
    return { items, active };
  }

  foldFolder(id, folded) {
    if (this.peeked?.delete(id)) return;
    folded ? this.foldersFolded.delete(id) : this.foldersFolded.add(id);
    localStorage.setItem(FOLDED_KEY, JSON.stringify([...this.foldersFolded]));
  }

  // The same tree on the rail: a folder is its icon, which folds on a click and
  // counts its spaces while folded.
  rail(rows, st, t) {
    const items = [];
    let active = -1;
    const levels = Math.max(1, ...st.folders.map((f) => { let n = 0; for (let id = f.id; id; id = parentOf(st, id)) n++; return n; }));
    const indent = Math.min(10, Math.floor(RAIL_INDENT / levels));
    const add = (r, deep) => {
      if (r.w.active) active = items.length;
      items.push(this.compact(r, t, deep, indent));
    };
    for (const r of rows) if (!r.folder) add(r, 0);
    const draw = (f, deep) => {
      const under = new Set(subtree(st, f.id));
      const within = rows.filter((r) => under.has(r.folder));
      const folded = this.foldersFolded.has(f.id) && !this.peeked?.has(f.id);
      const asks = within.find((r) => r.w.status === "blocked") ?? within.find((r) => r.w.status === "done");
      items.push(this.railRow(h_flex().id(`folder-${f.id}`).h(24).gap(2)
        .text_color(folded ? t.dim : t.muted).cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
        .tooltip(`${f.name} \u00b7 ${within.length}`)
        .on_mouse_down("right", () => openOverlay({ mod: "space-folders", kind: "popup", width: 210, height: 290, props: { mode: "menu", folder: f.id } }))
        .on_click((_e, cx) => { this.foldFolder(f.id, folded); cx.notify(); })
        .child(div().relative().flex_none().child(svg("mods/workspace-chrome/folder.svg").size(folded ? 12 : 14))
          .when(folded && Boolean(asks), (el) => el.child(this.asking(t, asks?.status))))
        .when(folded, (el) => el.child(div().flex_none().text_size(9.5).child(String(within.length)))), deep, indent, t));
      if (folded) return;
      for (const r of rows) if (r.folder === f.id) add(r, deep + 1);
      for (const sub of childrenOf(st, f.id)) draw(sub, deep + 1);
    };
    for (const f of childrenOf(st, null)) draw(f, 0);
    return { items, active };
  }

  // A rail cell, left-aligned and moved right per folder around it. Where the
  // indent leaves room, a guide line runs down from each of those folders' icons.
  railRow(el, deep, indent, t) {
    return h_flex().flex_none().pl(2).child(el.relative().w(RAIL_CELL).pl(2 + deep * indent).rounded(6).items_center()
      .children(indent < 7 ? [] : Array.from({ length: deep }, (_, level) => div().absolute().left(5 + level * indent).top(0).w(1).h_full().bg(t.dim).opacity(0.55))));
  }

  asking(t, status) {
    return div().absolute().top(-3).right(-3).size(8).rounded(4).border(1.5).border_color(t.chrome).bg(tone(t, status));
  }

  mark(w, t) {
    const color = (shared("space.colors") ?? {})[w.id] ?? "ansi6";
    const fill = color.startsWith("#") ? color : (MARK[color] ?? t[color]);
    return h_flex().size(18).flex_none().rounded(5).bg(fill).items_center().justify_center().text_size(10.5).font_bold().text_color("#ffffff").child(spaceAvatar(w.name));
  }

  // The guide lines of a row `nest.trail.length` folders deep: a line passing
  // through for each folder around it that has more below, and the row's own
  // branch. A worktree row (`nest.kid`) has its checkout's lines pass through.
  guides(nest, high, t) {
    const line = (level) => div().absolute().left(GUIDE_X + level * INDENT).bg(t.dim).opacity(0.55);
    const out = [];
    nest.trail.forEach((last, level) => {
      if (level < nest.trail.length - 1 || nest.kid) {
        if (!last) out.push(line(level).top(0).w(1).h(high));
        return;
      }
      out.push(line(level).top(0).w(1).h(last ? high / 2 : high));
      out.push(line(level).top(high / 2).w(9).h(1));
    });
    return out;
  }

  // Only what's unusual, after the name: "herdr \u00b7 spike \u21912 \u21931". The repo or
  // branch goes when the name already says it (a worktree is named after its branch),
  // and master/main go: nearly every space is on one. When the row is full, it
  // and the name both start from their text's width and give way in proportion.
  gitTail(g, tree, w, key, t) {
    const name = w.name;
    const raw = g.branch ?? "detached";
    const fullName = name.toLowerCase();
    const emoji = EMOJI.exec(name)?.[0];
    const label = emoji ? name.slice(emoji.length).trim().toLowerCase() : fullName;
    const same = (a) => {
      const text = a.toLowerCase();
      return text === fullName || text === label;
    };
    const branch = same(raw) || raw === "master" || raw === "main" ? "" : raw;
    const repo = tree || same(g.name) ? "" : g.name;
    const where = [repo, branch].filter(Boolean).join(" \u00b7 ");
    return h_flex()
      .flex_auto()
      .min_w(where ? SIDE_MIN : 0)
      .gap(5)
      .justify_end()
      .items_center()
      .text_size(11.5)
      .text_color(t.dim)
      .when(Boolean(where), (el) => el.child(div().min_w(0).truncate().child(where)))
      .children(this.syncMarks(g, w, key, t));
  }

  syncMarks(g, w, key, t) {
    const mark = (id, text, color, tip, act) => div().id(`${id}-${w.id}`).flex_none().text_color(color).tooltip(tip)
      .when(Boolean(act), (el) => el.cursor_pointer().hover((s) => s.text_color(t.foreground))
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_mouse_up("left", (_e, cx) => { cx.stop_propagation(); act(cx); }))
      .child(text);
    const busy = (id, arrow, color, tip) => h_flex().id(`${id}-${w.id}`).flex_none().gap(2).items_center().text_color(color).tooltip(tip)
      .child(arrow).child(svg("mods/workspace-chrome/spinner.svg").size(10).flex_none().spin(900));
    if (this.pushing.has(key)) return [busy("sync-push", "\u2191", t.ansi2, "Pushing\u2026")];
    const push = (cx) => this.askPush(w, key, g, cx);
    if (g.upstream === "none") return [mark("sync-new", "\u2191new", t.dim, "Not on the remote yet: the branch has no upstream.\nClick to publish it.", push)];
    if (g.upstream === "gone") return [mark("sync-gone", "gone", t.ansi3, "Its upstream branch was deleted, likely merged.\nClick to have an agent clean it up.",
      (cx) => this.handOff(w, key, TASKS.gone(g), cx))];
    if (this.pulling.has(key)) return [busy("sync-pull", "\u2193", t.ansi1, "Pulling\u2026")];
    const out = g.ahead ? `${g.ahead} to push:\n${commits(g.ahead, g.out ?? [])}` : "";
    const incoming = g.behind ? `${g.behind} to pull:\n${commits(g.behind, g.incoming ?? [])}` : "";
    const diverged = g.ahead && g.behind;
    const tip = diverged ? `Diverged.\n${out}\n${incoming}\nClick to have an agent rebase it.` : null;
    const rebase = (cx) => this.handOff(w, key, TASKS.rebase(g), cx);
    return [
      ...(g.ahead ? [mark("sync-ahead", `\u2191${g.ahead}`, t.ansi2, tip ?? `${out}\nClick to push.`, diverged ? rebase : push)] : []),
      ...(g.behind ? [mark("sync-behind", `\u2193${g.behind}`, t.ansi1, tip ?? `${incoming}\nClick to fast-forward.`,
        diverged ? rebase : (cx) => this.pull([{ key, name: w.name }], cx))] : []),
    ];
  }

  pullFolder(f, t) {
    const list = this.pullable[f.id];
    const pulling = list.some((p) => this.pulling.has(p.key));
    return h_flex().id(`folder-pull-${f.id}`).flex_none().gap(2).items_center().text_size(11).text_color(t.ansi1).cursor_pointer()
      .hover((s) => s.text_color(t.foreground))
      .tooltip(pulling ? "Pulling\u2026" : `Behind and can fast-forward: ${list.map((p) => p.name).join(", ")}.\nClick to pull them all.`)
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_mouse_up("left", (_e, cx) => { cx.stop_propagation(); this.pull(list, cx); })
      .child(`\u2193${list.length}`)
      .when(pulling, (el) => el.child(svg("mods/workspace-chrome/spinner.svg").size(10).flex_none().spin(900)));
  }

  row({ w, i, key, g, tree, nest, folder }, t) {
    const on = w.active;
    const high = rowHeight({ tree });
    const deep = nest?.trail.length ?? 0;
    const fromIndex = this.pressed === null ? -1 : spaces().findIndex(s => s.id === this.pressed);
    return v_flex()
      .relative()
      .id(`space-${w.id}`)
      .px(8)
      .h(rowHeight({ tree }))
      .flex_none()
      .justify_center()
      .rounded(8)
      .when(on, (el) => el.bg(t.selected))
      .when(!on, (el) => el.hover((s) => s.bg(t.hover)))
      .when(this.pressed === w.id && this.over !== w.id, (el) => el.opacity(0.5))
      .when(this.pressed !== null && this.over === w.id && this.pressed !== w.id, (el) => el.child(
        div().absolute().left(0).right(0).h(2).bg(t.accent)
          .when(fromIndex < i, line => line.bottom(0))
          .when(fromIndex > i, line => line.top(0)),
      ))
      .when(Boolean(nest), (el) => el.children(this.guides(nest, high, t)))
      .on_mouse_down("left", () => {
        this.pressed = w.id;
        this.over = w.id;
      })
      .on_mouse_move((_e, cx) => {
        const source = spaces().find(s => s.id === this.pressed);
        const over = source && (source.machine ?? null) === (w.machine ?? null) ? w.id : null;
        if (this.pressed !== null && this.over !== over) {
          this.over = over;
          cx.notify();
        }
      })
      .on_mouse_up("left", (_e, cx) => {
        const from = this.pressed;
        const over = this.over;
        this.pressed = null;
        this.over = null;
        if (from !== null && over === w.id && from !== w.id) {
          if (!w.machine) assign(from, folder ?? null);
          const index = spaces().findIndex(s => s.id === w.id);
          if (index !== -1) run("space.move", { id: from, index: index + 1 });
        } else if (from === w.id) run("space.select", { id: w.id });
        cx.notify();
      })
      .on_mouse_down("right", () => this.menu(w))
      .child(
        h_flex()
          .gap(9)
          .items_center()
          .when(Boolean(nest) && !tree, el => el.pl(inset(deep)))
          .when(Boolean(tree), el => el.pl(22 + inset(deep)).child(svg("mods/workspace-chrome/branch.svg").size(13).flex_none().text_color(t.dim)))
          .when(!tree, el => el.child(this.mark(w, t)))
          .child(div().flex_initial().min_w(SIDE_MIN).truncate().text_color(t.foreground).child(w.name))
          .child(g ? this.gitTail(g, tree, w, key, t) : div().flex_1())
          .when(Boolean(g?.web), el => el.child(div().id(`space-web-${w.id}`).flex_none().text_color(t.dim).cursor_pointer()
            .hover(s => s.text_color(t.foreground)).tooltip(g?.web ?? "")
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
            .on_mouse_up("left", (_e, cx) => { cx.stop_propagation(); cx.open_url(g.web); })
            .child(svg("icons/gh.svg").size(12)))),
      );
  }

  compact({ w, i, tree }, t, deep = 0, indent = 0) {
    return this.railRow(h_flex()
      .id(`space-${w.id}`)
      .h(26)
      .when(w.active, (el) => el.bg(t.selected))
      .when(!w.active, (el) => el.hover((s) => s.bg(t.hover)))
      .tooltip(`${i + 1} \u00b7 ${w.name}`)
      .on_click(() => run("space.select", { id: w.id }))
      .on_mouse_down("right", () => this.menu(w))
      .child(div().relative().flex_none()
        .child(tree ? svg("mods/workspace-chrome/branch.svg").size(13).mx(2.5).text_color(w.active ? t.foreground : t.dim) : this.mark(w, t))
        .when(w.status === "blocked" || w.status === "done", (el) => el.child(this.asking(t, w.status)))), deep, indent, t);
  }

  shut() {
    return (find(layout(), "spaces")?.size?.px ?? Infinity) <= FOLD_BAR;
  }

  fold() {
    const px = find(layout(), "spaces")?.size?.px;
    if (!this.shut()) {
      if (px) localStorage.setItem("height", String(px));
      run("layout.resize", { id: "spaces", px: FOLD_BAR });
      return;
    }
    run("layout.resize", { id: "spaces", px: Number(localStorage.getItem("height")) || 280 });
  }

  render() {
    if (this.edit) return this.edit.render();
    const t = theme();
    const collapsed = narrow();
    const palette = ["ansi6", "ansi3", "ansi4", "ansi5", "ansi2", "ansi1"];
    const sp = spaces();
    const ids = new Set(sp.map(p => p.id));
    const kept = Object.fromEntries(Object.entries(shared("space.colors") ?? {}).filter(([id]) => ids.has(id)));
    let changed = Object.keys(kept).length !== Object.keys(shared("space.colors") ?? {}).length;
    for (const p of sp) {
      if (kept[p.id] || p.name === "~") continue;
      const uses = c => Object.values(kept).filter(v => v === c).length;
      kept[p.id] = palette.reduce((best, c) => uses(c) < uses(best) ? c : best);
      changed = true;
    }
    if (changed) setShared("space.colors", kept);
    const marks = Object.fromEntries(sp.map((p) => [p.id, spaceAvatar(p.name)]));
    if (JSON.stringify(marks) !== JSON.stringify(shared("space.marks") ?? {})) setShared("space.marks", marks);
    const list = this.grouped(t, collapsed);
    // Bring the active space into view when it, or its place in the list, changes; a row already in view stays put.
    const active = sp.find(p => p.active)?.id;
    if (active !== this.revealed || this.activeAt !== this.revealedAt) {
      this.revealed = active;
      this.revealedAt = this.activeAt;
      if (this.activeAt >= 0) this.scroll.scroll_to_item(this.activeAt);
    }
    const foldable = Boolean(props()?.fold);
    const shut = foldable && this.shut();
    if (shut) {
      return v_flex().size_full().min_h(0).bg(t.chrome).border_t(1).border_color(t.border).text_size(13)
        .child(h_flex().id("spaces-unfold").h(30).flex_none().pl(16).pr(10).gap(6).items_center().text_size(11.5).text_color(t.dim)
          .cursor_pointer().hover(s => s.text_color(t.foreground))
          .when(collapsed, el => el.pl(0).pr(RAIL_BAR).justify_center())
          .tooltip(`Spaces · ${sp.length}`)
          .on_click(() => this.fold())
          .when(!collapsed, el => el.child("Spaces").child(div().child(String(sp.length))).child(div().flex_1()))
          .child(svg("mods/workspace-chrome/chevron-right.svg").size(11).flex_none()));
    }
    return v_flex().size_full().min_h(0).bg(t.chrome).text_size(13)
      .when(foldable, el => el.border_t(1).border_color(t.border))
      .child(h_flex().h(31).pl(16).pr(10).items_center().justify_between().text_size(11.5).text_color(t.dim)
        .when(collapsed, el => el.pl(0).pr(RAIL_BAR).justify_center())
        .when(!collapsed, el => el.child("Spaces"))
        .child(h_flex().flex_none()
          .when(foldable, el => el.child(div().id("spaces-fold").size(26).flex_none().flex().items_center().justify_center().rounded(6).hover(s => s.bg(t.hover).text_color(t.foreground))
            .tooltip("Fold the spaces")
            .on_click(() => this.fold())
            .child(svg("mods/workspace-chrome/chevron-down.svg").size(12))))
          .when(!collapsed, el => el.child(div().id("folder-new").size(26).flex_none().flex().items_center().justify_center().rounded(6).hover(s => s.bg(t.hover).text_color(t.foreground))
            .tooltip("New folder")
            .on_click(() => openOverlay({ mod: "space-folders", kind: "dialog", width: 420, height: 200, props: { mode: "name" } }))
            .child(svg("mods/workspace-chrome/folder-plus.svg").size(14))))
          .child(div().id("space-new").size(26).flex_none().flex().items_center().justify_center().rounded(6).hover(s => s.bg(t.hover).text_color(t.foreground))
            .tooltip("Open a folder as a space")
            .on_click(() => run("mod.open", { name: "project-picker" })).child(svg("mods/workspace-chrome/plus.svg").size(14)))))
      .child(v_flex().flex_1().min_h(0).px(collapsed ? 0 : 8).when(collapsed, el => el.pr(RAIL_BAR)).overflow_y_scrollbar().mode("always").track_scroll(this.scroll)
        // A block above (another mod's) growing, or the window resizing, shrinks this list and can push the active space out.
        .on_size_change((_size, cx) => { if (this.activeAt >= 0) { this.scroll.scroll_to_item(this.activeAt); cx.notify(); } })
        .on_mouse_up("left", (_e, cx) => { this.pressed = null; this.pressedFolder = null; cx.notify(); })
        .children(list));
  }
}
