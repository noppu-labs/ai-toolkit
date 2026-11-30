import { posix } from "node:path";
import { sortBy } from "../sort.mjs";

// A change over SPLIT_OVER lines is reviewed in chunks of about CHUNK_BUDGET
// lines at most. A review costs about the same whatever the size of its diff,
// so the budget is the cutoff, which keeps the chunks few. In the one run
// measured, on 3,500 lines, a single review and two reviews of its halves
// found the same two seeded defects, and the halves cost over twice as much.
export const SPLIT_OVER = 4000;
export const CHUNK_BUDGET = SPLIT_OVER;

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
function pickCuts(cuts, total, budget) {
  const count = Math.ceil(total / budget);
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

// `files` is every changed file as { path, lines }. Returns the chunks in
// review order, each { lines, files }, or none when the change is not over the
// cutoff. Whole files only: a file larger than the budget is a chunk by itself.
export function planChunks(
  files,
  { splitOver = SPLIT_OVER, budget = CHUNK_BUDGET } = {},
) {
  const total = files.reduce((sum, file) => sum + file.lines, 0);

  if (total <= splitOver) {
    return [];
  }

  const ordered = sortBy(files, "path");
  const cuts = pickCuts(listCuts(ordered, total), total, budget);
  const edges = [0, ...cuts.map((cut) => cut.index), ordered.length];

  return edges
    .slice(1)
    .map((edge, index) => makeChunk(ordered.slice(edges[index], edge)));
}
