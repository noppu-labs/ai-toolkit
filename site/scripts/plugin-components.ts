/**
 * Reads what an in-repo plugin ships besides skills: workflows, hooks, agents,
 * commands and rules. Fails loudly, naming the file, so a malformed component
 * breaks the build instead of vanishing from the page.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "@babel/parser";
import type {
  AgentEntry,
  CommandEntry,
  HookEntry,
  PluginInside,
  RuleEntry,
  WorkflowEntry,
} from "../src/catalog-types.ts";
import { firstSentence } from "../src/lib/first-sentence.ts";
import { parseFrontmatter } from "./frontmatter.ts";

function listFiles(dir: string, extension: string): string[] {
  if (!existsSync(dir)) {
    return [];
  }

  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(extension))
    .map((entry) => entry.name)
    .sort();
}

function byName<T extends { name: string }>(items: T[]): T[] {
  return items.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Agent frontmatter quotes its values and `parseFrontmatter` does not unquote, so strip the quotes here. */
function unquote(value: string): string {
  if (value.length < 2 || !value.startsWith('"') || !value.endsWith('"')) {
    return value;
  }

  try {
    const parsed: unknown = JSON.parse(value);

    return typeof parsed === "string" ? parsed : value.slice(1, -1);
  } catch {
    return value.slice(1, -1);
  }
}

function requireField(
  fields: Record<string, string>,
  key: string,
  relPath: string,
): string {
  const value = unquote(fields[key] ?? "");

  if (value === "") {
    throw new Error(
      `${relPath}: frontmatter "${key}": expected a non-empty string`,
    );
  }

  return value;
}

function literalText(node: unknown): string | null {
  if (!isRecord(node)) {
    return null;
  }

  if (node.type === "StringLiteral" && typeof node.value === "string") {
    return node.value;
  }

  if (
    node.type === "TemplateLiteral" &&
    Array.isArray(node.expressions) &&
    node.expressions.length === 0 &&
    Array.isArray(node.quasis)
  ) {
    const cooked: unknown = isRecord(node.quasis[0])
      ? (node.quasis[0].value as Record<string, unknown> | undefined)?.cooked
      : undefined;

    return typeof cooked === "string" ? cooked : null;
  }

  return null;
}

function isMetaDeclaration(declaration: unknown): boolean {
  return (
    isRecord(declaration) &&
    isRecord(declaration.id) &&
    declaration.id.name === "meta" &&
    isRecord(declaration.init) &&
    declaration.init.type === "ObjectExpression"
  );
}

function exportedDeclarations(statement: unknown): unknown[] {
  if (
    !isRecord(statement) ||
    statement.type !== "ExportNamedDeclaration" ||
    !isRecord(statement.declaration) ||
    !Array.isArray(statement.declaration.declarations)
  ) {
    return [];
  }

  return statement.declaration.declarations;
}

function findMetaObject(body: unknown[]): Record<string, unknown> | null {
  const declaration = body
    .flatMap(exportedDeclarations)
    .find(isMetaDeclaration) as { init: Record<string, unknown> } | undefined;

  return declaration?.init ?? null;
}

function metaField(
  meta: Record<string, unknown>,
  field: string,
  relPath: string,
): string {
  for (const property of meta.properties as unknown[]) {
    if (
      isRecord(property) &&
      property.type === "ObjectProperty" &&
      property.computed !== true &&
      isRecord(property.key) &&
      (property.key.name === field || property.key.value === field)
    ) {
      const text = literalText(property.value);

      if (text !== null) {
        return text;
      }

      break;
    }
  }

  throw new Error(`${relPath}: meta.${field} must be a string literal`);
}

export function readWorkflows(
  pluginDir: string,
  dirName: string,
): WorkflowEntry[] {
  const dir = join(pluginDir, "workflows");

  return byName(
    listFiles(dir, ".js").map((file): WorkflowEntry => {
      const relPath = `${dirName}/workflows/${file}`;
      const source = readFileSync(join(dir, file), "utf8");
      let ast: ReturnType<typeof parse>;

      try {
        ast = parse(source, {
          sourceType: "module",
          allowReturnOutsideFunction: true,
          allowAwaitOutsideFunction: true,
        });
      } catch (error) {
        throw new Error(
          `${relPath}: ${error instanceof Error ? error.message : String(error)}`,
          { cause: error },
        );
      }

      const meta = findMetaObject(ast.program.body);

      if (meta === null) {
        throw new Error(`${relPath}: no exported meta`);
      }

      return {
        name: metaField(meta, "name", relPath),
        description: metaField(meta, "description", relPath),
        path: relPath,
      };
    }),
  );
}

function splitMatcher(
  matcher: unknown,
  event: string,
  relPath: string,
): string[] {
  if (typeof matcher !== "string") {
    throw new Error(`${relPath}: ${event} matcher must be a string`);
  }

  return matcher
    .split("|")
    .map((part) => part.trim())
    .filter((part) => part !== "");
}

function requireHookEntry(
  entry: unknown,
  event: string,
  relPath: string,
): Record<string, unknown> {
  if (!isRecord(entry)) {
    throw new Error(`${relPath}: ${event} entries must be objects`);
  }

  if (!Array.isArray(entry.hooks)) {
    throw new Error(`${relPath}: ${event} entries need a hooks list`);
  }

  return entry;
}

function readMatchers(
  entries: unknown,
  event: string,
  relPath: string,
): string[] {
  if (!Array.isArray(entries)) {
    throw new Error(`${relPath}: ${event} must be a list`);
  }

  const matchers = new Set<string>();

  for (const raw of entries as unknown[]) {
    const entry = requireHookEntry(raw, event, relPath);

    if (entry.matcher !== undefined) {
      for (const matcher of splitMatcher(entry.matcher, event, relPath)) {
        matchers.add(matcher);
      }
    }
  }

  return [...matchers];
}

export function readHooks(pluginDir: string, dirName: string): HookEntry[] {
  const file = join(pluginDir, "hooks", "hooks.json");
  const relPath = `${dirName}/hooks/hooks.json`;

  if (!existsSync(file)) {
    return [];
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    throw new Error(
      `${relPath}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  if (!isRecord(parsed)) {
    throw new Error(`${relPath}: expected an object`);
  }

  if (!isRecord(parsed.hooks)) {
    throw new Error(`${relPath}: hooks must be an object`);
  }

  return Object.keys(parsed.hooks)
    .sort()
    .map((event) => ({
      event,
      matchers: readMatchers(
        (parsed.hooks as Record<string, unknown>)[event],
        event,
        relPath,
      ),
    }));
}

export function readAgents(pluginDir: string, dirName: string): AgentEntry[] {
  const dir = join(pluginDir, "agents");

  return byName(
    listFiles(dir, ".md").map((file): AgentEntry => {
      const relPath = `${dirName}/agents/${file}`;
      const fields = parseFrontmatter(
        readFileSync(join(dir, file), "utf8"),
        relPath,
      );

      return {
        name: requireField(fields, "name", relPath),
        summary: firstSentence(requireField(fields, "description", relPath)),
        path: relPath,
      };
    }),
  );
}

export function readCommands(
  pluginDir: string,
  dirName: string,
): CommandEntry[] {
  const dir = join(pluginDir, "commands");

  return byName(
    listFiles(dir, ".md").map((file): CommandEntry => {
      const relPath = `${dirName}/commands/${file}`;
      const fields = parseFrontmatter(
        readFileSync(join(dir, file), "utf8"),
        relPath,
      );

      return {
        name: file.slice(0, -".md".length),
        description: requireField(fields, "description", relPath),
        path: relPath,
      };
    }),
  );
}

export function readRules(pluginDir: string, dirName: string): RuleEntry[] {
  return listFiles(join(pluginDir, "rules"), ".md").map((file) => ({
    name: file.slice(0, -".md".length),
    path: `${dirName}/rules/${file}`,
  }));
}

export function readPluginInside(
  pluginDir: string,
  dirName: string,
): PluginInside {
  return {
    workflows: readWorkflows(pluginDir, dirName),
    hooks: readHooks(pluginDir, dirName),
    agents: readAgents(pluginDir, dirName),
    commands: readCommands(pluginDir, dirName),
    rules: readRules(pluginDir, dirName),
  };
}
