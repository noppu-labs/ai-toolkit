import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseSchema, validate } from "./json-schema.ts";

const schemaPath: string = join(
  import.meta.dirname,
  "..",
  "review",
  "skills",
  "pr-review",
  "references",
  "run-record.schema.json",
);

export function validateRecord(record: unknown): string[] {
  const schema = parseSchema(JSON.parse(readFileSync(schemaPath, "utf8")));

  return validate(schema, record);
}
