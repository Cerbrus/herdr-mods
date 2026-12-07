// Yours to edit: Install.ps1 never overwrites this file once it exists.

// The folders the list starts with the first time it runs, and which open
// spaces go into each. Later changes are made in the list itself.
//   { name: "Work", takes: (space) => /^acme-/i.test(space.name ?? "") },
//   { name: "Personal", takes: (space) => /[\\/]personal[\\/]/i.test(space.folder ?? "") },
export const SEED = [];

// Name prefixes the avatar letter skips, so "acme-web" shows W. Matched without
// regard to case; a name that is only the prefix keeps its own first letter.
//   export const AVATAR_PREFIXES = ["acme-", "contoso-"];
export const AVATAR_PREFIXES = [];

// The agent a new tab starts when a git marker hands it a task (rebase, clean
// up). Without it, the agent you start most from Herdr's menus.
//   export const ARGV = ["claude"];
