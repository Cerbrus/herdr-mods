# Agent Cards

The Agents list of the Herdr sidebar, with every agent as a card: a robot of its own, how full its context is, how long it has been in its current state, and what that state is.

![Agent Cards](preview.png)

*As it looks in the [Borderless Layout](../borderless): see [below](#in-the-borderless-layout).*

## What you get

- **A robot per agent.** The same space and tab always get the same robot, so you learn to find an agent by its face. It bobs while the agent works, shakes in bursts when the agent needs you and dims while it is idle. An agent waiting on background work it started stands still at full brightness.
- **A context bar.** Green when there is room, through yellow to red as the context fills up, with the percentage next to it.
- **A timer.** How long ago the agent's status last changed: `14m` working, `5m` waiting for you, `2h` idle. It survives a restart of Herdr.
- **Groups by urgency.** Needs you, Done, Working, Waiting and Idle. Waiting is a Claude Code agent back at its prompt while shells, watchers, background agents or scheduled wakeups it started still run: Herdr calls it idle, or working while Claude Code reports "2 shells still running", and the list shows a clock and what it waits on (`1 shell · 1 watcher`; hover for what each one is). A waiting agent is never put to sleep or moved to Inactive.
- **Sleeping agents.** Outside the Borderless Layout, an agent idle for more than 16 hours moves to a folded Inactive group at the bottom, where its robot lies in bed with Z's rising from its head. Pinned agents and the one you are looking at stay awake.
- **Robots on the narrow rail too.** With the sidebar folded each agent is its robot, smaller, with its status in the corner and its context bar under it.

Sorting, pinning and sub-agents work as in Herdr's own Agents list.

## In the Borderless Layout

The [Borderless Layout](../borderless) turns on two more things, and drops the list's header (the "Agents" line with the sort button):

- **A New agent button** across the top of the list, with its key (`ctrl-n`). It opens the [Project Picker](../project-picker) to choose the folder: see there. Without the Project Picker installed the button doesn't show.
- **Idle agents are put to sleep to save memory.** A Claude Code agent that has been idle for an hour, out of sight, is closed: its pane goes, or its tab when it was alone there, and a space left with nothing in it closes too. It moves to an **Asleep** group at the bottom of the list, robot in bed. Click it and the conversation comes back (`claude --resume`) in a new tab of its space, or in a new space in the same [Space Folders](../space-folders) folder. Right-click a sleeping agent to Restore it, copy its session id, or Stop tracking it. Right-click a Claude Code agent to put it to sleep now. The group shows the ten most recent; a "more" row under them shows the rest. Asleep agents are forgotten after 30 days.

  Pinned agents, agents in the tab you are looking at and agents with a sub-agent at work are never put to sleep, and looking at an agent starts its hour again. Sleeping needs the session file of the status line script (see [Good to know](#good-to-know)): an agent without one stays awake.

To get this in your own layout, give the block the same props as the Borderless Layout: `"content": { "mod": "agent-cards", "props": { "start": true, "sleepAfter": 60 } }`. `sleepAfter` is in minutes.

## Install

Ask your agent in Herdr:

```text
Read ~/.config/herdr-app/AGENTS.md, then add this mod: https://github.com/Cerbrus/herdr-mods/tree/master/agent-cards
```

The agent asks which avatar style you want before it installs: see [Pick your own avatars](#pick-your-own-avatars).

Or with PowerShell, from a clone of this repository: `.\Install.ps1 agent-cards`. Add `-Layout` to get the [Borderless Layout](../borderless) with it.

## Pick your own avatars

The avatars come from [DiceBear](https://www.dicebear.com). The mod knows six of its styles, each fitted to the bed of a sleeping agent:

![The six avatar styles, awake and asleep](styles.png)

Set the one you want in `mods/agent-cards/config.js`, or tell your agent which one when you ask for the mod:

```js
export const STYLE = "pixel-art";
```

| Style | `STYLE` |
|---|---|
| [Voxel Bot](https://www.dicebear.com/styles/voxel-bot/) | `voxel-bot`, the default |
| [Voxel Art](https://www.dicebear.com/styles/voxel-art/) | `voxel-art` |
| [Personas](https://www.dicebear.com/styles/personas/) | `personas` |
| [Pixel Art](https://www.dicebear.com/styles/pixel-art/) | `pixel-art` |
| [Toon Head](https://www.dicebear.com/styles/toon-head/) | `toon-head` |
| [Avataaars](https://www.dicebear.com/styles/avataaars/) | `avataaars` |

Every style has options of its own: colours, hair, eyes, mouth, accessories. Try them in the [playground](https://www.dicebear.com/playground/) and put the ones you want in `OPTIONS`, written as in the URL the playground shows:

```js
export const OPTIONS = "hairColor=6a4e35,cb682f";
```

Saving the file applies it at once; the avatars of the new style are fetched as they are shown. DiceBear has [more styles](https://www.dicebear.com/styles/) than these six. Your agent can add one: it needs a line in `avatars.js` that says how the figure fits the bed.

## Keys

| Key | Does |
|---|---|
| `alt-a` | Shows the highest agent in the list that waits for you (needs you, or done), skipping idle and working ones, pinned ones included |
| `ctrl-n` | In the Borderless Layout: opens the New agent picker. Terminal programs no longer get `ctrl-n` there |

## Good to know

- **The context bar needs a status line script.** The mod reads `data/claude-statusline/<terminal id>.json` in Herdr's folder (`~/.config/herdr-app`), a file with `{"pct": 34}` in it. Claude Code can write it from its status line; [this script](https://github.com/Cerbrus/utilities/tree/master/claude-statusline) does. Without it the bar stays empty and everything else works.
- **Sleeping needs the session hook that comes with that script.** `herdr-session.ps1`, a Claude Code `SessionStart` and `SessionEnd` hook, writes `<terminal id>.session.json` next to it with the conversation's id and folder (`{"session_id": "…", "cwd": "C:\\…"}`). It removes the file again when Claude Code exits normally. Without that file an agent is never put to sleep, as it could not be restored.
- **Waiting needs the same hook on `Stop` and `Interrupt`.** At the end of each turn it writes the background work still running to `<terminal id>.tasks.json` (`{"tasks": [{"type": "shell", "description": "…"}], "crons": 0}`), and removes it when nothing runs, at the start and at the end of a session. Without it such agents show as Idle. Work that ends without waking Claude keeps showing until that agent's next turn ends.
- **Sleeping closes the agent's pane.** Claude Code keeps the conversation on disk as it goes, so nothing is lost, but whatever else ran in that pane ends with it.
- **It reaches the network once per robot.** Avatars come from [DiceBear](https://www.dicebear.com) (`api.dicebear.com`). Only a hash of the space and tab name is sent, as the seed. The picture is kept in `data/agent-cards/avatars` and never fetched again.
- **Avatars follow names.** Rename a space or tab and its agent gets a new avatar. Two agents in one tab share one.
- **The bobbing needs Windows animations.** With "Animation effects" off (Settings > Accessibility > Visual effects) the robots stand still.
- Other mods can read when each agent last changed status: it is `agents.changed` in the shared state. [Timed Tabs](../timed-tabs) uses it.

`RECIPE.md` has the full description for an agent that builds or changes the mod.
