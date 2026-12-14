# Space Folders

The Spaces list of the Herdr sidebar as a tree: put your spaces in folders, nest the folders, fold what you are not working on.

![Space Folders](preview.png)

## What you get

- **Folders for spaces**, up to three levels deep, each with a count of what is in it.
- **Fold a folder** with a click on its header. Go to a space inside a folded folder and the folder opens for as long as you are there, then folds again when you leave. Your folds only change when you click.
- **Drag and drop.** Drag a space onto a folder header, or onto a space in that folder, to put it there. Drag it onto a loose space, or below the list, to take it out. Drag a folder header onto another: the top or bottom edge puts it before or after, the middle puts it inside.
- **A menu on every folder** (right click): New space, New folder, Pull all, Rename, Move to, Move up, Move down, Delete.
- **Open a space in Explorer** from its right-click menu, next to Herdr's own Rename, worktree and Close items. On a Mac it reads "Reveal in Finder", on Linux "Open folder". Spaces on another machine don't have it.
- **Folders on the narrow rail.** With the sidebar folded the spaces are their coloured squares and the folders their icons, which still fold on a click. What is in a folder sits indented under it.
- **A GitHub link on every row** whose repository has its `origin` on GitHub: the icon at the end of the row opens the repository's page in your browser.
- **Git markers you can use.** After the branch, `↑2` and `↓3` count the commits to push and to pull; hover one to see them. Click `↓` to fast-forward the branch, or `↑` to push it after a confirmation. When a branch went both ways, a click on either hands an agent the rebase. A branch the remote doesn't have yet shows `↑new`; click it to publish it. One whose remote branch was deleted (usually after its pull request merged) shows `gone`: click it and an agent checks the work landed and cleans the branch up.
- **Always up to date.** Every five minutes the list fetches each repository it shows, so `↓` and `gone` reflect the remote without you fetching.
- **Pull a whole folder.** A folder with spaces that can fast-forward shows `↓` and how many on its header; click it, or "Pull all" in its menu, to pull them all.
- **New spaces land where you ask.** "New space" in a folder's menu opens the [Project Picker](../project-picker), and the space you pick goes into that folder.

- **Folds away in the Borderless Layout.** There the list sits under the agents and folds into one bar, `Spaces 19 ›`: click it to unfold, the chevron in the header folds it again. Spaces you work in are reached through their agents. In your own layout: `"props": { "fold": true }` on a block with the id `spaces` and a height in pixels (`"size": { "px": 31 }`, `"min": 31`).

A space outside every folder is loose and shows above the folders. Inside a folder its spaces come first, then its subfolders. Everything else is Herdr's own list: the branch next to a space (the markers after it are this mod's), worktrees under their repository, colours, other machines.

## Install

Ask your agent in Herdr:

```text
Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/Cerbrus/herdr-mods/tree/master/space-folders

Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/Cerbrus/herdr-mods/tree/master/project-picker
```

Or with PowerShell, from a clone of this repository: `.\Install.ps1 space-folders`. Add `-Layout` to get the [Borderless Layout](../borderless) with it.

It needs the [Project Picker](../project-picker): the `+` in the header and "New space" in the folder menu open it.

## Using it

| To | Do this |
|---|---|
| Make a folder | The folder button next to `+` in the header. For one inside another: "New folder" in that folder's menu |
| Fill it | Drag spaces onto its header |
| Fold or unfold | Click the header |
| Rename, move or delete | Right click the header. Delete is only offered for a folder with no spaces in it or under it |
| Pull a space that is behind | Click its `↓` |
| Push a space that is ahead | Click its `↑` and confirm |
| Publish a new branch | Click its `↑new` and confirm |
| Pull every space in a folder | Click `↓` on the folder header, or "Pull all" in its menu |
| Rebase a branch that went both ways | Click its `↑` or `↓`; an agent gets the task |
| Clean up a merged branch | Click `gone`; an agent gets the task |

## Setting it up

Folders are made by hand, in the list. To start with some, name them in `mods/space-folders/config.js` before the first run, with a test that says which open spaces go in:

```js
export const SEED = [
  { name: "Work", takes: (space) => /^acme-/i.test(space.name ?? "") },
  { name: "Personal", takes: (space) => /[\\/]personal[\\/]/i.test(space.folder ?? "") },
];
```

`SEED` is used once, as long as no folder exists yet. After that the list is yours.

The rebase and clean-up tasks go to an agent in that space that hasn't been asked anything yet, or else to a new tab. That tab starts the agent you start most from Herdr's menus. To pick one:

```js
export const ARGV = ["claude"];
```

When many spaces share a name prefix, their avatars all show the same letter. Name the prefixes to skip, and `acme-web` shows W:

```js
export const AVATAR_PREFIXES = ["acme-", "contoso-"];
```

## Good to know

- Folders are for the spaces of this computer. Spaces on other machines keep Herdr's own grouping.
- The folders and what is in them are kept in Herdr's shared state (`spaces.folders` in `shared.json`), not in a file of the mod. Which folders are folded is kept per window.
- Spaces are reordered so that the spaces of a folder sit together.
- Pulling only fast-forwards: it never makes a merge commit, and git refuses when it would overwrite your uncommitted changes. A space with a working agent is not pulled. Failures show as a notification.
- The agent starts on its task at once. The tasks never push.
- Pushing always asks first. On the repository's default branch the question says so, since the commits land there without a pull request. A push runs `git push`, a publish `git push -u origin HEAD`, both with your own git setup, so hooks and password prompts work as in a terminal.
- The background fetch asks for no passwords (`credential.interactive=never`). A repository that needs one just doesn't update until you fetch it yourself.

`RECIPE.md` has the full description for an agent that builds or changes the mod.
