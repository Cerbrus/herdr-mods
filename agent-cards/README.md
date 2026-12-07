# Agent Cards

The Agents list of the Herdr sidebar, with every agent as a card: a robot of its own, how full its context is, how long it has been in its current state, and what that state is.

![Agent Cards](preview.png)

## What you get

- **A robot per agent.** The same space and tab always get the same robot, so you learn to find an agent by its face. It bobs while the agent works, shakes in bursts when the agent needs you and dims while it is idle.
- **A context bar.** Green when there is room, through yellow to red as the context fills up, with the percentage next to it.
- **A timer.** How long ago the agent's status last changed: `14m` working, `5m` waiting for you, `2h` idle. It survives a restart of Herdr.
- **Groups by urgency.** Needs you, Working and Idle, as in the shipped list.
- **Sleeping agents.** An agent idle for more than 16 hours moves to a folded Inactive group at the bottom, where its robot lies in bed with Z's rising from its head. Pinned agents and the one you are looking at stay awake.

- **Robots on the narrow rail too.** With the sidebar folded each agent is its robot, smaller, with its status in the corner and its context bar under it.

Sorting, pinning and sub-agents work as in Herdr's own Agents list.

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

## Good to know

- **The context bar needs a status line script.** The mod reads `data/claude-statusline/<terminal id>.json` in Herdr's folder (`~/.config/herdr-app`), a file with `{"pct": 34}` in it. Claude Code can write it from its status line; [this script](https://github.com/Cerbrus/utilities/tree/master/claude-statusline) does. Without it the bar stays empty and everything else works.
- **It reaches the network once per robot.** Avatars come from [DiceBear](https://www.dicebear.com) (`api.dicebear.com`). Only a hash of the space and tab name is sent, as the seed. The picture is kept in `data/agent-cards/avatars` and never fetched again.
- **Avatars follow names.** Rename a space or tab and its agent gets a new avatar. Two agents in one tab share one.
- **The bobbing needs Windows animations.** With "Animation effects" off (Settings > Accessibility > Visual effects) the robots stand still.
- Other mods can read when each agent last changed status: it is `agents.changed` in the shared state. [Timed Tabs](../timed-tabs) uses it.

`RECIPE.md` has the full description for an agent that builds or changes the mod.
