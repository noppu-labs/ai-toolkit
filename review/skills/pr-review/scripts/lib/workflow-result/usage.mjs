export const USAGE = [
  "usage:",
  "  workflow-result.mjs read <output-file> --dir <dir> [--record <path>] [--keep] [--candidates <pr>=<file>]...",
  "  workflow-result.mjs amend <record> first-pass <pr> <pass> <level> <status> [--chunks <n>]",
  "  workflow-result.mjs amend <record> stage <pr> <key>",
  "  workflow-result.mjs amend <record> note <pr> <text>   (a lone - reads the note from standard input)",
  "  workflow-result.mjs by-hand --record <path> [--transport notification] --pr <number>:<headSha> [--pr ...]",
].join("\n");
