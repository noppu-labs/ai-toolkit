// The diff options match pr-size.sh, so both scripts count the same lines.
const DIFF = [
  "diff",
  "--numstat",
  "-z",
  "-M",
  "--no-color",
  "--no-ext-diff",
  "--no-textconv",
];

// pr-size.sh leaves these out of its count with the pathspecs `:!*<suffix>`.
const UNCOUNTED_SUFFIXES = [
  ".lock",
  "package-lock.json",
  "npm-shrinkwrap.json",
  "pnpm-lock.yaml",
  "go.sum",
];

function isCounted(path) {
  return !UNCOUNTED_SUFFIXES.some((suffix) => path.endsWith(suffix));
}

// numstat prints `-` for a binary file, which counts no lines.
function countLines(added, deleted, path) {
  if (!isCounted(path)) {
    return 0;
  }

  return (
    (Number.parseInt(added, 10) || 0) + (Number.parseInt(deleted, 10) || 0)
  );
}

// With -z a record is `added TAB deleted TAB path NUL`, and a rename is
// `added TAB deleted TAB NUL old NUL new NUL`. Paths are never quoted.
function parseNumstat(output) {
  const fields = output.split("\0");
  const changes = [];

  for (let index = 0; index < fields.length - 1; index++) {
    const [added, deleted, ...rest] = fields[index].split("\t");
    const path = rest.join("\t");
    const renamed = path === "";
    const paths = renamed ? [fields[index + 1], fields[index + 2]] : [path];

    if (renamed) {
      index += 2;
    }

    changes.push({
      path: paths.at(-1),
      paths,
      lines: countLines(added, deleted, paths.at(-1)),
    });
  }

  return changes;
}

// Every file that differs between the two commits, as { path, paths, lines }:
// `path` is where the file is at the head, and `paths` adds the old path of a
// rename.
export function readChanges(git, base, head) {
  return parseNumstat(git.text([...DIFF, base, head]));
}
