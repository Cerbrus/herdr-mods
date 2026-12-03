// The spaces whose folder (or a folder above it) has a .run folder, each with how its run
// configurations are doing. A click shows run-configurations for that space in place of the
// terminals: the layout's "runner" block, in a stack beside the tab block. ▶ starts the config last
// picked there. Narrower than 100px it is a rail of avatars; its block's width is the folded state.
// Props: { block } (default "runs").
import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, hc, theme, spaces, run, shared, setShared, layout, checking, props } from "herdr";

const VIEW = "run-configs.view", PICKS = "run-configs.picks", START = "run-configs.start", ALIVE = "run-configs.alive";
const RUNNER = "runner", TICK_MS = 2000, FIND_MS = 30000, ROW = 28, RAIL = 40, WIDE = 176, NARROW = 100;
const MARK = { ansi6: "#22a99a", ansi3: "#e3814f", ansi4: "#5b8def", ansi5: "#8b7cf6", ansi2: "#3fae6a", ansi1: "#d9649a" };
const FIND = "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); & { $found = @{}; foreach ($p in $args) { "
  + "$d = Get-Item -LiteralPath $p -ErrorAction SilentlyContinue; "
  + "while ($d -and -not (Test-Path -LiteralPath (Join-Path $d.FullName '.run'))) { $d = $d.Parent }; "
  + "$root = $null; if ($d) { $root = $d.FullName }; $found[$p] = $root }; ConvertTo-Json -Compress -InputObject $found } ";

const quote = (value) => `'${value.replace(/['‘’‚‛]/g, "$&$&")}'`;
const find = (node, id) => !node ? null : node.id === id ? node : (node.children ?? []).map((child) => find(child, id)).find(Boolean) ?? null;

function holder(node) {
  if (node?.children?.some((child) => child.id === RUNNER)) return node;
  for (const child of node?.children ?? []) {
    const found = holder(child);
    if (found) return found;
  }
  return null;
}

export default class RunSidebar extends View {
  init(_props, cx) {
    this.roots = {};
    this.status = {};
    this.block = props()?.block ?? "runs";
    this.started = Date.now();
    if (checking()) return;
    this.tick(cx);
    cx.timer.every(TICK_MS, (cx) => this.tick(cx));
  }

  tick(cx) {
    if (this.busy) return;
    this.busy = true;
    cx.spawn(async (cx) => {
      try {
        const before = JSON.stringify([this.roots, this.status]);
        const folders = [...new Set(spaces().filter((space) => !space.machine && space.folder).map((space) => space.folder))].sort();
        const key = folders.join("\n");
        if (key !== this.folders || Date.now() - this.found > FIND_MS) {
          const result = folders.length ? await exec("powershell", ["-NoProfile", "-Command", FIND + folders.map(quote).join(" ")]) : { code: 0, stdout: "{}" };
          if (!result.code) {
            this.roots = JSON.parse(result.stdout || "{}") ?? {};
            this.folders = key;
            this.found = Date.now();
          }
        }
        const status = {};
        for (const root of new Set(Object.values(this.roots).filter(Boolean))) {
          const listed = await hc(["ls", "--all", "--json", "--label", `runcfg.dir=${root.toLowerCase()}`]);
          if (listed.code) continue;
          const terminals = JSON.parse(listed.stdout).terminals ?? [];
          status[root] = {
            live: terminals.filter((terminal) => terminal.state === "live").length,
            failed: terminals.some((terminal) => terminal.state !== "live" && terminal.exit_code && terminal.reason !== "killed"),
          };
        }
        this.status = status;
        if (JSON.stringify([this.roots, this.status]) !== before || !this.drawn) {
          this.drawn = true;
          cx.notify();
        }
      } catch (error) {
        console.error(String(error?.message ?? error));
      }
      this.busy = false;
    });
  }

  show(space, on, stack) {
    if (on) return run("layout.select", { stack: stack.id, child: stack.children.find((child) => child.id !== RUNNER).id });
    setShared(VIEW, { space: space.id, folder: space.folder });
    run("layout.select", { stack: stack.id, child: RUNNER });
  }

  play(space, stack, cx) {
    setShared(START, { space: space.id, folder: space.folder, at: Date.now() });
    if ((shared(ALIVE) ?? 0) < this.started) this.show(space, false, stack);
    cx.timer.after(1000, (cx) => this.tick(cx));
  }

  narrow() {
    return (find(layout(), this.block)?.size?.px ?? WIDE) < NARROW;
  }

  fold() {
    if (this.narrow()) return run("layout.resize", { id: this.block, px: Number(localStorage.getItem("width")) || WIDE });
    localStorage.setItem("width", String(find(layout(), this.block)?.size?.px ?? WIDE));
    run("layout.resize", { id: this.block, px: RAIL });
  }

  dot(t, status) {
    return { color: status.failed ? t.ansi1 : status.live ? t.ansi2 : t.border, glyph: status.failed || status.live ? "●" : "○" };
  }

  cell(t, space, on, stack) {
    const status = this.status[this.roots[space.folder]] ?? {}, dot = this.dot(t, status);
    const mark = MARK[shared("space.colors")?.[space.id]];
    return h_flex().id(`run-${space.id}`).h(ROW).w(RAIL - 8).flex_none().justify_center().items_center().rounded(6).cursor_pointer()
      .bg(on ? t.selected : t.chrome).hover((s) => s.bg(on ? t.selected : t.hover))
      .tooltip(status.live ? `${space.name} · ${status.live} running` : space.name)
      .on_click(() => this.show(space, on, stack))
      .child(div().relative().size(20).flex().items_center().justify_center().rounded(5).text_size(11).font_semibold()
        .bg(mark ?? t.raised).text_color(mark ? "#ffffff" : t.foreground)
        .child(shared("space.marks")?.[space.id] ?? [...space.name][0]?.toUpperCase() ?? "?")
        .when(Boolean(status.live || status.failed), (el) => el
          .child(div().absolute().right(-3).bottom(-3).size(8).rounded(4).border_2().border_color(t.chrome).bg(dot.color))));
  }

  row(t, space, on, stack) {
    const root = this.roots[space.folder], status = this.status[root] ?? {}, dot = this.dot(t, status);
    const picked = shared(PICKS)?.[root.toLowerCase()]?.selected;
    return h_flex().id(`run-${space.id}`).h(ROW).flex_none().px(7).gap(7).items_center().rounded(6).cursor_pointer()
      .bg(on ? t.selected : t.chrome).text_color(on || space.active ? t.foreground : t.muted)
      .hover((s) => s.bg(on ? t.selected : t.hover).text_color(t.foreground))
      .tooltip(root)
      .on_click(() => this.show(space, on, stack))
      .child(div().flex_none().w(10).text_color(dot.color).child(dot.glyph))
      .child(div().flex_1().min_w(0).truncate().child(space.name))
      .when(Boolean(status.live), (el) => el.child(div().flex_none().text_size(11).text_color(t.dim).child(String(status.live))))
      .when(Boolean(picked), (el) => el.child(div().id(`play-${space.id}`).flex_none().size(20).mr(-3).flex().items_center().justify_center()
        .rounded(4).text_size(10).text_color(t.dim).hover((s) => s.bg(t.raised).text_color(t.ansi2))
        .tooltip(`Run ${picked}`)
        .on_click((_event, cx) => { cx.stop_propagation(); this.play(space, stack, cx); })
        .child("▶")));
  }

  render() {
    const t = theme(), stack = holder(layout()), picked = shared(VIEW)?.space, narrow = this.narrow();
    const listed = stack ? spaces().filter((space) => !space.machine && this.roots[space.folder]) : [];
    const empty = !stack ? "The layout has no runner block" : this.found ? "No space has a .run folder" : "Looking for .run folders…";
    const toggle = div().id("run-fold").flex_none().size(22).flex().items_center().justify_center().rounded(5).cursor_pointer()
      .text_color(t.dim).hover((s) => s.bg(t.hover).text_color(t.foreground))
      .tooltip("Fold to a rail")
      .on_click(() => this.fold())
      .child("»");
    const current = div().id("run-current").flex_none().size(22).flex().items_center().justify_center().rounded(5).text_size(11)
      .text_color(t.ansi2)
      .when(narrow, (el) => el.cursor_pointer().hover((s) => s.bg(t.hover)).tooltip("Run configurations").on_click(() => this.fold()))
      .child("▶");
    const draw = (space) => (narrow ? this.cell(t, space, stack.active === RUNNER && picked === space.id, stack)
      : this.row(t, space, stack.active === RUNNER && picked === space.id, stack));
    return v_flex().id("run-sidebar").size_full().min_h(0).overflow_hidden().bg(t.chrome).text_color(t.foreground).text_size(12.8)
      .child(h_flex().h(34).flex_none().gap(5).items_center().text_size(11).text_color(t.dim)
        .when(narrow, (el) => el.justify_center().child(current))
        .when(!narrow, (el) => el.pl(8).pr(6).child(current).child(div().flex_1().min_w(0).truncate().child("Run configurations")).child(toggle)))
      .child(v_flex().id("run-spaces").flex_1().min_h(0).overflow_y_scrollbar().px(narrow ? 4 : 5).pb(5).gap(1)
        .children(listed.map(draw))
        .when(!listed.length && !narrow, (el) => el.child(div().px(7).py(4).text_color(t.dim).child(empty))));
  }
}
