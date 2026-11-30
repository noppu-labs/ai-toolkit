import { posix } from "node:path";
import { sortBy } from "../sort.mjs";

// A change over SPLIT_OVER lines is reviewed in chunks of about CHUNK_BUDGET
// lines. Each chunk costs a whole review, so the budget is the cutoff and the
// chunks stay few. See review/README.md, "Large pull requests".
export const SPLIT_OVER = 4000;
export const CHUNK_BUDGET = SPLIT_OVER;

// Past this many chunks the chunks grow instead, so a huge change cannot start
// reviews without limit.
export const MAX_CHUNKS = 4;

// A chunk under this share of the target is not worth a review of its own.
const SCRAP_SHARE = 0.25;

// A cut between two directories is taken when it lies this close to the even
// cut, as a share of the target chunk size.
const DIRECTORY_REACH = 0.25;

// Every place the ordered files can be cut without leaving a side with no lines.
function listCuts(files, total) {
  const cuts = [];
  let before = 0;

  for (let index = 1; index < files.length; index++) {
    before += files[index - 1].lines;

    if (before > 0 && before < total) {
      cuts.push({
        index,
        before,
        betweenDirectories:
          posix.dirname(files[index - 1].path) !==
          posix.dirname(files[index].path),
      });
    }
  }

  return cuts;
}

function nearest(cuts, goal) {
  let best = null;

  for (const cut of cuts) {
    const distance = Math.abs(cut.before - goal);

    if (best === null || distance < best.distance) {
      best = { cut, distance };
    }
  }

  return best;
}

function pickCut(cuts, goal, target) {
  const directory = nearest(
    cuts.filter((cut) => cut.betweenDirectories),
    goal,
  );

  if (directory !== null && directory.distance <= target * DIRECTORY_REACH) {
    return directory.cut;
  }

  return nearest(cuts, goal)?.cut ?? null;
}

// Two goals can land on cuts with the same line count before them, which would
// leave a chunk with no lines between them, so one cut is kept per line count.
function pickCuts(cuts, total, count) {
  const target = total / count;
  const picked = new Map();

  for (let step = 1; step < count; step++) {
    const cut = pickCut(cuts, step * target, target);

    if (cut !== null) {
      const held = picked.get(cut.before);

      picked.set(cut.before, held && held.index > cut.index ? held : cut);
    }
  }

  return sortBy([...picked.values()], "index");
}

function makeChunk(files) {
  return {
    lines: files.reduce((sum, file) => sum + file.lines, 0),
    files: files.map((file) => file.path),
  };
}

function joinChunks(first, second) {
  return {
    lines: first.lines + second.lines,
    files: [...first.files, ...second.files],
  };
}

// Folds the smallest chunk into the smaller chunk beside it, for as long as
// the smallest is a scrap.
function foldScraps(chunks, floor) {
  let rest = chunks;

  while (rest.length > 1) {
    const sizes = rest.map((chunk) => chunk.lines);
    const at = sizes.indexOf(Math.min(...sizes));

    if (sizes[at] >= floor) {
      break;
    }

    const before = sizes[at - 1] ?? Number.POSITIVE_INFINITY;
    const after = sizes[at + 1] ?? Number.POSITIVE_INFINITY;
    const left = before <= after ? at - 1 : at;

    rest = [
      ...rest.slice(0, left),
      joinChunks(rest[left], rest[left + 1]),
      ...rest.slice(left + 2),
    ];
  }

  return rest;
}

// `files` is every changed file as { path, lines }. Returns the chunks in
// review order, each { lines, files }, or none when the change is not over the
// cutoff. Whole files only, so a file larger than the budget makes its chunk
// larger than the budget.
export function planChunks(
  files,
  {
    splitOver = SPLIT_OVER,
    budget = CHUNK_BUDGET,
    maxChunks = MAX_CHUNKS,
  } = {},
) {
  const total = files.reduce((sum, file) => sum + file.lines, 0);

  if (total <= splitOver) {
    return [];
  }

  const ordered = sortBy(files, "path");
  const count = Math.min(Math.ceil(total / budget), maxChunks);
  const cuts = pickCuts(listCuts(ordered, total), total, count);
  const edges = [0, ...cuts.map((cut) => cut.index), ordered.length];
  const chunks = edges
    .slice(1)
    .map((edge, index) => makeChunk(ordered.slice(edges[index], edge)));

  return foldScraps(chunks, (total / count) * SCRAP_SHARE);
}
