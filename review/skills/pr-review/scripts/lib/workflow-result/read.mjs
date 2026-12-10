import { lstatSync, readFileSync } from "node:fs";
import { refuse } from "./refusal.mjs";

function statOutputFile(outputFile) {
  try {
    return lstatSync(outputFile);
  } catch (error) {
    return refuse("unreadable", `cannot read ${outputFile}: ${error.message}`);
  }
}

function loadText(outputFile) {
  const stats = statOutputFile(outputFile);

  if (stats.isSymbolicLink()) {
    refuse("symlink", `${outputFile} is a symbolic link`);
  }

  if (!stats.isFile()) {
    refuse("not-a-file", `${outputFile} is not a regular file`);
  }

  try {
    return readFileSync(outputFile, "utf8");
  } catch (error) {
    return refuse("unreadable", `cannot read ${outputFile}: ${error.message}`);
  }
}

function parseJson(text, outputFile) {
  try {
    return JSON.parse(text);
  } catch (error) {
    return refuse("not-json", `${outputFile} is not JSON: ${error.message}`);
  }
}

// The report, counts and record a workflow returned, from the task output file
// the harness wrote it to.
export function readResult(outputFile) {
  const { result } = parseJson(loadText(outputFile), outputFile) ?? {};

  if (
    result === null ||
    typeof result !== "object" ||
    typeof result.report !== "string"
  ) {
    refuse("no-report", `${outputFile} holds no result.report string`);
  }

  const hasRecord = result.record !== null && result.record !== undefined;
  const usable =
    typeof result.record === "object" && !Array.isArray(result.record);

  return {
    report: result.report,
    counts: result.counts ?? null,
    record: hasRecord && usable ? result.record : null,
    warnings:
      hasRecord && !usable
        ? ["the workflow returned a record that is not an object"]
        : [],
  };
}
