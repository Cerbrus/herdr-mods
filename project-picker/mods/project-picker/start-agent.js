// Starts an agent in a folder. Empty, it lists the folders Claude was used in
// most (Recent), then every folder under the roots (All). Typing narrows the
// list like the `agent` completer: names that start with it first. Tab or →
// goes into the chosen folder, ← or Shift+Tab back up, Enter starts the agent:
// as a new tab in the space open on that folder, else as a new space.

import { div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, ScrollHandle } from "gpui-base";
import { spaces, panes, agents, run, exec, theme, props, closeOverlay, checking, shared, setShared, home } from "herdr";
import * as config from "./config.js";

const ROOTS = config.ROOTS ?? [], ARGV = config.ARGV ?? ["claude"];
const ROW = 32, HEAD = 24, MAX_ROWS = 10, RECENT = 5, WEEK = 7 * 86400000;
const USAGE = "picker.usage";
const SKIP = new Set(["node_modules", ".git"]);

const same = (path) => String(path ?? "").replace(/\//g, "\\").replace(/\\+$/, "").toLowerCase();
const leaf = (path) => path.replace(/[\\/]+$/, "").split(/[\\/]/).pop();
const typedPath = (text) => /^([a-z]:[\\/]|\\\\|~[\\/])/i.test(text);
const encode = (path) => same(path).replace(/[^a-z0-9]/g, "-");
const byName = (a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" });

function ago(ms) {
  const m = Math.floor((Date.now() - ms) / 60000);
  if (m < 60) return `${Math.max(1, m)}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? "yesterday" : `${d}d ago`;
}

const USAGE_SCRIPT = `$r = Join-Path $env:USERPROFILE '.claude\\projects'
Get-ChildItem -LiteralPath $r -Directory -ErrorAction SilentlyContinue | ForEach-Object {
  $f = @(Get-ChildItem -LiteralPath $_.FullName -Filter *.jsonl -File)
  if ($f.Count) {
    $t = ($f | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1).LastWriteTimeUtc
    '{0}|{1}|{2}' -f $_.Name, $f.Count, ([DateTimeOffset]$t).ToUnixTimeMilliseconds()
  }
}`;

async function listFolders(path) {
  const r = await exec("cmd", ["/d", "/c", "dir", "/b", "/ad", path]).catch(() => null);
  if (!r || r.code !== 0) return [];
  return r.stdout.split(/\r?\n/).map((n) => n.trim()).filter((n) => n && !SKIP.has(n.toLowerCase()));
}

export class StartAgent {
  init(cx) {
    this.cx = cx;
    this.text = "";
    this.at = 0;
    this.top = [];
    this.subs = {};
    this.usage = shared(USAGE) ?? {};
    this.loading = true;
    this.scroll = ScrollHandle.new();
    this.handle = cx.focus_handle();
    this.input = InputState.new({ placeholder: "Folder to start an agent in…" });
    this.input.on("change", (_e, cx) => this.typed(this.input.value(), cx));
    this.input.on("submit", () => this.go(this.picks()[this.at]));
    this.input.focus();
    cx.timer.after(600, () => this.input.focus());
    if (checking()) return;
    cx.spawn(async (cx) => {
      const found = new Map();
      for (const root of ROOTS) {
        for (const name of await listFolders(root.path)) {
          const path = `${root.path}\\${name}`;
          if (!found.has(same(path))) found.set(same(path), { name, label: root.label ? `${root.label}/${name}` : name, path });
        }
      }
      for (const root of ROOTS) {
        if (!found.has(same(root.path))) found.set(same(root.path), { name: leaf(root.path), label: root.path, path: root.path });
      }
      this.top = [...found.values()].sort(byName);
      this.loading = false;
      cx.notify();
    });
    cx.spawn(async (cx) => {
      const r = await exec("powershell", ["-NoProfile", "-NonInteractive", "-Command", USAGE_SCRIPT], { timeout: 20000 }).catch(() => null);
      if (!r || r.code !== 0) return;
      const usage = {};
      for (const line of r.stdout.split(/\r?\n/)) {
        const [dir, count, last] = line.trim().split("|");
        if (dir && Number(count)) usage[dir.toLowerCase()] = { count: Number(count), last: Number(last) };
      }
      this.usage = usage;
      setShared(USAGE, usage);
      cx.notify();
    });
  }

  close() {
    closeOverlay(props().overlay);
  }

  typed(text, cx) {
    this.text = text;
    this.at = 0;
    this.scroll.scroll_to_item(0);
    const base = this.base();
    if (base && !this.subs[same(base.path)]) {
      this.subs[same(base.path)] = { loading: true, names: [] };
      cx.spawn(async (cx) => {
        this.subs[same(base.path)] = { loading: false, names: await listFolders(base.path) };
        cx.notify();
      });
    }
    cx.notify();
  }

  setText(text) {
    this.input.set_value(text);
    this.input.set_selected_range({ start: text.length, end: text.length });
    this.typed(text, this.cx);
  }

  // Sessions and the newest one per folder: the Claude project folders whose name
  // is this folder's path, or a longer one under it (worktrees), go to the folder
  // whose path matches most of the name.
  stats() {
    if (this.statsTop === this.top && this.statsUsage === this.usage) return this.statsCache;
    const codes = this.top.map((f) => [encode(f.path), f]).sort((a, b) => b[0].length - a[0].length);
    const out = new Map();
    for (const [dir, u] of Object.entries(this.usage)) {
      const hit = codes.find(([code]) => dir === code || dir.startsWith(`${code}-`));
      if (!hit) continue;
      const s = out.get(hit[1].path) ?? { count: 0, last: 0 };
      s.count += u.count;
      s.last = Math.max(s.last, u.last);
      out.set(hit[1].path, s);
    }
    this.statsTop = this.top;
    this.statsUsage = this.usage;
    this.statsCache = out;
    return out;
  }

  score(f) {
    const s = this.stats().get(f.path);
    return s ? Math.log2(1 + s.count) * Math.pow(0.5, (Date.now() - s.last) / WEEK) : 0;
  }

  // The folder being browsed, from the text up to its last slash.
  base() {
    const text = this.text.trim();
    const cut = Math.max(text.lastIndexOf("/"), text.lastIndexOf("\\"));
    if (cut < 0) return null;
    const prefix = text.slice(0, cut).replace(/\\/g, "/").replace(/\/+$/, "");
    if (!prefix) return null;
    if (typedPath(text)) return { label: prefix, path: prefix.replace(/^~(?=\/|$)/, home()).replace(/\//g, "\\") };
    const parts = prefix.split("/");
    for (let k = parts.length; k > 0; k--) {
      const head = parts.slice(0, k).join("/").toLowerCase();
      const known = this.top.find((f) => f.label.toLowerCase() === head);
      if (known) return { label: prefix, path: [known.path, ...parts.slice(k)].join("\\") };
    }
    return ROOTS[0] ? { label: prefix, path: [ROOTS[0].path, ...parts].join("\\") } : null;
  }

  // Every row in order, section headers included: { head } or a folder.
  rows() {
    const text = this.text.trim();
    const base = this.base();
    if (base) {
      const needle = text.slice(Math.max(text.lastIndexOf("/"), text.lastIndexOf("\\")) + 1).toLowerCase();
      const sub = this.subs[same(base.path)] ?? { loading: true, names: [] };
      const names = sub.names
        .filter((n) => n.toLowerCase().includes(needle))
        .sort((a, b) => Number(!a.toLowerCase().startsWith(needle)) - Number(!b.toLowerCase().startsWith(needle)) || Number(a.startsWith(".")) - Number(b.startsWith(".")) || a.localeCompare(b, undefined, { sensitivity: "base" }))
        .map((name) => ({ name, label: `${base.label}/${name}`, path: `${base.path}\\${name}` }));
      const here = needle ? [] : [{ name: leaf(base.path), label: base.label, path: base.path, here: true }];
      return [...here, ...names];
    }
    if (!text) {
      const recent = this.top.filter((f) => this.score(f) > 0).sort((a, b) => this.score(b) - this.score(a)).slice(0, RECENT);
      const shown = new Set(recent.map((f) => f.path));
      const all = this.top.filter((f) => !shown.has(f.path));
      return [...(recent.length ? [{ head: "Recent" }, ...recent, { head: "All" }] : []), ...all];
    }
    const needle = text.toLowerCase();
    const rank = (f) => (f.name.toLowerCase().startsWith(needle) ? 0 : f.name.toLowerCase().includes(needle) ? 1 : 2);
    const listed = this.top
      .filter((f) => f.label.toLowerCase().includes(needle))
      .sort((a, b) => rank(a) - rank(b) || this.score(b) - this.score(a) || byName(a, b));
    if (!typedPath(text) || listed.some((f) => same(f.path) === same(text))) return listed;
    return [{ name: leaf(text), label: text, path: text.replace(/\//g, "\\"), typed: true }, ...listed];
  }

  picks() {
    return this.rows().filter((r) => !r.head);
  }

  into(row) {
    if (!row || row.here) return;
    this.setText(`${row.label}/`);
  }

  up() {
    const base = this.base();
    if (!base) return false;
    const cut = base.label.lastIndexOf("/");
    this.setText(cut < 0 ? "" : base.label.slice(0, cut + 1));
    return true;
  }

  go(row) {
    if (!row) return;
    this.close();
    const open = spaces().find((s) => !s.machine && same(s.folder) === same(row.path));
    if (open) run("tab.new", { space: open.id, folder: row.path, argv: ARGV });
    else run("space.new", { name: row.name, folder: row.path, argv: ARGV });
  }

  render() {
    const t = theme();
    const rows = this.rows();
    const picks = rows.filter((r) => !r.head);
    if (this.at >= picks.length) this.at = Math.max(0, picks.length - 1);
    const stats = this.stats();
    const cwd = new Map(panes().map((p) => [p.pane, same(p.cwd)]));
    const running = new Map();
    for (const a of agents()) {
      const at = cwd.get(a.pane);
      if (at) running.set(at, (running.get(at) ?? 0) + 1);
    }
    const height = rows.slice(0, MAX_ROWS).reduce((h, r) => h + (r.head ? HEAD : ROW), 0);
    let n = -1;
    const caretAtEnd = () => {
      const r = this.input.selected_range(), len = this.input.value().length;
      return r.start === len && r.end === len;
    };
    return v_flex().id("start-agent").track_focus(this.handle).w_full().min_h(0).p(18).gap(10).bg(t.popover).text_size(13)
      .on_key_down((e, cx) => {
        const shift = e.modifiers?.shift;
        if (e.key === "escape") return this.close();
        if (e.key === "tab" || (e.key === "right" && caretAtEnd())) {
          if (e.key === "tab" && shift) this.up();
          else this.into(picks[this.at]);
          cx.stop_propagation();
          return;
        }
        if (e.key === "left" && caretAtEnd() && /[\\/]$/.test(this.text)) {
          if (this.up()) cx.stop_propagation();
          return;
        }
        if (!picks.length || (e.key !== "down" && e.key !== "up")) return;
        this.at = (this.at + (e.key === "down" ? 1 : picks.length - 1)) % picks.length;
        this.scroll.scroll_to_item(rows.indexOf(picks[this.at]));
        cx.stop_propagation();
        cx.notify();
      })
      .child(h_flex().items_center()
        .child(div().flex_1().text_size(15).font_semibold().text_color(t.foreground).child("Start an agent"))
        .child(div().text_size(11).text_color(t.dim).child("Esc")))
      .child(h_flex().h(36).flex_none().px(10).gap(8).items_center().rounded(9).border_1().border_color(t.accent).bg(t.background)
        .child(svg("mods/workspace-chrome/search.svg").size(15).text_color(t.dim))
        .child(Input.new(this.input).flex_1().h_full().text_size(12.8).text_color(t.foreground)))
      .child(v_flex().id("sa-list").h(Math.max(ROW, height)).min_h(0).overflow_y_scrollbar().track_scroll(this.scroll)
        .when(!picks.length, (el) => el.child(div().px(10).py(8).text_color(t.dim)
          .child(this.loading || this.base() && (this.subs[same(this.base().path)]?.loading ?? true) ? "Looking for folders…" : "No folder matches. Type a full path to start there.")))
        .children(rows.map((r, i) => {
          if (r.head) return div().id(`sa-h-${i}`).h(HEAD).flex_none().px(10).pt(6).text_size(11).font_medium().text_color(t.dim).child(r.head);
          const k = ++n;
          const s = stats.get(r.path);
          const live = running.get(same(r.path));
          const on = k === this.at;
          return h_flex().id(`sa-${i}`).h(ROW).flex_none().px(10).gap(10).rounded(7).items_center().cursor_pointer()
            .when(on, (el) => el.bg(t.selected))
            .hover((st) => st.bg(t.hover))
            .on_click(() => this.go(r))
            .child(svg(`mods/workspace-chrome/${r.typed ? "folder-plus" : "folder"}.svg`).size(14).flex_none().text_color(t.muted))
            .child(div().flex_1().min_w(0).truncate().text_color(t.foreground).child(r.here ? `${r.label} (here)` : r.label))
            .when(Boolean(live), (el) => el.child(h_flex().flex_none().gap(5).items_center().text_size(11).text_color(t.working)
              .child(div().size(6).rounded(3).bg(t.working)).child(live === 1 ? "1 agent" : `${live} agents`)))
            .when(Boolean(s), (el) => el.child(div().flex_none().text_size(11).text_color(t.dim).child(`${s.count} · ${ago(s.last)}`)))
            .when(on && !r.here && !r.typed, (el) => el.child(svg("mods/workspace-chrome/chevron-right.svg").size(11).flex_none().text_color(t.dim)));
        })))
      .child(div().text_size(11).text_color(t.dim).child("↑↓ move · Tab or → open folder · Shift+Tab or ← up · Enter start"));
  }
}
