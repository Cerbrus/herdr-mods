import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, Scrollbar, HoverCard } from "gpui-base";
import { exec, hc, theme, run, layout, props, checking, spaces, agents, panes, notify } from "herdr";
import * as config from "./config.js";

const OWNER = config.OWNER ?? "", REPOS = config.REPOS ?? null, ROOTS = config.ROOTS ?? [], ARGV = config.ARGV ?? ["claude"];
const NAMES = Object.fromEntries(Object.entries(config.NAMES ?? {}).map(([login, name]) => [login.toLowerCase(), name]));
const BAR = 28, SEAM = 1, ROW = 24, MAX_ROWS = 8, AUTHOR = 72, SPLIT = [0.2, 0.8];
const REFRESH_MS = 5 * 60 * 1000, SWEEP_MS = 30 * 60 * 1000, TICK_MS = 60 * 1000, WATCH_MS = 1000, SETTLE_MS = [30 * 1000, 90 * 1000];
const TASK_ICON = "icons/agent.svg", THREAD_ICON = "mods/pr-inbox/comment.svg", THREADS = 28, MARK = 11;
const PROMPT = "❯", RULE = /^─+$/, CLEARED = /^❯ \/clear$/;
const TASKS = { review: (number) => `Review #${number}`, mine: (number) => `Handle feedback on #${number}`, merge: (number) => `Merge #${number}`,
  conflicts: (number) => `Resolve the merge conflicts on #${number}`,
  dependabot: (number) => `Review #${number}, and fix any issues. Work towards finalizing this PR so it can be merged.` };
const URGENCY = ["red", "yellow", "green", "draft", "waiting"];
const FLAG_GLYPHS = { red: "●", yellow: "●", green: "●", draft: "✎", waiting: "○" };
const FLAG_WORDS = { red: "need your action", yellow: "need attention", green: "ready or done by you", draft: "draft", waiting: "waiting on others" };
const REVIEW_GLYPHS = { REQUESTED: "◷", APPROVED: "✓", CHANGES_REQUESTED: "✗", COMMENTED: "…" };
const REVIEW_WORDS = { REQUESTED: "Review requested from", APPROVED: "Approved by", CHANGES_REQUESTED: "Changes requested by", COMMENTED: "Commented by" };

const PERSON = "login ... on User { name }";
const FRAGMENT = `fragment pr on PullRequest {
  id url number title isDraft updatedAt mergeable reviewDecision
  repository { name }
  author { ${PERSON} }
  labels(first: 20) { nodes { name } }
  reviewRequests(first: 20) { nodes { requestedReviewer { ... on User { login name } ... on Bot { login } } } }
  latestReviews(first: 20) { nodes { state url author { ${PERSON} } } }
  reviews(first: 100) { nodes { state submittedAt author { ${PERSON} } } }
  reviewThreads(first: 50) { nodes { isResolved latest: comments(last: 1) { nodes { author { login } replyTo { author { login } } } } } }
}`;
const LISTS = ["mine", "requested", "reviewed"];
const searches = (fields) => `query($mine: String!, $requested: String!, $reviewed: String!) {
  viewer { login }
  ${LISTS.map((list) => `${list}: search(query: $${list}, type: ISSUE, first: 30) { nodes { ${fields} } }`).join("\n")}
}`;
const QUERY = `${searches("...pr")} ${FRAGMENT}`.replace(/\s+/g, " ");
const PROBE = searches("... on PullRequest { id updatedAt }").replace(/\s+/g, " ");
const details = (ids) => `query { nodes(ids: ${JSON.stringify(ids)}) { ...pr } } ${FRAGMENT}`.replace(/\s+/g, " ");

const find = (node, id) => !node ? null : node.id === id ? node : (node.children ?? []).map((child) => find(child, id)).find(Boolean) ?? null;
const human = (person) => !/copilot/i.test(person?.login ?? "copilot");
const folderName = (path) => (path ?? "").replace(/[\\/]+$/, "").split(/[\\/]/).pop().toLowerCase();
const firstName = (person) => NAMES[person.login.toLowerCase()] || person.name?.split(" ")[0] || person.login;

function age(iso, now) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(iso)) / 60000));
  if (minutes < 60) return `${minutes}m`;
  return minutes < 1440 ? `${Math.floor(minutes / 60)}h` : `${Math.floor(minutes / 1440)}d`;
}

function facts(node) {
  const requests = node.reviewRequests.nodes.map((request) => request.requestedReviewer).filter(human);
  const submitted = (review) => review.state !== "PENDING" && human(review.author);
  const latest = node.latestReviews.nodes.filter(submitted);
  const last = new Map();
  for (const review of node.reviews.nodes.filter(submitted).sort((a, b) => (a.submittedAt ?? "").localeCompare(b.submittedAt ?? ""))) {
    if (review.state !== "COMMENTED") last.set(review.author.login, review);
  }
  const standing = [...last.values()].filter((review) => review.state === "APPROVED" || review.state === "CHANGES_REQUESTED").map((review) => review.author);
  const reviewers = [
    ...requests.map((person) => ({ login: person.login, name: firstName(person), state: "REQUESTED",
      url: latest.find((review) => review.author.login === person.login)?.url })),
    ...latest.filter((review) => REVIEW_GLYPHS[review.state] && !requests.some((person) => person.login === review.author.login))
      .map((review) => ({ login: review.author.login, name: firstName(review.author), state: review.state, url: review.url })),
  ];
  return { requests, latest, standing, reviewers };
}

function authoredAction(node, { requests, latest }) {
  const has = (state) => latest.some((review) => review.state === state);
  if (node.mergeable === "CONFLICTING") return ["red", "Resolve conflicts", "conflicts"];
  if (node.reviewDecision === "CHANGES_REQUESTED" && has("CHANGES_REQUESTED")) return ["red", "Address changes", true];
  if (node.reviewDecision === "APPROVED") return ["green", "Merge it", "merge"];
  if (node.isDraft) return ["draft", "Draft, mark ready"];
  if (node.labels.nodes.some((label) => label.name === "ship")) return ["green", "Ship, merge it", "merge"];
  if (!requests.length && !latest.length) return ["yellow", "Add reviewers"];
  if (has("COMMENTED")) return ["yellow", "Address comments", true];
  return ["waiting", "Waiting on review"];
}

function reviewAction(me, { requests, latest, standing }) {
  const mine = latest.find((review) => review.author.login === me)?.state;
  const others = standing.filter((person) => person.login !== me).map(firstName);
  if (mine && !requests.some((person) => person.login === me)) return ["green", "Done, author's turn"];
  if (others.length && mine !== "CHANGES_REQUESTED") return ["yellow", `Reviewed by ${others.join(", ")}`, true];
  return ["red", "Review needed", true];
}

function threads(node, kind, me) {
  const open = (node.reviewThreads?.nodes ?? []).filter((thread) => !thread.isResolved);
  const latest = (thread) => thread.latest.nodes[0];
  const yours = (thread) => kind === "mine" || (latest(thread)?.replyTo ?? latest(thread))?.author?.login === me;
  return { open: open.length, onYou: open.filter((thread) => yours(thread) && latest(thread)?.author?.login !== me).length };
}

function entry(node, kind, me) {
  const found = facts(node);
  const [flag, action, actionable] = kind === "mine" ? authoredAction(node, found) : reviewAction(me, found);
  return { kind, id: `${kind}-${node.repository.name}-${node.number}`, url: node.url, label: `${REPOS ? node.repository.name.replace(REPOS, "") : node.repository.name}#${node.number}`,
    repo: node.repository.name, number: node.number, title: node.title, updated: node.updatedAt, flag, action, reviewers: found.reviewers, threads: threads(node, kind, me),
    author: kind === "review" && node.author ? firstName(node.author) : null,
    task: actionable ? TASKS[TASKS[actionable] ? actionable : /^dependabot/.test(node.author?.login) ? "dependabot" : kind](node.number) : null };
}

function overview(data) {
  const me = data.viewer.login, scoped = (nodes) => nodes.filter((node) => node?.repository && (!REPOS || REPOS.test(node.repository.name)));
  const order = (entries) => entries.sort((a, b) => URGENCY.indexOf(a.flag) - URGENCY.indexOf(b.flag) || b.updated.localeCompare(a.updated));
  const seen = new Set();
  const incoming = scoped([...data.requested.nodes, ...data.reviewed.nodes]).filter((node) => node.author?.login !== me && !seen.has(node.url) && seen.add(node.url));
  return { mine: order(scoped(data.mine.nodes).map((node) => entry(node, "mine", me))), review: order(incoming.map((node) => entry(node, "review", me))) };
}

async function graphql(query, variables = []) {
  const result = await exec("gh", ["api", "graphql", "-f", `query=${query}`, ...variables], { timeout: 60000 });
  if (result.code) throw new Error(result.stderr.trim().split("\n")[0] || `gh exited with ${result.code}`);
  return JSON.parse(result.stdout).data;
}

function awaitsFirstMessage(screen, turn) {
  const lines = screen.split(/\r?\n/).map((line) => line.replace(/\u00a0/g, " ").trim());
  const prompt = lines.map((line, at) => line.startsWith(PROMPT) && RULE.test(lines[at - 1] ?? "") && RULE.test(lines[at + 1] ?? "")).lastIndexOf(true);
  if (prompt < 0 || lines[prompt] !== PROMPT) return false;
  return !turn || CLEARED.test(lines.slice(0, prompt - 1).filter((line) => line).pop() ?? "");
}

export default class PullRequests extends View {
  init(_props, cx) {
    this.block = props()?.block ?? "prs";
    this.mine = [];
    this.review = [];
    this.loading = false;
    this.statuses = new Map();
    this.due = [];
    this.split = Number(localStorage.getItem("split")) || 0.5;
    if (checking()) return;
    cx.timer.every(TICK_MS, (cx) => { if (Date.now() - (this.started ?? 0) >= REFRESH_MS) this.refresh(cx); else cx.notify(); });
    cx.timer.every(WATCH_MS, (cx) => this.watch(cx));
    this.refresh(cx);
  }

  watch(cx) {
    const now = Date.now(), all = agents();
    const finished = all.filter((agent) => this.statuses.get(agent.address) === "working" && (agent.status === "done" || agent.status === "idle"));
    this.statuses = new Map(all.map((agent) => [agent.address, agent.status]));
    if (finished.length) {
      const watched = this.watchedSpaces();
      if (finished.some((agent) => watched.has(agent.space))) this.due = SETTLE_MS.map((ms) => now + ms);
    }
    if (!this.due.length) return;
    if (now >= this.due[0] && !this.loading) {
      this.due.shift();
      this.refresh(cx);
    }
    cx.notify();
  }

  watchedSpaces() {
    const repos = new Set([...this.mine, ...this.review].map((item) => item.repo));
    const ids = new Set([...repos].map((repo) => this.spaceFor(repo)?.id).filter(Boolean));
    if (REPOS) for (const space of spaces()) if (!space.machine && REPOS.test(space.name)) ids.add(space.id);
    return ids;
  }

  refresh(cx, full = false) {
    if (this.loading) return;
    this.loading = true;
    this.started = Date.now();
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const search = (filter) => `${OWNER ? `org:${OWNER} ` : ""}is:pr is:open ${filter}`;
        const filters = { mine: "author:@me", requested: "review-requested:@me", reviewed: "reviewed-by:@me" };
        const sweep = full || !this.cache || Date.now() - this.swept >= SWEEP_MS;
        const data = await graphql(sweep ? QUERY : PROBE, LISTS.flatMap((list) => ["-f", `${list}=${search(filters[list])}`]));
        const listed = LISTS.flatMap((list) => data[list].nodes).filter((node) => node?.id);
        const stale = (node) => this.cache.get(node.id)?.updatedAt !== node.updatedAt || this.cache.get(node.id).mergeable === "UNKNOWN";
        const ids = sweep ? [] : [...new Set(listed.filter(stale).map((node) => node.id))];
        const fetched = sweep ? listed : ids.length ? (await graphql(details(ids))).nodes.filter(Boolean) : [];
        const known = new Map([...(sweep ? [] : this.cache), ...fetched.map((node) => [node.id, node])]);
        this.cache = new Map(listed.filter((node) => known.has(node.id)).map((node) => [node.id, known.get(node.id)]));
        const pick = (list) => ({ nodes: data[list].nodes.map((node) => this.cache.get(node?.id)).filter(Boolean) });
        Object.assign(this, overview({ viewer: data.viewer, ...Object.fromEntries(LISTS.map((list) => [list, pick(list)])) }));
        if (sweep) this.swept = Date.now();
        this.loaded = Date.now();
        this.error = null;
      } catch (error) {
        this.error = String(error?.message ?? error);
      }
      this.loading = false;
      cx.notify();
    });
  }

  collapsed() {
    return (find(layout(), this.block)?.size?.px ?? 0) <= BAR + SEAM;
  }

  toggle() {
    const px = find(layout(), this.block)?.size?.px ?? 0;
    if (px > BAR + SEAM) {
      localStorage.setItem("height", String(px));
      run("layout.resize", { id: this.block, px: BAR + SEAM });
      return;
    }
    const rows = Math.min(MAX_ROWS, Math.max(1, this.mine.length, this.review.length));
    run("layout.resize", { id: this.block, px: Number(localStorage.getItem("height")) || SEAM + BAR + SEAM + ROW + rows * ROW + 8 });
  }

  spaceFor(repo) {
    const name = repo.toLowerCase(), local = spaces().filter((space) => !space.machine);
    const tabs = new Set(panes().filter((pane) => folderName(pane.cwd) === name).map((pane) => pane.tab));
    return local.find((space) => space.name.toLowerCase() === name) ?? local.find((space) => space.tabs.some((tab) => tabs.has(tab.id)));
  }

  async folderFor(repo) {
    for (const root of ROOTS) {
      const folder = `${root}\\${repo}`;
      const found = await exec("cmd", ["/c", "dir", "/b", "/ad", folder]).catch(() => null);
      if (found && !found.code) return folder;
    }
    return null;
  }

  async emptyAgent(space) {
    const idle = agents().filter((agent) => agent.space === space.id && agent.status === "idle");
    if (!idle.length) return null;
    const listed = await hc(["ls", "--all", "--json"]).catch(() => null);
    if (!listed || listed.code) return null;
    const turns = new Map((JSON.parse(listed.stdout).terminals ?? []).map((terminal) => [terminal.address, terminal.turn]));
    for (const agent of [...idle.filter((agent) => agent.focused), ...idle.filter((agent) => !agent.focused)]) {
      const screen = await hc(["read", agent.address]).catch(() => null);
      if (screen && !screen.code && awaitsFirstMessage(screen.stdout, turns.get(agent.address))) return agent;
    }
    return null;
  }

  async reuse(space, task) {
    const agent = await this.emptyAgent(space);
    if (!agent) return false;
    const sent = await hc(["send", "--if", "idle", agent.address, task]).catch(() => null);
    if (!sent || sent.code) return false;
    run("tab.select", { id: agent.tab });
    run("pane.focus", { terminal: agent.address });
    return true;
  }

  startTask(item, cx) {
    const task = item.task, space = this.spaceFor(item.repo);
    cx.spawn(async () => {
      if (space) {
        run("space.select", { id: space.id });
        if (!(await this.reuse(space, task))) run("tab.new", { space: space.id, argv: ARGV, task });
        return;
      }
      const folder = await this.folderFor(item.repo);
      if (folder) run("space.new", { folder, argv: ARGV, task });
      else notify({ title: `No folder for ${item.repo}`, body: ROOTS.length ? `Looked in ${ROOTS.join(" and ")}` : "List your project folders as ROOTS in mods/pr-inbox/config.js", level: "warning" });
    });
  }

  colors(t) {
    return { red: t.ansi1, yellow: t.ansi3, green: t.ansi2, draft: t.muted, waiting: t.dim };
  }

  counts(t) {
    const colors = this.colors(t), all = [...this.mine, ...this.review];
    return URGENCY.map((flag) => [flag, all.filter((item) => item.flag === flag).length]).filter(([, count]) => count)
      .map(([flag, count]) => h_flex().flex_none().gap(3).items_center()
        .child(div().text_color(colors[flag]).child(FLAG_GLYPHS[flag]))
        .child(div().text_color(t.muted).child(String(count))));
  }

  bar(t, collapsed) {
    const colors = this.colors(t), all = [...this.mine, ...this.review];
    const top = ["red", "yellow", "green"].map((flag) => all.find((item) => item.flag === flag)).find(Boolean);
    const status = this.error ? "failed" : this.loaded ? age(new Date(this.loaded).toISOString(), Date.now()) : "";
    return h_flex().id("prs-bar").h(BAR).flex_none().px(12).gap(10).items_center().cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click(() => this.toggle())
      .child(div().flex_none().w(10).text_color(t.dim).child(collapsed ? "▸" : "▾"))
      .child(div().flex_none().font_semibold().child("PRs"))
      .when(Boolean(all.length), (el) => el.child(h_flex().id("prs-counts").flex_none().gap(8).items_center()
        .tooltip(URGENCY.map((flag) => [flag, all.filter((item) => item.flag === flag).length]).filter(([, count]) => count)
          .map(([flag, count]) => `${FLAG_GLYPHS[flag]} ${count} ${FLAG_WORDS[flag]}`).join("\n"))
        .children(this.counts(t))))
      .when(!this.loaded && !this.error, (el) => el.child(div().text_color(t.dim).child("Loading")))
      .when(Boolean(this.loaded) && !all.length, (el) => el.child(div().text_color(t.dim).child("No open pull requests")))
      .when(Boolean(this.error), (el) => el.child(div().flex_1().min_w(0).truncate().text_color(t.ansi1).child(this.error)))
      .when(collapsed && !this.error && Boolean(top), (el) => el
        .child(div().flex_none().text_color(t.dim).child("·"))
        .child(h_flex().id("prs-top").flex_1().min_w(0).gap(6).items_center()
          .on_click((_e, cx) => { cx.stop_propagation(); cx.open_url(top.url); })
          .child(div().flex_none().text_color(colors[top.flag]).child(top.label))
          .child(div().min_w(0).truncate().text_color(t.muted).child(top.action))))
      .child(div().flex_1())
      .when(this.due[0] > Date.now() && !this.loading, (el) => el
        .child(div().flex_none().text_color(t.dim).child(`Refreshing in ${Math.ceil((this.due[0] - Date.now()) / 1000)}s`)))
      .child(h_flex().id("prs-refresh").flex_none().h(20).px(6).gap(5).items_center().rounded(4).text_color(t.dim)
        .hover((s) => s.bg(t.raised).text_color(t.foreground))
        .tooltip(this.error ?? "Refresh now")
        .on_click((_e, cx) => { cx.stop_propagation(); this.refresh(cx, true); })
        .child(this.loading ? div().w(10).frames(["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"], 90) : div().w(10).child("⟳"))
        .child(div().child(status)));
  }

  row(item, t, now, marks) {
    const colors = this.colors(t);
    const reviewColors = this.reviewColors(t);
    const { open, onYou } = item.threads;
    const row = h_flex().id(`pr-${item.id}`).h(ROW).flex_none().px(10).gap(8).items_center().cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => cx.open_url(item.url))
      .child(div().id(`task-${item.id}`).flex_none().size(20).flex().items_center().justify_center().rounded(4)
        .text_color(item.task ? t.muted : t.border)
        .when(Boolean(item.task), (el) => el.hover((s) => s.bg(t.raised).text_color(t.accent)).tooltip(`New agent tab: ${item.task}`))
        .on_click((_e, cx) => { cx.stop_propagation(); if (item.task) this.startTask(item, cx); })
        .child(svg(TASK_ICON).size(13)))
      .child(div().flex_none().w(12).text_color(colors[item.flag]).child(FLAG_GLYPHS[item.flag]))
      .child(div().flex_none().w(138).truncate().text_color(t.foreground).child(item.label))
      .when(item.kind === "review", (el) => el.child(div().flex_none().w(AUTHOR).truncate().text_color(t.dim).child(item.author ?? "")))
      .child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(item.title))
      .when(marks > 0, (el) => el.child(h_flex().flex_none().w(marks * MARK).justify_end()
        .children(item.reviewers.map((person) => div().flex_none().w(MARK).flex().justify_center().text_color(reviewColors[person.state]).child(REVIEW_GLYPHS[person.state])))))
      .child(h_flex().flex_none().w(THREADS).gap(2).items_center().justify_end().text_color(onYou ? t.ansi3 : t.dim)
        .when(Boolean(open), (el) => el.child(div().child(String(open))).child(svg(THREAD_ICON).size(11).flex_none())))
      .child(div().flex_none().w(28).flex().justify_end().text_color(t.dim).child(age(item.updated, now)));
    return HoverCard.new(`card-${item.id}`).open_delay(500).trigger(row).content(this.card(item, t));
  }

  reviewColors(t) {
    return { REQUESTED: t.dim, APPROVED: t.ansi2, CHANGES_REQUESTED: t.ansi1, COMMENTED: t.ansi3 };
  }

  card(item, t) {
    const colors = this.colors(t), reviewColors = this.reviewColors(t);
    const { open, onYou } = item.threads;
    return v_flex().max_w(420).p(10).gap(6).bg(t.popover).border_1().border_color(t.border).rounded(6).shadow_md().text_size(12.5)
      .child(div().font_weight(600).text_color(t.foreground).child(item.title))
      .child(h_flex().gap(6).items_center().text_color(t.dim)
        .child(this.link(`card-pr-${item.id}`, `${item.repo}#${item.number}`, item.url, t))
        .when(Boolean(item.author), (el) => el.child(div().child(`by ${item.author}`))))
      .child(h_flex().gap(6).items_center()
        .child(div().flex_none().text_color(colors[item.flag]).child(FLAG_GLYPHS[item.flag]))
        .child(div().text_color(t.foreground).child(item.action)))
      .when(Boolean(open), (el) => el.child(h_flex().gap(6).items_center().text_color(onYou ? t.ansi3 : t.muted)
        .child(svg(THREAD_ICON).size(11).flex_none())
        .child(div().child(`${open} open thread${open === 1 ? "" : "s"}${onYou ? `, ${onYou} waiting on you` : ""}`))))
      .when(item.reviewers.length > 0, (el) => el.child(v_flex().gap(2).pt(4).border_t_1().border_color(t.border)
        .children(item.reviewers.map((person) => h_flex().gap(6).items_center()
          .child(div().flex_none().w(12).text_color(reviewColors[person.state]).child(REVIEW_GLYPHS[person.state]))
          .child(person.url ? this.link(`card-review-${item.id}-${person.login}`, `${REVIEW_WORDS[person.state]} ${person.name}`, person.url, t)
            : div().text_color(t.muted).child(`${REVIEW_WORDS[person.state]} ${person.name}`))))));
  }

  link(id, text, url, t) {
    return div().id(id).cursor_pointer().text_color(t.accent).hover((s) => s.underline())
      .on_click((_e, cx) => { cx.stop_propagation(); cx.open_url(url); })
      .child(text);
  }

  resize(e, cx) {
    if (!this.dragging || !e.bounds?.width) return;
    const split = Math.min(SPLIT[1], Math.max(SPLIT[0], e.local_position.x / e.bounds.width));
    if (split === this.split) return;
    this.split = split;
    cx.notify();
  }

  endResize(cx) {
    if (!this.dragging) return;
    this.dragging = false;
    localStorage.setItem("split", String(this.split));
    cx.notify();
  }

  divider(t) {
    return div().id("prs-split").w(7).h_full().flex_none().flex().justify_center().cursor_col_resize()
      .on_mouse_down("left", (e, cx) => {
        cx.stop_propagation();
        if (e.click_count > 1) { this.split = 0.5; localStorage.removeItem("split"); } else this.dragging = true;
        cx.notify();
      })
      .child(div().w(1).h_full().bg(this.dragging ? t.accent : t.border))
      .hover((s) => s.bg(t.hover));
  }

  column(key, title, items, t, now, width) {
    const empty = this.loaded ? "Nothing here" : "", marks = Math.max(0, ...items.map((item) => item.reviewers.length));
    return v_flex().when(Boolean(width), (el) => el.w(width).flex_none()).when(!width, (el) => el.flex_1()).h_full().min_w(0).min_h(0)
      .child(h_flex().h(ROW).flex_none().px(10).gap(6).items_center().text_size(11)
        .child(div().font_semibold().text_color(t.dim).child(title))
        .child(div().text_color(t.dim).child(`(${items.length})`)))
      .child(div().flex_1().min_h(0).relative()
        .child(v_flex().id(`prs-${key}`).absolute().inset_0().overflow_y_scroll().children(items.map((item) => this.row(item, t, now, marks)))
          .when(!items.length, (el) => el.child(div().px(10).h(ROW).flex().items_center().text_color(t.dim).child(empty))))
        .child(Scrollbar.vertical(`prs-${key}`).absolute().inset_0()));
  }

  render() {
    const t = theme();
    const collapsed = this.collapsed(), now = Date.now();
    return v_flex().id("prs").size_full().min_h(0).overflow_hidden().bg(t.background).text_color(t.foreground).text_size(12)
      .child(div().h(SEAM).flex_none().bg(t.border))
      .child(this.bar(t, collapsed))
      .when(!collapsed, (el) => el
        .child(div().h(SEAM).flex_none().bg(t.border))
        .child(div().id("prs-columns").flex().flex_1().min_h(0)
          .on_window_mouse_move((e, cx) => this.resize(e, cx))
          .on_window_mouse_up("left", (_e, cx) => this.endResize(cx))
          .child(this.column("review", "TO REVIEW", this.review, t, now, `${this.split * 100}%`))
          .child(this.divider(t))
          .child(this.column("mine", "MINE", this.mine, t, now))));
  }
}
