# PR Inbox

A bar under the terminals with your open GitHub pull requests. Folded, it is one line: how many need you, how many wait on others, and the most urgent one. Unfolded, it shows two lists side by side, the pull requests you are asked to review and your own, each with a coloured flag, its open review threads, the reviewers' verdicts and its age. An icon in front of a row starts an agent in that repository's space with the task as its first message.

![PR Inbox](preview.png)

## What you see

12px text on the `background` colour. Top to bottom:

- A 1px line in the `border` colour.
- **Bar**, 28px: `▸` (folded) or `▾`, `PRs` in semibold, then a count per flag that occurs, in this order: `●` in `ansi1`, `●` in `ansi3`, `●` in `ansi2`, `✎` in `muted`, `○` in `dim`, each followed by its number in `muted`. Folded, a `·` and the most urgent pull request follow: its label (`web#412`) in its flag colour and what to do (`Review needed`) in `muted`. On the right `Refreshing in 30s` in `dim`, counting down each second while a fetch after a finished agent is due (hidden while loading), then a refresh button: `⟳` and the age of the data (`3m`), a braille spinner while loading, `failed` after an error. Before the first answer the bar says `Loading`; with nothing open `No open pull requests`; an error shows its first line in `ansi1`.
- Unfolded: another 1px line, then two columns, **TO REVIEW** on the left and **MINE** on the right, half each until the divider is dragged. The divider is 7px wide with a 1px `border`-coloured line in its middle (`accent` while dragged) and the `hover` background under the pointer. Each has a 24px heading (11px, semibold, `dim`, with the count in brackets) and scrolls on its own. An empty column says `Nothing here`.
- **Row**, 24px: a 20px agent icon, the flag glyph, the label in a 138px column, in the TO REVIEW column the author's name in a 72px column in `dim` (truncated), the title in `muted` (truncated), one glyph per reviewer, the open threads, and the time since the last update right-aligned in a 28px column in `dim` (`12m`, `5h`, `3d`). Every column after the title has a fixed width so they line up from row to row: each reviewer glyph sits centred in an 11px cell, right-aligned in a column as wide as the most reviewers any row of that list has, and the open threads take 28px, right-aligned, the number with the bubble 2px after it.
  - Reviewer glyphs: `◷` requested (`dim`), `✓` approved (`ansi2`), `✗` changes requested (`ansi1`), `…` commented (`ansi3`).
  - Open threads: the number of unresolved review threads followed by an 11px speech bubble (`comment.svg`, Lucide `message-square`), in `ansi3` when at least one waits on you, else `dim`; empty when there are none. A thread waits on you on your own pull request when its last comment is not yours, and on someone else's when you wrote its first comment and someone else its last.
  - The agent icon is `muted` when the row has a task and `border`-coloured when it has none.

Flags: red (`ansi1`) needs your action, yellow (`ansi3`) needs attention, green (`ansi2`) is ready or done by you, `✎` is a draft, `○` waits on others. Each list is sorted by flag in that order, then newest update first.

## How it behaves

It draws no agent status. Its own states are the flags, set by these rules, first match wins.

Your own pull requests:

| When | Flag | Text | Agent task |
|---|---|---|---|
| GitHub reports conflicts | red | Resolve conflicts | `Resolve the merge conflicts on #N` |
| Review decision is changes requested, and a latest review says so | red | Address changes | `Handle feedback on #N` |
| Review decision is approved | green | Merge it | `Merge #N` |
| It is a draft | draft | Draft, mark ready | none |
| It has the label `ship` | green | Ship, merge it | `Merge #N` |
| No reviewer requested and no review yet | yellow | Add reviewers | none |
| A latest review is a comment | yellow | Address comments | `Handle feedback on #N` |
| Otherwise | waiting | Waiting on review | none |

Pull requests of others that request your review or that you reviewed:

| When | Flag | Text | Agent task |
|---|---|---|---|
| You reviewed and are not requested again | green | Done, author's turn | none |
| Someone else approved or requested changes, and your own last review is not "changes requested" | yellow | Reviewed by Ann, Bo | `Review #N` |
| Otherwise | red | Review needed | `Review #N` |

For a pull request whose author's login starts with `dependabot`, the review task is `Review #N, and fix any issues. Work towards finalizing this PR so it can be merged.` Every task is sent as it is (`Review #N`), and the agent starts on it at once. Reviews and requests by logins containing `copilot`, and team review requests, are left out everywhere.

- **Drag the divider** between the columns: set the left column's share of the width, between 20% and 80%. It is kept across restarts. **Double-click it**: back to half each.
- **Click the bar**: fold or unfold. Unfolding returns to the height it had; the first time the height fits the longer list, up to 8 rows. Drag the block's top edge to resize it.
- **Click the folded bar's pull request**, or **a row**: open it in the browser.
- **Click the refresh button**: fetch everything now. It also checks for changes every five minutes and fetches everything every 30 minutes; ages redraw every minute.
- **An agent finishes**: when an agent in a watched space goes from `working` to `done` or `idle`, it fetches 30 seconds and again 90 seconds later (GitHub's search lags behind a push or merge). Another finish in that time starts both delays over, so a burst of agents gives two fetches. Watched spaces are those `spaceFor` finds for the repositories in the lists, plus, with `REPOS` set, local spaces whose name matches it. `working` to `blocked` does not count.
- **Click a row's agent icon** (only when it has a task): go to the repository's space and send the task to an idle agent there with an empty session; without one, open a new tab there running the agent, with the task as its first message. The task is sent at once and the agent starts on it. If no space is open for the repository, its folder is looked up and opened as a new space running the agent with that task.
- **Hover**: rows and the bar get the `hover` background; the agent icon turns `accent` on `raised`. Tooltips: the counts explain each flag, the agent icon says `New agent tab: <task>`, the refresh button shows the error if there is one.
- **Hover card**: a row is the trigger of a `HoverCard` (from `gpui-base`, `open_delay` 500 ms), as a tooltip only takes plain text. The card is at most 420px wide, `popover` background, 1px `border`, radius 6, `shadow_md`, 10px padding, 6px gap, 12.5px text: the full title in semibold `foreground`; `repository#number` as a link to the pull request and `by <author's first name>` in `dim`; the flag glyph in its colour with the row's text; when it has open threads the speech bubble and `3 open threads, 1 waiting on you` (`ansi3` when one waits on you, else `muted`); and below a 1px `border` line one line per reviewer, their mark in its colour and `Review requested from Ann`, `Approved by Ann`, `Changes requested by Ann` or `Commented by Ann`, a link to their latest submitted review (`url` of `latestReviews`) when they have one, else in `muted`. Links are `accent`, underlined on hover, and open in the browser without the row's click.

## Built from

One mod, `pr-inbox`: `main.js`, `config.js`, `comment.svg`, `mod.json` (`{ "place": "none", "title": "Pull requests" }`). No shipped mods are used; the agent icon is Herdr's `icons/agent.svg`.

`config.js` is the person's own file and exports five values:

- `OWNER`: a GitHub organisation or user, such as `"acme"`. Adds `org:acme` to the searches. Empty: every open pull request you wrote or are asked to review.
- `REPOS`: a regex on repository names, such as `/^acme-/`, or `null` for all. What it matches is also cut from the label, so `acme-web#412` shows as `web#412`.
- `ROOTS`: folders in which `<root>\<repository name>` is looked for when no space is open, such as `["C:\\src"]`.
- `ARGV`: what the agent icon starts, `["claude"]` by default.
- `NAMES`: the name shown for a person, by GitHub login (matched without regard to case), such as `{ "ann-acme": "Ann" }`. Without an entry a person shows as the first word of their GitHub profile name, or their login when the profile has none.

The layout: a block between the terminals and the status bar, `{ "id": "prs", "type": "block", "content": { "mod": "pr-inbox" }, "size": { "px": 29 }, "min": 29 }`. `props`: `block`, the id of that block when it is not `prs`.

- Data: `exec("gh", ["api", "graphql", ...], { timeout: 60000 })`, through a small `graphql(query, variables)` helper that throws the first line of stderr. Three searches of 30 results each: `is:pr is:open author:@me`, `review-requested:@me` and `reviewed-by:@me`. Per pull request the fragment `pr` asks for `id url number title isDraft updatedAt mergeable reviewDecision`, the repository name, author, labels, review requests, latest reviews, the last 100 reviews, and the first 50 review threads with `isResolved` and their last comment (`latest: comments(last: 1)`) with its author and the author of `replyTo`, which points at the comment that opened the thread, so the opener is `replyTo` or else the last comment itself. The rules are the functions `authoredAction` and `reviewAction`.
- Cost: GitHub allows 5000 GraphQL points an hour and charges by the page sizes asked for, not the results; the thread comments are nearly all of it. The full query (the searches with `...pr`) costs 50 points. Most fetches are cheaper: a probe asks the three searches for only `id updatedAt` (1 point), and only the pull requests that are new, whose `updatedAt` differs from the cached copy, or whose cached `mergeable` is `UNKNOWN` are fetched with `nodes(ids: [...]) { ...pr }` (about 1 point per 2). The cache maps `id` to the full node and keeps only what the searches still list. A full fetch runs on the first fetch, on a click of the refresh button and when the last one is 30 minutes old, because a moving base branch changes `mergeable` and resolving a thread may not touch `updatedAt`. Before this, 50 results, 100 threads and two comment lookups per thread cost 308 points a fetch and ran out the limit.
- Timer: `cx.timer.every(60000)`, which fetches when the last fetch started five minutes ago or more. A second `cx.timer.every(1000)` compares each agent's status in `agents()` (by `address`) with the one it saw last time; a watched finish sets two due times, now + 30 s and now + 90 s, and the timer fetches when the first is due and no fetch is running, and calls `cx.notify()` each second while a due time is left so the countdown redraws.
- Divider: its `on_mouse_down("left")` starts a drag (`click_count` 2 resets it); the element holding both columns follows the pointer with `on_window_mouse_move`, as `local_position.x / bounds.width`, and ends the drag with `on_window_mouse_up("left")`. The left column gets that share as a percentage width (`w("40%")`), the right one `flex_1()`. The share is `localStorage` key `split`.
- Folding: `layout()` to read the block's `size.px` (folded means 29 or less), `run("layout.resize", { id, px })` to set it. The open height is `localStorage` key `height`; the first open is `1 + 28 + 1 + 24 + rows * 24 + 8`.
- Opening a link: `cx.open_url(url)`.
- Starting a task: find a local space named as the repository, or one with a pane whose folder has that name (`spaces()`, `panes()`). Found: `space.select { id }`, then look for an empty agent: `agents()` of that space with status `idle`, the focused one first; `hc(["ls", "--all", "--json"])` for each terminal's `turn`; `hc(["read", address])` for its screen. An agent is empty when its prompt box (a line starting with `❯` between two lines of `─`) holds nothing, and either `turn` is 0 or the last non-blank line above the box is `❯ /clear`. Empty one found: `hc(["send", "--if", "idle", address, task])`, `tab.select { id }`, `pane.focus { terminal }`. None, or the send failed: `tab.new { space, argv: ARGV, task }`. Not found: `exec("cmd", ["/c", "dir", "/b", "/ad", folder])` per root, then `space.new { folder, argv: ARGV, task }`. The app hands `task` to the agent as its first message.
- Other `herdr` functions: `theme`, `props`, `checking`, `notify`. UI: `Scrollbar.vertical`, `.frames()` for the spinner.

## Watch out

- It runs `gh` and reaches GitHub through it, with the account `gh` is logged in to, every five minutes. It also runs `cmd`. Tell the person before adding it. Without an authenticated GitHub CLI the bar shows the error.
- Keep an existing `config.js`. Adding or updating the mod must not overwrite it; only copy it when there is none.
- The task goes in the `task` of `tab.new` and `space.new`, not through `hc keys` (which cannot type capitals or `#`) or the clipboard. It is sent at once, so `ARGV` must be an agent that takes a first message.
- The block must have a pixel height. The mod stores no folded flag: the block's height is the state, so a block with a `weight` never unfolds properly. Give it `"min": 29` so it cannot be dragged smaller than the bar.
- For the block's top edge to be draggable its parent column must be resizable. In a layout whose work column is `"resizable": false`, wrap the terminals and this block in a column of their own.
- Finding a folder uses `cmd /c dir` and backslashes: Windows only. On another system the icon works only for repositories that already have a space.
- Spaces on other machines are skipped, and a space matches by name, so the space should be named after the repository folder.
- `turn` counts per terminal and `/clear` does not reset it, so a cleared session is recognised from the screen. That rule is Claude Code's screen: another agent, or a changed prompt box, is only reused at `turn` 0 if its box matches, and otherwise gets a new tab.
- An agent that is working, has a conversation, or has text typed at its prompt is never reused: the icon opens a new tab.
- 30 pull requests per search; more are not shown. Threads past the first 50 of a pull request are not counted. The label column is 138px and the author column 72px, longer text is cut.
- `ship` is a label convention (trivial, merged without waiting for a review). Without such a label that rule never fires.
- "Add reviewers" has no agent task, and neither have drafts: those rows' icons do nothing.
- Start nothing while `checking()` is true, or `herdr-app check` calls `gh`.

## Done when

- `herdr-app check` passes on `pr-inbox`.
- The block shows a 28px bar with `PRs`, the counts and the age of the data; a click unfolds it to `TO REVIEW` and `MINE`, another click folds it to 29px.
- After dragging it taller, folding and unfolding returns to that height.
- With `OWNER = "acme"`, only pull requests of that organisation are listed; with `REPOS = /^acme-/` a row of `acme-web` is labelled `web#<number>`.
- A pull request of yours with conflicts is red and reads `Resolve conflicts` in its tooltip.
- A click on a row opens the pull request in the browser.
- A click on the agent icon of a `Review needed` row selects the repository's space, opens a tab running `ARGV`, and the agent receives `Review #<number>` and starts on it.
- With an idle agent in that space that never got a message, or was just cleared with `/clear`, the same click sends the task to that agent and opens no tab.
- With `gh` logged out, the bar shows the error in red and `failed` next to the refresh button.
