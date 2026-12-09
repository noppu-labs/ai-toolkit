import { readFileSync } from "node:fs";

const SECTION = "## Not available in this run";
const SENTINEL = "Every stage had everything it needed.";
const NAMES_LISTED = 20;

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isLineNumber(line) {
  return (
    (typeof line === "number" ||
      (typeof line === "string" && line.trim() !== "")) &&
    Number.isInteger(Number(line))
  );
}

function isLocated(item) {
  return (
    isObject(item) &&
    typeof item.path === "string" &&
    typeof item.name === "string" &&
    isLineNumber(item.line)
  );
}

function isSame(candidate, ruling) {
  return (
    ruling.path === candidate.path &&
    ruling.name === candidate.name &&
    Number(ruling.line) === Number(candidate.line)
  );
}

function pickLocation({ path, line, name }) {
  return { path, line: Number(line), name };
}

// What the naming object holds once the rulings are compared with the list of
// functions the diff adds; the rulings themselves are not part of it.
export function makeNamingCheck(candidates, rulings, anchors) {
  const found = candidates.filter(isLocated);
  const given = rulings.filter(isLocated);
  const ruledOn = found.map((candidate) =>
    given.filter((ruling) => isSame(candidate, ruling)),
  );
  const unsure = given.filter((ruling) => ruling.verdict === "unsure");
  const flagged = found.filter((_, index) =>
    ruledOn[index].some((ruling) => ruling.verdict === "flagged"),
  );

  return {
    candidates: found.length,
    ruled: ruledOn.filter((matching) => matching.length > 0).length,
    flagged: flagged.length,
    unruled: found
      .filter((_, index) => ruledOn[index].length === 0)
      .map(pickLocation),
    flaggedWithoutFinding: flagged
      .filter(
        (candidate) =>
          !anchors.includes(`${candidate.path}:${Number(candidate.line)}`),
      )
      .map(pickLocation),
    unsure: unsure.map(pickLocation),
    crossChecked: true,
    attested: "script",
  };
}

// How many rulings sit at no candidate's location.
function countStrayRulings(candidates, rulings) {
  const found = candidates.filter(isLocated);

  return rulings
    .filter(isLocated)
    .filter((ruling) => !found.some((item) => isSame(item, ruling))).length;
}

// The candidate list a file holds, or the reason it cannot be used.
export function loadCandidates(path) {
  let value = null;

  try {
    value = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    return { reason: `cannot read candidates ${path}: ${error.message}` };
  }

  if (!isObject(value) || !Array.isArray(value.candidates)) {
    return { reason: `${path} holds no candidates array` };
  }

  return { candidates: value.candidates };
}

// The requests the --candidates values make, and a warning for each value
// that is skipped: read must still give the report back.
export function parseCandidatesFlags(values, record) {
  const requests = [];
  const warnings = [];

  for (const text of values) {
    const match = /^([1-9][0-9]*)=(.+)$/.exec(text);

    if (match === null) {
      warnings.push(`--candidates ${text}: not <pr>=<file>`);
      continue;
    }

    const number = Number(match[1]);

    if (!record.prs.some((pr) => pr?.number === number)) {
      warnings.push(
        `--candidates names PR ${number}, which the record does not hold`,
      );
    } else if (requests.some((request) => request.number === number)) {
      warnings.push(
        `--candidates names PR ${number} twice; the first file is used`,
      );
    } else {
      requests.push({ number, path: match[2] });
    }
  }

  return { requests, warnings };
}

function anchorsOf(pr) {
  const stage = (pr.stages ?? []).find((item) => item?.key === "correctness");

  return Array.isArray(stage?.anchors) ? stage.anchors : [];
}

// The PR's roll-up note, treated like the report line it repeats: replaced
// by the line naming what went unruled, or dropped when everything was ruled.
function withUnruledNote(pr) {
  if (!Array.isArray(pr.notes)) {
    return pr;
  }

  return {
    ...pr,
    notes: replaceLine(
      pr.notes,
      rollupPrefix(pr.number),
      pr.naming.unruled.length > 0 ? describeUnruled(pr) : null,
    ),
  };
}

function crossCheckPr(pr, path) {
  if (!isObject(pr.naming)) {
    return {
      pr,
      warning: `PR ${pr.number}: --candidates was given, but the workflow ran without a list`,
    };
  }

  const loaded = loadCandidates(path);

  if (loaded.reason !== undefined) {
    return {
      pr: {
        ...pr,
        naming: { ...pr.naming, crossChecked: false, reason: loaded.reason },
      },
      warning: `PR ${pr.number}: candidates file not read: ${loaded.reason}`,
    };
  }

  const rulings = Array.isArray(pr.naming.rulings) ? pr.naming.rulings : [];
  const check = makeNamingCheck(loaded.candidates, rulings, anchorsOf(pr));
  const stray = countStrayRulings(loaded.candidates, rulings);

  return {
    pr: withOpenNote(withUnruledNote({ ...pr, naming: { rulings, ...check } })),
    warning:
      stray > 0
        ? `PR ${pr.number}: ${stray} naming ${stray === 1 ? "ruling matches" : "rulings match"} no candidate in the list`
        : null,
  };
}

// The record with each named PR's naming object compared with its candidates,
// and a warning for each candidates file that could not be read.
export function crossCheckRecord(record, requests) {
  const warnings = [];
  const prs = record.prs.map((pr) => {
    const request = requests.find((item) => item.number === pr?.number);

    if (request === undefined) {
      return pr;
    }

    const checked = crossCheckPr(pr, request.path);

    if (checked.warning !== null) {
      warnings.push(checked.warning);
    }

    return checked.pr;
  });

  return { record: { ...record, prs }, warnings };
}

function listNames(items) {
  const listed = items.slice(0, NAMES_LISTED).map((item) => item.name);
  const more = items.length - listed.length;

  return more > 0
    ? `${listed.join(", ")}, and ${more} more`
    : listed.join(", ");
}

// The naming doubts a reader would miss: a flagged function no finding
// covers, and every function the stage was unsure about.
function describeOpen(pr) {
  const { flaggedWithoutFinding, unsure } = pr.naming;
  const parts = [
    ...(flaggedWithoutFinding.length > 0
      ? [`flagged ${listNames(flaggedWithoutFinding)} with no finding`]
      : []),
    ...(unsure.length > 0 ? [`unsure: ${listNames(unsure)}`] : []),
  ];

  return parts.length > 0
    ? `${openPrefix(pr.number)}${parts.join("; ")}`
    : null;
}

function openPrefix(number) {
  return `PR ${number}: naming check left open: `;
}

function withOpenNote(pr) {
  if (!Array.isArray(pr.notes)) {
    return pr;
  }

  return {
    ...pr,
    notes: replaceLine(pr.notes, openPrefix(pr.number), describeOpen(pr)),
  };
}

function describeUnruled(pr) {
  const { candidates, ruled, unruled } = pr.naming;
  const names = listNames(unruled);

  return `PR ${pr.number}: naming check ruled on ${ruled} of ${candidates} added functions; not ruled: ${names}`;
}

function rollupPrefix(number) {
  return `PR ${number}: naming check returned `;
}

function replaceLine(body, prefix, replacement) {
  const at = body.findIndex((line) => line.startsWith(prefix));

  if (at === -1) {
    return replacement === null ? body : [...body, replacement];
  }

  return replacement === null
    ? body.filter((_, index) => index !== at)
    : body.map((line, index) => (index === at ? replacement : line));
}

// The report with each cross-checked PR's roll-up line swapped for the line
// naming what went unruled, or dropped when everything was ruled, and the
// line naming what stays open added. Only the section's own lines change.
export function amendReport(report, record, requests) {
  const checked = requests
    .map(({ number }) => record.prs.find((item) => item?.number === number))
    .filter((pr) => pr?.naming?.crossChecked === true);
  const lines = report.split("\n");
  const heading = lines.lastIndexOf(SECTION);

  if (heading === -1 || checked.length === 0) {
    return report;
  }

  const after = lines.slice(heading + 1);
  const end = after.findIndex((line) => line.startsWith("## "));
  const section = end === -1 ? after : after.slice(0, end);
  const following = end === -1 ? [] : after.slice(end);
  const tailAt = section.findLastIndex((line) => line !== "") + 1;
  let body = section.slice(0, tailAt).filter((line) => line !== SENTINEL);

  for (const pr of checked) {
    body = replaceLine(
      body,
      `- ${rollupPrefix(pr.number)}`,
      pr.naming.unruled.length > 0 ? `- ${describeUnruled(pr)}` : null,
    );
    body = replaceLine(
      body,
      `- ${openPrefix(pr.number)}`,
      withDash(describeOpen(pr)),
    );
  }

  return [
    ...lines.slice(0, heading + 1),
    ...(body.some((line) => line !== "") ? body : [SENTINEL]),
    ...section.slice(tailAt),
    ...following,
  ].join("\n");
}

function withDash(line) {
  return line === null ? null : `- ${line}`;
}
