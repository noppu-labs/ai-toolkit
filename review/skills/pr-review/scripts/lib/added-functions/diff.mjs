// Reads the lines a patch adds, per file, from `git diff -U0` output.

const HUNK = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/;
const ESCAPES = new Map([
  ["a", 7],
  ["b", 8],
  ["f", 12],
  ["n", 10],
  ["r", 13],
  ["t", 9],
  ["v", 11],
  ["\\", 92],
  ['"', 34],
]);

// Git quotes a path that holds a control character, a quote or a backslash as
// "..." with C escapes and three-digit octal bytes.
function unquotePath(quoted) {
  const bytes = [];
  let index = 1;

  while (index < quoted.length && quoted[index] !== '"') {
    const char = String.fromCodePoint(quoted.codePointAt(index));

    if (char !== "\\") {
      bytes.push(...Buffer.from(char));
      index += char.length;
      continue;
    }

    const octal = /^[0-7]{3}/.exec(quoted.slice(index + 1, index + 4));

    if (octal === null) {
      bytes.push(ESCAPES.get(quoted[index + 1]) ?? 92);
      index += 2;
    } else {
      bytes.push(Number.parseInt(octal[0], 8));
      index += 4;
    }
  }

  return Buffer.from(bytes).toString("utf8");
}

// The path after `+++ `: `/dev/null` for a deleted file, a "b/..." path that
// may be quoted, or an unquoted path that git ends with a tab when it holds a
// space.
function readHeaderPath(raw) {
  if (raw === "/dev/null") {
    return null;
  }

  let path = raw;

  if (raw.startsWith('"')) {
    path = unquotePath(raw);
  } else if (raw.includes("\t")) {
    path = raw.slice(0, raw.indexOf("\t"));
  }

  return path.startsWith("b/") ? path.slice(2) : null;
}

function readCount(text) {
  return text === undefined ? 1 : Number(text);
}

function addLine(state, raw, files) {
  if (state.path === null) {
    return;
  }

  const entry = files.get(state.path) ?? [];

  entry.push({ line: state.newLine, text: raw.slice(1).replace(/\r$/, "") });
  files.set(state.path, entry);
}

// A line inside a hunk: a removal, an addition, a context line (git prints one
// when a config asks for inter-hunk or default context), or a "\ No newline"
// note. The hunk ends when the counts in its `@@` header reach zero.
function readHunkLine(state, raw, files) {
  if (raw.startsWith("-")) {
    state.oldLeft -= 1;
  } else if (raw.startsWith("+")) {
    state.newLeft -= 1;
    addLine(state, raw, files);
    state.newLine += 1;
  } else if (raw.startsWith(" ") || raw === "") {
    state.oldLeft -= 1;
    state.newLeft -= 1;
    state.newLine += 1;
  }
}

function readHeaderLine(state, raw) {
  const hunk = HUNK.exec(raw);

  if (raw.startsWith("diff --git ")) {
    state.path = null;
  } else if (raw.startsWith("+++ ")) {
    state.path = readHeaderPath(raw.slice(4));
  } else if (hunk !== null) {
    state.oldLeft = readCount(hunk[1]);
    state.newLine = Number(hunk[2]);
    state.newLeft = readCount(hunk[3]);
  }
}

// One entry per file that has added lines, in patch order:
// { path, added: [{ line, text }] }, with `line` the 1-based line in the head.
/** @typedef {{ line: number, text: string }} AddedLine */
/** @typedef {{ path: string, added: AddedLine[] }} AddedFile */
/**
 * @param {string} patch
 * @returns {AddedFile[]}
 */
export function readAddedLines(patch) {
  const files = new Map();
  const state = { path: null, oldLeft: 0, newLeft: 0, newLine: 0 };

  for (const raw of patch.split("\n")) {
    if (state.oldLeft > 0 || state.newLeft > 0) {
      readHunkLine(state, raw, files);
    } else {
      readHeaderLine(state, raw);
    }
  }

  return [...files].map(([path, added]) => ({ path, added }));
}
