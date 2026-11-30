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

// pr-size.sh leaves these out of its count with the same pathspecs.
const COUNTED = [
  "--",
  ".",
  ":!*.lock",
  ":!*package-lock.json",
  ":!*npm-shrinkwrap.json",
  ":!*pnpm-lock.yaml",
  ":!*go.sum",
];

// numstat prints `-` for a binary file, which counts no lines.
function countLines(added, deleted) {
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
      lines: countLines(added, deleted),
    });
  }

  return changes;
}

// Every file that differs between the two commits, as { path, paths, lines }:
// `path` is where the file is at the head, and `paths` adds the old path of a
// rename. The lines come from a second diff limited as pr-size.sh limits its
// own, because git pairs renames after it has applied the pathspecs: a file
// renamed to a lockfile name counts there as deleted.
export function readChanges(git, base, head) {
  const counted = new Map(
    parseNumstat(git.text([...DIFF, base, head, ...COUNTED])).map((change) => [
      change.path,
      change.lines,
    ]),
  );

  return parseNumstat(git.text([...DIFF, base, head])).map((change) => ({
    ...change,
    lines: change.paths.reduce(
      (sum, path) => sum + (counted.get(path) ?? 0),
      0,
    ),
  }));
}
