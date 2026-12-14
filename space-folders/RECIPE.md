# Space Folders

The Spaces list of the sidebar, with folders. Spaces you have not filed stay loose at the top; under them come the folders you made, each a header that folds, with its spaces and then its subfolders hanging from thin guide lines like a file tree. You file a space by dragging it onto a folder, and you make, rename, move and delete folders from a button in the header and a right-click menu. On the narrow rail the spaces are their avatars and the folders their icons. After a space's branch it shows what git says about the remote, and those markers act: `↑` pushes after a confirmation, `↓` pulls, a diverged branch or a deleted upstream goes to an agent. Everything else (avatars, the rest of the git tail, worktrees, machines) is Herdr's shipped `spaces` list.

![Space Folders](preview.png)

## What you see

Top to bottom, in the sidebar, on the theme's `chrome` background:

- **Header**, 31px high, `Spaces` in 11.5px `dim`. On the right two 26px buttons (three with `props.fold`, see Folding) with 14px icons and a 6px radius: `folder-plus` (tooltip "New folder") and `plus` (tooltip "Open a folder as a space").
- **Loose spaces**: the shipped space rows, 30px high, unchanged.
- **Folders**, in the order you gave them. A folder header is 28px high with a 7px radius: an 11px chevron (`chevron-down` open, `chevron-right` folded), a 13px `folder` icon, the name in 12px semibold `muted`, and at the right `↓n` in 11px `ansi1` when n spaces in it or under it can fast-forward (see Git markers), then the number of spaces in it and under it in 11px `dim`.
- **Inside a folder**: first its spaces, then its subfolders. Each level is indented 16px. Guide lines are 1px wide in `dim` at 55% opacity, at x = 13px + 16px per level: a vertical line that stops halfway on the last child, and a 9px horizontal branch at half height to each child. Lines of the folders around it pass through while those have more children below.
- **Worktree rows** (28px, branch icon) stay under their checkout's row, inside the same folder, with the checkout's guide lines passing through.
- **Below the list**: empty space that fills the rest of the sidebar. While you drag a filed space it is at least 40px high and, under the pointer, shows a 2px `accent` line and "Out of its folder" in 11px `dim`.

The folder menu is a popup (210px wide, 12.8px text, 31px rows, 14px icons, 7px radius, 1px `border` rules): New space, New folder, Pull all (fast-forward) with the count as hint (`icons/git.svg`, only when that count is above zero), a rule, Rename, Move to…, Move up, Move down, a rule, Delete. The "Move to…" list is a second popup, 240px wide, each target indented 14px per level. The name dialog is 420px wide: a 15px semibold title ("New folder" or "Rename folder") with "Esc" in 11px `dim`, a "Name" label in 11.5px, a 36px input with a 1px `accent` border and 9px radius, and Cancel and Save buttons (32px high, 8px radius, Save in the theme's `solid` colour).

When the sidebar is narrower than 160px the list is a rail of 34px wide cells, left-aligned, with 6px kept free on the right for the scrollbar, and without the folder button (the fold button of `props.fold` stays). It is the same tree in the same order: a space is its 18px avatar square (a worktree space the branch icon), with its number and name as tooltip and the space menu on a right click. A folder is the folder icon, which folds on a click, opens the folder menu on a right click and has the name and count as tooltip; folded it is dimmer, smaller and has the count next to it. Loose spaces and top folders sit at the left edge, and what is in a folder moves right per level: by 10px when no folder has a subfolder, 7px with two levels of folders and 4px with three, so the deepest avatar still fits. With 7px or more a 1px guide line runs down from under each folder's icon, past everything in it; with 4px there is no room for lines. Folds are shared with the wide list, as is the unfolding around the space being looked at.

With `props.fold` (the Borderless layout sets it) the list can fold to a bar: see "Folding" below.

## How it behaves

Agent status: space rows do not show it, as in the shipped list. A folded folder shows a `●` before its count when a space in it or under it is `blocked`, or else `done`, in the theme's colour for that status. `working` and `idle` show nothing on a folder. In the rail a space that is `blocked` or `done` has an 8px dot in that colour on the top right corner of its avatar, and so has the icon of a folded folder for the spaces in it.

- **Click a folder header**: folds or unfolds it. A folded folder hides its spaces and subfolders. Which folders are folded is remembered.
- **Going to a space inside folded folders** (by any route) shows every folder around it open for as long as that space is the shown one. The folders stay in the folded set: going to another space folds them again. A click on a folder opened this way folds it at once, while you are still in it.
- **Folder button in the header**: opens the name dialog for a new top-level folder. Enter or Save makes it, Esc or Cancel does not. An empty name does nothing.
- **Plus button in the header**: opens the `project-picker` picker. The new space is loose.
- **Right-click a space** (wide list or rail): its menu, this mod's own copy of the shipped space menu in the folder menu's look, with one item added. Rename (`space.rename { id }`), Open in Explorer (Windows: `explorer.exe <folder>` with backslashes; macOS "Reveal in Finder": `open <folder>`; Linux "Open folder": `xdg-open <folder>`; the folder is where the space is now, as the list works it out; not offered for a space on another machine), New worktree and Open worktree (only for a git space), Remove worktree (only for a linked worktree), a rule, Close (`space.close { id }`). The worktree items open the shipped `worktree` dialog as the shipped menu does: `props: { space, action }`, 560 x 480 for `open`, 440 x 260 otherwise. Whether the space is a checkout or a worktree comes from the list's own git answer for it.
- **Right-click a folder header**: its menu. Up and down move the selection, Enter chooses, Esc closes, a click chooses.
  - New space: opens the `project-picker` picker as a dialog; the space opened from it lands in this folder.
  - New folder: names a folder inside this one. Not offered on a folder at the third level.
  - Rename: the name dialog with the current name selected.
  - Move to…: lists "Top level" (unless it is already there) and every folder it fits in; "Nowhere to move it to" when there is none.
  - Move up, Move down: one place among its siblings; each is only offered when there is a place to go.
  - Delete: only works when no open space is in the folder or under it; its empty subfolders go with it. Otherwise the item is dimmed with the hint "not empty".
- **Drag a space onto a folder header** (the header turns `selected`): it goes into that folder.
- **Drag a space onto a space row**: it goes into that row's folder, or out of every folder when that row is loose, and takes that row's place (the shipped 2px `accent` line shows where).
- **Drag a filed space below the list**: it becomes loose.
- **Drag a folder header onto another header**: the dragged header dims to 50%. The top 8px of the target puts it before that folder (2px `accent` line on top), the bottom 8px after it (line at the bottom), the middle 12px inside it (the header turns `selected`). A spot it does not fit in shows nothing and does nothing.
- **Order**: spaces are reordered in Herdr itself so loose spaces come first and each folder's spaces sit together, in the order the folders show.
- **First run**: the folders listed in `config.js` are made and the open spaces each one takes are filed. After that, folders only change by hand.
- Folders are for this computer's spaces: seeding, incoming spaces and drops on a space row skip other machines. With more than one machine the folders show under the "This computer" header.

- **GitHub link**: a row whose repository's `origin` remote is on github.com (https, `ssh://` or `git@github.com:owner/repo.git`) ends in the shipped `icons/gh.svg` at 12px in `dim`, `foreground` on hover, with a pointer cursor, with the page's URL as tooltip, after the git tail. Pressing it opens `https://github.com/<owner>/<repo>` with `cx.open_url`; it stops the press from reaching the row, so it neither selects nor drags the space. Worktree rows get it too. The rail has none.

### Git markers

After the shipped git tail (repo and branch, when unusual), in 11.5px, each a `div` with its own id, a tooltip and, where it acts, a pointer cursor and `foreground` on hover. A press on a marker that acts stops at it (mouse-down and mouse-up both `stop_propagation`), so it neither selects nor drags the space. The rail has none.

| Marker | When | Colour | Tooltip | Click |
|---|---|---|---|---|
| `↑n` | n commits not on the upstream | `ansi2` | "n to push:" and up to 8 `%h %s` lines, "…and k more", "Click to push." | push, after a confirmation |
| `↓n` | n upstream commits not here | `ansi1` | "n to pull:", the commits, "Click to fast-forward." | pull |
| `↑n` `↓m` | both | as above | "Diverged.", both lists, "Click to have an agent rebase it." | either one: agent rebase |
| `↓` and a spinner | while pulling | `ansi1` | "Pulling…" | nothing |
| `↑` and a spinner | while pushing | `ansi2` | "Pushing…" | nothing |
| `↑new` | a branch with no upstream, in a repo with an `origin` | `dim` | "Not on the remote yet: the branch has no upstream." and "Click to publish it." | publish, after a confirmation |
| `gone` | an upstream is configured but its ref is missing | `ansi3` | "Its upstream branch was deleted, likely merged." and "Click to have an agent clean it up." | agent clean-up |

A detached HEAD shows none of them.

- **Fetch**: every 250ms tick looks for repos (by git common dir, so a checkout and its worktrees count once) with an `origin`, on a machine that isn't folded, not fetched for 5 minutes, while the window is active. They are fetched one after the other with `git -c credential.interactive=never fetch --prune --quiet` (60s timeout), and every place in that repo is looked at again afterwards. The time is taken before the fetch, so a failing fetch waits its 5 minutes too.
- **Pull**: refused, with a warning notification, while an agent in a space at that place is `working`. Otherwise the marker turns into `↓` and a spinner and it runs `git fetch --quiet` and then `git merge --ff-only --quiet @{upstream}` (60s timeouts), and looks at the repo again. A failure shows as an `error` notification "Couldn't pull <name>" with git's last three lines.
- **Push and publish**: a click reads the default branch (`git symbolic-ref --short refs/remotes/origin/HEAD`, else `master` or `main`), writes `{ key, branch, publish, at }` to `spaces.folders.push` in the shared state and opens the shipped `confirm` dialog (460 wide, 150px plus 19px per detail line, 420 at most) with the command `space-folders.push`. Title: "Push <branch>?", "Publish <branch>?", or "Push to <branch>, the default branch?". Detail: on the default branch "<branch> is the default branch: this lands on it without a pull request.", then "n to push to its upstream:" with the commits, or "Creates origin/<branch> and makes it the branch's upstream.". The list copy takes the command from `nextCommand()` (a mod command carries no arguments, so the request goes through the shared state), clears the request and, when it is under 10 minutes old and its place is still listed, runs `git push --quiet` or `git push --quiet -u origin HEAD` (5 minute timeout, no `credential.interactive` override: the person asked for it). The marker shows `↑` and a spinner meanwhile; a `success` notification "Pushed <branch>" or "Published <branch>", or an `error` one "Couldn't push <branch>" with git's last three lines. There is no check for a working agent.
- **Folder pull**: the `↓n` on a folder header (followed by a spinner, tooltip "Pulling…", while one of its places is pulling) and "Pull all" in its menu pull every place in it and under it that is behind, not ahead and has its upstream, one after the other, each place once however many spaces are in it. Places with a working agent are skipped. At the end one notification says what was pulled, skipped or failed.
- **Agent tasks**, sent as the first message like PR Inbox's, so the agent starts at once:
  - rebase: "Rebase <branch> onto its upstream branch (it is n ahead and m behind) and resolve any conflicts. Don't push."
  - clean-up: "Clean up <branch>: its upstream branch was deleted. Check whether its work reached the default branch (it may have been squashed or rebased). If it did, remove this worktree and delete the branch (or, in a main checkout: switch to the default branch, pull it and delete the branch). If not, tell me what would be lost."
- **Who gets the task**: the space is selected. An `idle` agent in it (the focused one first) with an empty session gets it through `hc send --if idle`, and its tab and pane are focused. An empty session is `turn` 0 in `hc ls --all --json`, or `❯ /clear` as the last line above an empty `❯` prompt between two `─` rules in `hc read`: the same check as PR Inbox and Timed Tabs, in a copy. Otherwise `tab.new { space, folder: <the place>, argv, task }`, where `argv` is `config.ARGV`, else the first installed entry of `knownAgents({ on })`, else `["claude"]`.

- **Folding** (only with `props.fold`): the block with the id `spaces` holds the state in its height, as `pr-inbox` does. At 31px or less it is folded: the whole block is one 30px bar with a 1px `border` line on top, `Spaces`, the number of spaces and an 11px `chevron-right` at the right, all 11.5px `dim` (`foreground` under the pointer), tooltip "Spaces · n"; on the rail only the chevron. A click unfolds it with `layout.resize { id: "spaces", px }`, to the height it had (kept in `localStorage` as `height`) or 280px. Unfolded, the list keeps a 1px `border` line on top and the header gets one more 26px button before the others (also on the rail), a 12px `chevron-down`, tooltip "Fold the spaces", which stores the height and resizes the block to 31px.

Clicking and reordering spaces, the git tail, colours, machine headers and scrolling to the active space behave as the shipped list.

## Built from

A clone of the shipped `spaces` mod, version 0.1.18 (`mod.json`: `"place": "none"`, `"title": "Spaces"`, `"cloned_from": { "name": "spaces", "version": "0.1.18" }`). Start from `mod.clone { name: "spaces", as: "space-folders" }`, then put `{ "mod": "space-folders" }` in the layout block that held `spaces`. It needs the `project-picker` mod.

- `main.js`: the shipped list plus the folder tree. `ordered()` tags each row with its folder and sorts groups (a checkout with its worktrees) by the folder's place in the tree before sending `space.move`. `foldered()` draws loose rows, headers, nested rows and the drop area; `guides()` draws the lines as absolutely placed 1px `div`s. `checkNew()` (the shipped 250ms timer) also seeds once and claims incoming spaces.
- `folders.js`: the data and every change to it. State is `{ folders: [{ id, name, parent }], of: { <space id>: <folder id> } }` in shared state under `spaces.folders`. `MAX_DEPTH = 3`. Sibling order is the order of `folders`. A folder whose parent is gone counts as top level; a space whose folder is gone counts as loose.
- `folder-edit.js`: the menu, the "Move to…" list and the name dialog. The list opens its own mod as an overlay and `init` hands that copy to this class when `props().mode` is set:
  - `{ mode: "menu", folder }`: popup, 210 x 290 at most.
  - `{ mode: "space", space, path, git }`: the space menu, 210 x 290 at most. `path` is null for a space on another machine; `git` is `"main"`, `"linked"` or null.
  - `{ mode: "move", folder }`: popup, 240 x 320 at most.
  - `{ mode: "name", folder }` renames; `{ mode: "name", parent? }` names a new folder: dialog, 420 x 200.
- `config.js`: `export const SEED = []`, a list of `{ name, takes: (space) => boolean }`, `export const AVATAR_PREFIXES = []`, name prefixes the avatar skips (matched without regard to case, not when the name is only the prefix; read as `config.AVATAR_PREFIXES ?? []`), and a commented `ARGV`, the agent a hand-off tab starts (read as `config.ARGV ?? null`). It is the person's own file. When adding or updating the mod, keep an existing `config.js`.
- Shared state: `spaces.folders` (read by `project-picker` for the folder's name), `spaces.folders.incoming` (`{ folder, path, at }`, written by `project-picker`; the first loose local space whose `folder` equals `path` goes into `folder`, and the note is dropped then or after 20 seconds), `space.colors` (as shipped), `space.marks` (`{ <space id>: avatar text }`, written whenever it changes, read by `run-sidebar`), `spaces.folders.pullable` (`{ <folder id>: n }` for folders with places that can fast-forward, written by the list whenever it changes, read by the folder menu), `spaces.folders.pull` (`{ folder, at }`, written by the menu's Pull all; the list pulls that folder when `at` is newer than the last it took or its own start, and clears it), `spaces.folders.push` (`{ key, branch, publish, at }`, written before the push confirmation opens, taken and cleared by the list on `space-folders.push`).
- `props`: `fold` (from the layout); `mode` and the rest for the overlays below.
- `localStorage`: `spaces.folders.folded` (ids of folded folders), `height` (the unfolded height of the block, with `fold`), next to the shipped `machines.folded` and `machines.reconnecting`.
- `herdr`: `spaces`, `machines`, `panes`, `agents`, `notify`, `knownAgents`, `nextCommand`, `layout`, `window`, `theme`, `props`, `checking`, `shared`, `setShared`, `run`, `openOverlay`, `closeOverlay`, `exec`, `hc`, `watchFolder`.
- Commands: `space.move`, `space.select`, `space.rename`, `space.close`, `tab.new`, `tab.select`, `pane.focus`, its own `space-folders.push` (run by the `confirm` dialog), `layout.resize { id: "spaces", px }` (with `fold`), `mod.open { name: "project-picker" }`, and the shipped `space.new { machine }` and `app.settings` on machine headers.
- Overlays of other mods: `project-picker` as a dialog (560 wide, height 0.7, `props: { folder }`), the shipped `confirm` for a push, the shipped `worktree` from the space menu, the shipped `machine-add`.
- Programs, all from the shipped list: `git rev-parse`, `git symbolic-ref`, `git rev-list` per space, plus its own in the same look: `git remote get-url origin`, `git for-each-ref --format=%(upstream) <ref>` when `rev-list` fails (configured: gone, else no upstream), and `git log --max-count=8 --format=%h %s` for each direction with commits. Also `git fetch`, `git merge --ff-only`, `git symbolic-ref --short refs/remotes/origin/HEAD`, `git push`, `hc ls --all --json`, `hc read`, `hc send`, the file manager from the space menu, and the shipped `hc machine ls --json`, `hc machine rm`, `hc machine add`.
- Art: the shipped `icons/gh.svg` and `icons/git.svg`, icons from the shipped `mods/workspace-chrome` (`folder`, `folder-plus`, `plus`, `chevron-down`, `chevron-right`, `branch`, `layers`, `square-pen`, `x`, `monitor`, `server`, and `spinner` at 10px with `.spin(900)` while pushing or pulling), plus its own `chevron-up.svg` (Lucide `chevron-up`, 24px, stroke 2) for "Move up".

## Watch out

- Folding resizes the block with the id `spaces`: with `props.fold` the block needs that id and a pixel size with `"min": 31`, or the bar can't shrink to it. `Install.ps1` gives the shipped `spaces` list, which can't fold, a weight of 1 and a minimum of 90 in its place.

- A mod cannot import from another mod's folder, so the menu and dialogs live inside this mod and it opens itself as an overlay. A copy opened with `props().mode` must return from `init` before any of the list's state and timers are set up, and `render` must hand over to the editor.
- A popup is as tall as its content; `height` is only the most. Do not put a scroll container inside the menu, it collapses to nothing.
- `cx.notify()` in a mouse-down handler redraws the element and swallows its `on_click`. Folder headers therefore fold on mouse-up, and only when the header released on is the one that was pressed.
- Elements only exist after a redraw: the before, inside and after spots on the other headers are drawn only while a header is held, so the press has to call `cx.notify()`.
- Seeding waits until there are spaces and `checking()` is false, and runs once: after `spaces.folders` exists `SEED` is never read again. An empty `SEED` seeds nothing, so a `SEED` filled in later still applies as long as no folder was made by hand.
- Folders nest three levels at most. A move that would push a subfolder past the third level is refused.
- Deleting only looks at open spaces. Entries in `of` for spaces that no longer exist stay until their folder is deleted.
- The shipped list's 14px bottom padding is gone; the drop area below the folders takes its place.
- The rail is detected from a layout node with the id `sidebar` narrower than 160px. In a layout without that id the list never turns into a rail.
- Path matching for incoming spaces lowercases and uses backslashes, as `project-picker` writes them. It is written for Windows.
- The git markers read only refs and never scan the worktree, like the shipped tail. A failing `rev-list` plus `for-each-ref` tell no upstream from a deleted one without parsing git's messages, which can be translated.
- `--prune` on the background fetch is what makes `gone` show: without it the deleted branch's remote-tracking ref stays.
- The empty-session check is a copy of PR Inbox's: change it in all three mods.
- The `confirm` dialog can only run a command, and a mod command has no arguments: the push request waits in the shared state and the command only says "now". Cancelling leaves the request there until the next one replaces it; it is ignored after 10 minutes.
- `setShared` from the menu copy is the only way to reach the list copy; the request carries a time so an old one in `shared.json` doesn't pull on the next start.
- It is a clone: Herdr does not update it. Changes to the shipped `spaces` mod have to be merged in by hand.

## Done when

- `herdr-app check` passes on the mod folder, and the sidebar shows `Spaces` with a folder button and a plus button.
- The folder button opens "New folder"; typing a name and pressing Enter adds a header with the count `0`.
- Dragging a space onto that header moves it under the header on a guide line, and the count becomes `1`.
- Clicking the header hides the space and turns the chevron right; selecting another space and coming back shows the folder open again, and leaving folds it.
- Right-clicking the header shows the menu; Delete reads "not empty" while a space is inside and removes the folder once it is empty.
- Right-clicking a space shows Rename, Open in Explorer, the worktree items for a git space, and Close; Open in Explorer opens the space's folder.
- "New folder" in the menu nests a folder; at the third level the item is no longer offered.
- Dragging one header onto another shows a line on its top or bottom edge, or highlights its middle, and the folder lands there.
- "New space" in the menu opens the picker titled "Open a space in <name>", and the space opened from it appears in that folder.
- Dragging a filed space below the list shows "Out of its folder" and makes it loose, above all folders.
- A folded folder with a blocked agent in it shows a `●` in the blocked colour.
- Restarting the app keeps the folders, their contents and which ones are folded.
- A space whose branch is behind its remote shows `↓n` within 5 minutes of the window being in front, without a fetch by hand; hovering it lists the commits, and clicking it leaves no marker and the branch at its upstream.
- A folder with such a space shows `↓1` on its header and "Pull all (fast-forward)" in its menu.
- A branch never pushed shows `↑new`; one whose remote branch was deleted shows `gone`, and clicking it opens an agent tab working on the clean-up task.
- A branch with commits both ways: clicking `↑` or `↓` gives an agent the rebase task.
- A branch only ahead: clicking `↑` asks "Push <branch>?" with the commits, Confirm pushes it and the marker goes; on the default branch the question names it. Clicking `↑new` asks "Publish <branch>?" and Confirm leaves the branch with an upstream and no marker.
- With `props.fold` on a 31px `spaces` block: the list is one `Spaces n ›` bar; a click unfolds it to its last height, and the header's chevron folds it back to the bar.
