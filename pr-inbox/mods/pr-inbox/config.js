// Yours to edit: Install.ps1 never overwrites this file once it exists.

// The GitHub organisation or user whose pull requests are listed, as in
// "Baseflow". Empty: every open pull request you wrote or are asked to review.
export const OWNER = "";

// Which repositories count, by name; what matches is also cut from the label
// of a row. null: all of them.
//   /^(asito|mtp)-/
export const REPOS = null;

// Where a repository's folder is looked for when its space is not open yet.
//   ["C:\\DEV"]
export const ROOTS = [];

// What the agent icon in front of a row starts.
export const ARGV = ["claude"];

// Names shown for people, by GitHub login, where the first word of their
// profile name is not what you call them.
//   { "ann-acme": "Ann" }
export const NAMES = {};
