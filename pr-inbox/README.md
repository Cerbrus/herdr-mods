# PR Inbox

Your open pull requests in a bar under the terminals: what waits for your review, what happened to your own, and one click to put an agent on it.

![PR Inbox](preview.png)

Folded, it is one line: the counts, and the pull request that needs you most.

![PR Inbox, folded](folded.png)

## What you get

- **Two lists.** To review: pull requests that ask for your review or that you reviewed before. Mine: the ones you wrote.
- **A flag that says whose turn it is.**

  | Flag | Means |
  |---|---|
  | Red | Needs you: review it, resolve conflicts, or address requested changes |
  | Yellow | Worth a look: comments to answer, no reviewers yet, or someone else already reviewed it |
  | Green | Good: approved and ready to merge, or you reviewed it and it is the author's turn |
  | Pencil | A draft of yours |
  | Open circle | Waiting on others |

- **Open threads.** The number of unresolved review threads with a speech bubble, yellow when one waits on you: on your own pull request a thread whose last comment is not yours, on someone else's a thread you started that someone else answered last. Hover the row for both numbers.
- **Reviewers at a glance.** A mark per reviewer after the title: requested, approved, changes requested or commented. Hover for their names.
- **Hover card.** Rest the pointer on a row for a card with the full title, a link to the pull request, the author, what it needs from you, the open threads, and each reviewer with their mark and a link to their review. Pull requests you review show their author next to the number.
- **An agent per pull request.** The icon in front of a row that needs something goes to the space of that repository (or opens it), sends the task to an agent there that has an empty session, or to a new agent tab: `Review #409`, and likewise `Handle feedback on #412`, `Resolve the merge conflicts on #415` or `Merge #388`. The agent starts on it at once.
- **A click on the row** opens the pull request in the browser.
- **Drag the line between the two lists** to give one more room; a double-click on it splits them evenly again.
- It refreshes every five minutes, and again 30 seconds and 90 seconds after an agent finishes work in the space of a repository with a listed pull request, counting down `Refreshing in 30s` next to the arrow until then; the arrow at the right refreshes now and shows how old the list is. Between refreshes it only fetches the pull requests that changed; whether a pull request has conflicts, and threads resolved without a new comment, can take up to 30 minutes to show, or a click on the arrow.

## Install

Ask your agent in Herdr:

```text
Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/Cerbrus/herdr-mods/tree/master/pr-inbox
```

Or with PowerShell, from a clone of this repository: `.\Install.ps1 pr-inbox -Layout`, which also installs the [Borderless Layout](../borderless) that has the bar in place.

It needs the [GitHub CLI](https://cli.github.com), logged in (`gh auth login`).

## Setting it up

`mods/pr-inbox/config.js`:

```js
export const OWNER = "acme";
export const REPOS = /^acme-/;
export const ROOTS = ["C:\\DEV"];
export const ARGV = ["claude"];
export const NAMES = { "ann-acme": "Ann" };
```

| Setting | What it does | Left empty |
|---|---|---|
| `OWNER` | The GitHub organisation whose pull requests are listed | Every open pull request you wrote or are asked to review |
| `REPOS` | Which repositories count, by name. What matches is cut from the row: `acme-api#412` shows as `api#412` | All of them, with their full name |
| `ROOTS` | Where the folder of a repository is looked for when its space is not open yet | The agent icon only works for repositories that already have a space |
| `ARGV` | What the agent icon starts | `claude` |
| `NAMES` | The name shown for a person, by GitHub login | The first word of their GitHub profile name, or their login |

The file is yours: an update never overwrites it. Saving it applies at once.

## Using it

Click the bar to unfold it and again to fold it. Drag its top edge to make it taller; the height is remembered.

The agent icon looks for a space named after the repository, or one with a terminal in a folder of that name. If there is none, it opens the folder `<root>\<repository>` as a new space.

In a space that is open, an idle agent with an empty session gets the task instead of a new tab: one that never got a message, or one whose last command was `/clear` (Claude Code), with nothing typed at its prompt.

## Good to know

- **It reaches GitHub through `gh`**, with your login: one small search every five minutes for what changed, the details of the pull requests that did, a full fetch every 30 minutes, plus two checks after an agent finishes in a watched space. That stays far below GitHub's hourly limit. Nothing else leaves your computer.
- An agent counts as finished when it goes from working to done or idle; one that stops to ask permission does not. With `REPOS` set, a space whose name matches it is watched too, so a pull request an agent just opened shows up.
- The task is sent as the agent's first message, so the agent starts on it at once.
- Finding a repository's folder uses `cmd`, so opening a space that is not open yet is Windows only. The lists work everywhere.
- A pull request with the label `ship` needs no review: it shows green, ready to merge. Reviews by Copilot are ignored.
- It expects a block of its own in the layout with a height in pixels: it folds by resizing that block.

`RECIPE.md` has the full description for an agent that builds or changes the mod.
