# Agent Cards

The Agents list of the sidebar, with every agent drawn as a card: a pixel robot avatar on the left, and to its right the agent's name, the time since its status last changed, its status and a thin bar showing how full its context is. The robot bobs while the agent works, shakes when it needs you and fades when it is idle. Agents that have been idle for more than 16 hours move to a folded "Inactive" group at the bottom, where their robots lie asleep in a bed with Z's rising from their heads. A layout can ask for more (the Borderless layout does): a New agent row at the top in place of the header, and Claude Code agents closed after an hour idle, kept in an "Asleep" group from which a click restores the conversation.

![Agent Cards](preview.png)

The picture shows the list with the layout props `start` and `sleepAfter`, as the Borderless layout sets them: a New agent row in place of the header, and an Asleep group.

**Ask before you install:**

The avatars are a matter of taste, so let the person choose them. Before copying the mod:

1. Tell them the avatars come from DiceBear and show `styles.png`: the six styles the mod knows, awake and asleep. They are "Voxel Bot" (`voxel-bot`, the default), "Voxel Art" (`voxel-art`), "Personas" (`personas`), "Pixel Art" (`pixel-art`), "Toon Head" (`toon-head`) and "Avataaars" (`avataaars`).
2. Give the links: https://www.dicebear.com/styles/ for all styles and https://www.dicebear.com/playground/ to try the options of one.
3. Ask which style they want and whether they want any of its options set. Wait for the answer. "As it is" is a fine answer.

Write the answer to `config.js`: `STYLE` is the style's name, `OPTIONS` the extra query options (`"hairColor=6a4e35&glassesProbability=50"`). A style outside the six needs an entry in `avatars.js` first: see "Avatar styles" below.

**What you see:**

- A 41px header: "Agents" (11.5px, medium, `dim`) on the left and a 14px sort icon on the right. As in the shipped list. With `start` a New agent row takes its place (below).
- Group headers, 30px, 11px medium: "Pinned", then the priority sections ("Needs you", "Done", "Working", "Idle") or one per space, then "Inactive". As in the shipped list, plus the Inactive group.
- One card per agent: 52px high, 8px side padding, 8px corners, a 10px gap between avatar and text. The focused agent's card has the `selected` background, a hovered card the `hover` background.
  - Avatar: 44px square, a mirrored voxel robot on a transparent background, the same robot for the same space name and tab name. Until its picture is loaded the square is filled with `raised`.
  - Top line, 18px, 13px type: the name (`foreground`, or `muted` when idle and not focused), then where the shipped list shows it "· detail" in `muted`, a machine name (10px, `dim`) for an agent on another machine, the fold chevron when it has sub-agents, the time since its last status change (11px, `dim`, "<1m", "12m", "3h", "2d"; replaced by the pin button while hovered) and the status mark.
  - Context bar, 6px under the top line: a 4px high track in `border`, filled from the left to the context percentage, and a 28px wide right-aligned label (10.5px, `dim`) such as "37%". The fill runs from `#8ea765` at 0% through `#d9b35c` at 50% to `#c8554f` at 100%, mixed linearly. With no known percentage the track is empty and the label blank.
- Sub-agent rows under a card: 26px, indented 70px so the tree lines start under the text column.
- A sleeping avatar (Inactive group): the same robot turned a quarter turn to lie with its head on the left, on a 128-unit bed (headboard `#5f3820`, frame `#7a4a2d`, mattress `#d8c9a3`, pillow `#f5efe0`), under a sheet in the robot's own body colour darkened by 30%, with a turned-down strip that is the average of that sheet colour and the robot's eye colour. The picture is drawn at 50% opacity. Three Z's in the robot's eye colour (fallback `#69db7c`) rise over it.
- With the sidebar narrower than 160px the list is a rail of 32x40px cells, centred, with 6px kept free on the right for the scrollbar. A cell holds the avatar at 26px (same bobbing, shaking and dimming; a sleeping one lies in its bed without Z's), a 3px context bar under it when the percentage is known, and for every status but idle the compact status mark in a 15px `chrome`-coloured circle over the avatar's bottom right corner. Its tooltip is the space name and the detail. A 1px line parts the groups. Inactive is the only group that folds here: a cell reading `+14` while folded, a chevron while open. Sub-agents are not shown.

**How it behaves:**

- Working: the avatar bobs up and down 1.5px each way, 1100ms per cycle. The status mark is the shipped 12px spinner in `working`.
- Blocked: the avatar shakes sideways in bursts: an outer element swings 1.5px each way at 200ms, the picture inside swings the opposite way at 230ms, so the two cancel and reinforce in turn. The status mark is the shipped "Needs you" pill (or a "!" square under a "Needs you" header).
- Done: the avatar stands still at full opacity. Status mark: the shipped 7px dot.
- Idle: the avatar is at 50% opacity, focused or not. Status mark: the shipped 7px ring.
- Inactive: an agent that is idle, not pinned, not focused, has no sub-agent that is working or blocked, and whose status last changed more than 16 hours ago leaves its group and joins "Inactive", the last group in both sorts. That group starts folded each time the mod loads; its header shows the count. Its rows name their space, as rows do in the Priority sort.
- The Z's: every 900ms the next of the three Z's appears 10px large, 11px right and 11px down from the avatar's top left corner, then over 2600ms drifts to the corner while shrinking to nothing. Each Z restarts every 2700ms. Nothing happens while no sleeping avatar is on screen (the group folded, for instance).
- Click a card: focuses the agent's pane. Click the avatar of an agent with sub-agents: folds or unfolds them. Hover: the time gives way to the pin button.
- `agent-cards.top` (bound to `alt-a` in `keys.json`): focuses the pane of the highest agent in the list (order pinned, the rest, inactive) that waits for the person: blocked or done, itself or through a sub-agent. A pinned idle agent at the top is skipped. With none waiting it does nothing.
- The list redraws every 30 seconds so the times stay current.
- Sorting (Priority, Grouped by space), pinning, group folding, sub-agent trees, peeking at a sub-agent without a pane, the empty-list text (hidden too while there are Asleep entries) and the rail's "»" button behave as the shipped `agents` mod 0.1.18.

**With the layout props `start` and `sleepAfter`** (the Borderless layout sets both: `"props": { "sleepAfter": 60, "start": true }`):

- `start: true` drops the 41px header (and with it the sort button; the sort chosen before stays) and puts a **New agent** row across the top of the list: 42px high, 20px side padding, an 8px gap, a 1px `border` line along its bottom only, no background or corners, `hover` background under the pointer, 6px free below it. In it a 14px `plus` icon in `muted`, "New agent" in 12.5px `foreground`, and at the right the key that runs `agent-cards.start` (from `keys()`, spelled `Ctrl+N`) in a 20px cap: 6px side padding, 5px corners, a 1px `border` edge on `chrome`, 10.5px `dim`. Without a binding the cap is left out. On the rail it is a 32px `plus` cell at the top of the list instead, tooltip "New agent (Ctrl+N)". Click, or `agent-cards.start`: opens `project-picker` as a dialog, centred on the window, `{ mod: "project-picker", kind: "dialog", width: 560, props: { agent: true } }`. The row, the cell and the command only work when `mods/project-picker/start-agent.js` exists under `appHome()`, read once at start.
- `sleepAfter: <minutes>` puts Claude Code agents to sleep, and replaces the 16-hour Inactive group:
  - The clock: an agent's idle time starts when it is first seen idle (not done) while not focused and not in the focused tab (`focused().tab`). Looking at it, or its tab, stops the clock; it starts again from zero afterwards. In the first minute after the mod starts, the stored time of its last change (`changed`) counts instead, so a restart of Herdr does not reset every clock.
  - It sleeps when the clock passes `sleepAfter` minutes and it is local (its address is a local id), `app` is `claude-code`, not pinned, and no sub-agent of it is working or blocked.
  - Sleeping: read `data/claude-statusline/<address>.session.json` under `appHome()` (`{"session_id": "…", "cwd": "…"}`, written by a Claude Code `SessionStart` hook outside this repo, and removed by its `SessionEnd` hook on a normal exit). Without a valid id (letters, digits, `-`) and a `cwd`, the agent is marked and never tried again while the mod runs. Otherwise add an entry to the shared `agents.sleeping` list, then `tab.close { id, confirmed: true }` when the agent's pane is the only one in its tab (closing the space if it was the last tab) or `pane.close { pane }` otherwise. An agent is only put to sleep once per run of the mod.
  - An entry: `{ id, cwd, space, space_name, folder, tab_name, tab_named, name, pct, at }`: the session id and its folder; the space's id and name; its `space-folders` folder (`shared("spaces.folders").of[space]`) or null; the tab's name and whether someone named it; the card's name; the context percentage; when it slept. Newest first, one per session id.
  - The **Asleep** group: last in the list, open by default, header "Asleep", with the count where other group headers show theirs (Priority sort, or folded). One card per entry, the same 52px card: the avatar asleep (the robot of `space_name` and `tab_name`, in bed, Z's rising); the space name in `muted`, at most 120px wide when a name follows, else 200px; "· name" in `dim` when the name says more (not a bare tab number, not the space name), taking the rest of the line up to the time; at the right how long ago it slept (11px `dim`), and the context bar from `pct` with the fill at 50% opacity. Tooltip "Click to restore this session". On the rail each entry is a 32x40px cell with the sleeping avatar, tooltip "<space> · <name> · asleep <ago>".
  - Click a sleeping card (or Restore): the entry leaves the list, and `claude --resume <id>` starts with `cwd` as its folder: `tab.new { space, folder, argv }` in the space it slept in, or in a space open on `cwd`, else `space.new { name: space_name, folder: cwd, argv }`, after writing, when the entry has a `folder`, `spaces.folders.incoming = { folder, path, at }` (`path` is `cwd` lowercased, with backslashes and no trailing slash) so `space-folders` files it in its old folder. A named tab gets its name back (`name`, or `tab` on `space.new`).
  - Right-click a sleeping card: a 200px popup with Restore (`terminal` icon), Copy session id (`file-text`; `cmd /d /c echo|set /p=<id>|clip`) and Stop tracking (`x`; drops the entry). Right-click a running Claude Code card: a popup with Sleep now (`zzz.svg`), which puts it to sleep at once, pinned, focused or not. It asks the list through `agents.sleepNow = <address>` (popups are a copy of their own); the list clears it. A Sleep now on an agent without a session file shows a `warning` notification: "Can't put this agent to sleep", "No Claude Code session is known for it, so it couldn't be restored." The menu looks like the sort popup: `p(5)` on `popover`, 12.8px, rows 31px high with `px(8)`, `gap(9)`, 7px corners, a 14px `muted` icon and the text in `foreground`, `hover` background.
  - Entries older than 30 days are dropped.

**Built from:**

- One mod, `mods/agent-cards/` (`main.js`, `avatars.js`, `config.js`, `z.svg`, `zzz.svg`, `mod.json`), a clone of the shipped `agents` mod 0.1.18. `mod.json`: `{ "place": "none", "title": "Agents", "cloned_from": { "name": "agents", "version": "0.1.18" } }`. It goes in the layout block where `agents` was: `"content": { "mod": "agent-cards" }`. Start from the shipped `agents/main.js` and add what follows.
- `props`: `sortMenu: true` makes a copy draw the sort popup; the header opens it with `openOverlay({ mod: "agent-cards", kind: "popup", width: 200, height: 140, props: { sortMenu: true } })`. `menu: { sleeper }` or `menu: { address }` makes a copy draw the right-click popup (118px or 42px high). From the layout: `start` and `sleepAfter`, above.
- Card: the shipped row at `h(52)`, `gap(10)`, with the program icon replaced by the avatar (inside the shipped `agent-fold-<address>` element) and the rest of the row moved into a `v_flex().gap(6)` holding the 18px line and the context bar. Sub rows use `pl(70)` in place of 39.
- Avatar: the key is a 16 hex digit hash of `space_name + "\0" + tab_name`. It is fetched once with `fetch` from `https://api.dicebear.com/10.x/<style>/svg?<the style's options>[&<OPTIONS>]&seed=<key>` and written with `writeTextFile` to `data/agent-cards/avatars/<key>-<url hash>.svg` under `appHome()`, where `<url hash>` is the first 6 hex digits of the same hash over the URL without the key. **This reaches the network**: one request per new space and tab name pair, carrying only that hash. Drawn with `image(file).w(44).h(44)`.
- `config.js`: `STYLE` (default `"voxel-bot"`; an unknown name falls back to it) and `OPTIONS` (default `""`). Read as `import * as config from "./config.js"`.
- Avatar styles: `avatars.js`, which imports nothing from Herdr so that it also runs in node. `STYLES` has one entry per style:
  - `options`: the query options every avatar of the style gets. All have `backgroundColor=00000000`. `voxel-bot` adds `flip=horizontal&bodyColor=e9ecef,aeb8c2,b6a6f5,74c0fc&screenColor=07070a&glowColor=3bc9db,69db7c,ffd43b,e599f7`.
  - `body`: where the sheet colour comes from. A name such as `"clothes"` means the first `fill` that is not black or white inside the element whose `id` starts with `clothes-` (`outfit` for `voxel-art`, `clothes` for the other four people styles). A list of colours means the first of them found as a `fill` (`voxel-bot`, its four body colours). Fallback `#8a93a0`.
  - `accent`: where the colour of the turned-down strip and the Z's comes from, named the same way (`"eyes"` for `voxel-bot`). Without it: the body colour mixed 35% towards white.
  - `fit`: `{ scale, top }`, how the upright figure is placed on the 128-unit bed before it is turned. `voxel-bot` 0.92 and 5, `voxel-art` 0.78 and 16, `personas` 0.72 and 17, `pixel-art` 0.66 and 19, `toon-head` 0.72 and 16, `avataaars` 0.7 and 17.
- Sleeping avatar: `tuckIn(text, style)` builds a new 128-unit SVG and it is saved beside the cached one as `<key>-<url hash>-asleep-bed6.svg`. In order: the bed paths; the whole content of the fetched SVG in `<g transform="rotate(270, 64, 64) translate(<left>, <top>) scale(<128 / viewBox width * scale>)">`, with `left` centring the scaled figure and the fetched SVG's `shape-rendering` copied to the group; the sheet paths, in the body colour darkened by 30% with a strip that is the average of that and the accent colour.
- `preview-styles.mjs` next to this recipe draws `styles.png`: `node preview-styles.mjs mods/agent-cards <out folder>` fetches four avatars per style, tucks each in with the mod's own `avatars.js` and writes an `index.html` to screenshot. Use it to find the `fit` of a new style: the head belongs on the pillow, the cut-off lower edge under the sheet, nothing outside the bed frame.
- Motion: `.loop("top", { from: -1.5, to: 1.5, period: 1100 })` for working; two nested `.loop("left", ...)` with `easing: "linear"` for blocked. Each Z is four nested elements with their own `id`, one `.transition()` each (`left`, `top`, `width`, `height`), around `svg("mods/agent-cards/z.svg")`; `cx.timer.every(900)` snaps one Z to its start with a 1ms transition and `cx.timer.after(50)` releases it with a 2600ms one.
- Context bar: reads `data/claude-statusline/<terminal id>.json` under `appHome()` with `readTextFile` and uses its `pct` number (`{"pct":37}`), clamped to 0..100. A loop re-reads all agents' files each time `watchFolder` reports a change in that folder. The file is written by a separate Claude Code status line script that is not part of this mod.
- Programs: `exec("cmd", ["/c", "mkdir", ...])` when `appHome()` starts with a drive letter, else `exec("mkdir", ["-p", ...])`, once at start for the two data folders. `cmd /d /c echo|set /p=<id>|clip` for Copy session id.
- Shared state: `agents.sleeping` (the entries) and `agents.sleepNow` (a Sleep now request); reads `spaces.folders`, writes `spaces.folders.incoming` on a restore. Reads and writes `agents.sort`, `sidebar.width`, `sidebar.collapsed` as shipped; publishes `agents.changed` (`{ <address>: { s: <status>, at: <ms> } }`, done counted as idle) with `setShared` at start and on every change. `localStorage`: `changed`, `pins`.
- Other `herdr` calls: `agents`, `terminals`, `panes`, `focused`, `spaces`, `layout`, `window`, `theme`, `props`, `keys`, `notify`, `setAgentOrder`, `nextCommand`, `openOverlay`, `closeOverlay`, `checking`; commands `pane.focus`, `pane.close`, `tab.new`, `tab.close`, `space.new`, `terminal.peek`, `terminal.pin`, `layout.resize`.
- Art: `z.svg`, a 5 by 5 pixel "Z" in `currentColor`; `zzz.svg`, three Z's of falling size as 24-unit 2px strokes in `currentColor`, the Sleep now icon. From shipped mods: `mods/workspace-chrome/` `plus.svg`, `terminal.svg`, `file-text.svg`, `x.svg`, `spinner.svg`, `clock.svg`, `layers.svg`, `check.svg`, `pin.svg`, `pin-off.svg`, `chevron-down.svg`, `chevron-right.svg`.
- `keys.json`: `{ "global": { "alt-a": "agent-cards.top" }, "layout:borderless": { "ctrl-n": "agent-cards.start" } }`. `ctrl-n` is only bound where a layout sets `start`; it takes the key from terminal programs in that layout, so ask first.

**Watch out:**

- Guard with `checking()`: during `herdr-app check` the mod must not create folders, fetch or write files.
- `image()` only shows files under the app's folder, not URLs, so the avatar has to be downloaded and cached first. It also caches by path until the app restarts: a rewritten file keeps its old picture. That is why the file name carries a hash of the URL and the sleeping variant has its own suffix; the URL hash changes with `STYLE` and `OPTIONS` by itself; change the `-asleep-bed6` suffix when the bed or a `fit` changes.
- `image()` draws an animated SVG as a still. All motion comes from `.loop()` and `.transition()` on elements.
- `.loop()` only swings back and forth, with no delay or phase. The burst shake is two loops with different periods; the one-way Z motion is a transition plus a timer that resets it.
- `.transition()` only animates while the Windows setting "Animation effects" (Settings > Accessibility > Visual effects) is on. With it off each Z only flashes for 50ms and then jumps to size 0.
- Several transitions on one element were never seen working: give each animated property its own nested element with its own `id`.
- The colours of the sheet and the Z's are looked up by `id` in the fetched SVG (`clothes-`, `outfit-`, `eyes-`). If the service renames those the sheet turns grey; the bed still works.
- Each fetched SVG clips itself to its own `viewBox`, so a scaled figure never draws outside its square.
- The avatar follows the space name and tab name: renaming either gives the agent a new robot (one more fetch), and two agents in one tab share a robot.
- The context bar needs the status line script. Without it the bar stays empty. Files are only read for local terminals (ids of letters, digits, `_` and `-`), and only when the folder changes, so a new agent's bar fills at the next write of any file there.
- A failed fetch (offline) leaves the `raised` square and is not retried until the mod reloads.
- The overlay and the art paths name `agent-cards`: rename them together with the folder.
- Cached avatars are never deleted. Entries in `agents.changed` for agents gone more than 30 days are dropped.
- `herdr-app shot` shows animated properties at rest, so the bob, the shake and the Z's need a person to check.
- Sleeping closes a pane: everything else running in it ends too. Claude Code writes its conversation as it goes, so `claude --resume` gets it all back, but only in the same folder: restore with `cwd` as the folder, not the space's.
- A popup at the pointer is the default for `openOverlay`; the picker is a `dialog` so it opens centred on the window (and dims it).
- The session file is removed by the hook on a normal exit of Claude Code. Read it before closing the pane, never after.
- Mods cannot see the clipboard: copying goes through `clip` with `cmd`. The id is checked against `[A-Za-z0-9-]` first, so nothing else reaches the command line.

**Done when:**

- `herdr-app check mods/agent-cards` passes and creates nothing under `data/`.
- Each agent shows a 44px robot within a moment of the first draw, and `data/agent-cards/avatars/` holds one SVG per space and tab name pair; a restart draws them without a network request.
- A working agent's robot bobs, a blocked one shakes in bursts, an idle one is dimmed, a done one stands still.
- Writing `{"pct":80}` to `data/claude-statusline/<terminal id>.json` fills that agent's bar to 80% in an orange-red and shows "80%".
- Without `sleepAfter`, an agent idle for over 16 hours sits in a folded "Inactive" group; unfolded, its robot lies in the bed and Z's rise from it.
- `alt-a` focuses the first blocked or done agent of the list, skipping idle and working ones above it, pinned or not.
- Another mod reading `shared("agents.changed")` gets an entry per agent.
- With `start` and `sleepAfter` set: the list has no header and a New agent row with `Ctrl+N` at the top; the row and `ctrl-n` open the picker centred; without `project-picker` installed the row is gone.
- Sleep now on a Claude Code agent closes its tab, and the agent shows under "Asleep" in bed. A click on it opens a tab in its old space with the same conversation, and the entry is gone.
- An agent left idle out of sight for `sleepAfter` minutes goes the same way; a pinned one stays.
