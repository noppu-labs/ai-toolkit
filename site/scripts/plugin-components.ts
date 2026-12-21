/**
 * Reads what an in-repo plugin ships besides skills: workflows, hooks, agents,
 * commands and rules. Fails loudly, naming the file, so a malformed component
 * breaks the build instead of vanishing from the page.
 */

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "@babel/parser";
import { parse as parseYaml } from "yaml";
import type {
  AgentEntry,
  CommandEntry,
  HookEntry,
  PluginInside,
  RuleEntry,
  WorkflowEntry,
} from "../src/catalog-types.ts";
import { firstSentence } from "../src/lib/first-sentence.ts";
import { YAML_OPTIONS } from "../src/lib/page-manifest.ts";
import { frontmatterHeader } from "./frontmatter.ts";

function listFiles(dir: string, relDir: string, extension: string): string[] {
  if (!existsSync(dir)) {
    return [];
  }

  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => !entry.name.startsWith("."))
    .map((entry) => {
      if (entry.isSymbolicLink()) {
        throw new Error(`${relDir}/${entry.name}: symlinks are not read`);
      }

      if (!entry.isFile() || !entry.name.endsWith(extension)) {
        throw new Error(
          `${relDir}/${entry.name}: expected a ${extension} file`,
        );
      }

      return entry.name;
    })
    .sort(compareNames);
}

function compareNames(a: string, b: string): number {
  return a.localeCompare(b, "en");
}

function byName<T extends { name: string }>(items: T[]): T[] {
  return items.sort((a, b) => compareNames(a.name, b.name));
}

function requireUniqueNames<T extends { name: string; path: string }>(
  items: T[],
  kind: string,
): T[] {
  const seen = new Map<string, string>();

  for (const item of items) {
    const first = seen.get(item.name);

    if (first !== undefined) {
      throw new Error(
        `${kind} "${item.name}" is defined twice: ${first} and ${item.path}`,
      );
    }

    seen.set(item.name, item.path);
  }

  return items;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readHeader(file: string, relPath: string): Record<string, unknown> {
  const { header } = frontmatterHeader(readFileSync(file, "utf8"), relPath);
  let parsed: unknown;

  try {
    parsed = parseYaml(header, YAML_OPTIONS);
  } catch (error) {
    throw new Error(
      `${relPath}: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }

  return isRecord(parsed) ? parsed : {};
}

function requireField(
  fields: Record<string, unknown>,
  key: string,
  relPath: string,
): string {
  const value = fields[key];

  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(
      `${relPath}: frontmatter "${key}": expected a non-empty string`,
    );
  }

  return value.trim();
}

const MAX_SUMMARY_LENGTH = 300;

/** Agent descriptions run on into `<example>` blocks, written with real or literal `\n` breaks. */
function agentSummary(description: string, relPath: string): string {
  const cut = description.search(/\n|\\n|<example>/);
  const summary = firstSentence(
    cut === -1 ? description : description.slice(0, cut),
  );

  if (summary.length > MAX_SUMMARY_LENGTH) {
    throw new Error(
      `${relPath}: agent summary is over ${MAX_SUMMARY_LENGTH} characters`,
    );
  }

  return summary;
}

function cookedText(node: Record<string, unknown>): string | null {
  if (
    !Array.isArray(node.expressions) ||
    node.expressions.length !== 0 ||
    !Array.isArray(node.quasis)
  ) {
    return null;
  }

  const quasi: unknown = node.quasis[0];
  const value: unknown = isRecord(quasi) ? quasi.value : undefined;
  const cooked: unknown = isRecord(value) ? value.cooked : undefined;

  return typeof cooked === "string" ? cooked : null;
}

function literalText(node: unknown): string | null {
  if (!isRecord(node)) {
    return null;
  }

  if (node.type === "StringLiteral" && typeof node.value === "string") {
    return node.value;
  }

  return node.type === "TemplateLiteral" ? cookedText(node) : null;
}

function isMetaDeclaration(declaration: unknown): declaration is {
  init: { type: "ObjectExpression"; properties: unknown[] };
} {
  return (
    isRecord(declaration) &&
    isRecord(declaration.id) &&
    declaration.id.name === "meta" &&
    isRecord(declaration.init) &&
    declaration.init.type === "ObjectExpression" &&
    Array.isArray(declaration.init.properties)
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

function findMetaObject(body: unknown[]): { properties: unknown[] } | null {
  const declaration = body
    .flatMap(exportedDeclarations)
    .find(isMetaDeclaration);

  return declaration?.init ?? null;
}

function metaField(
  meta: { properties: unknown[] },
  field: string,
  relPath: string,
): string {
  for (const property of meta.properties) {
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

  const workflows = byName(
    listFiles(dir, `${dirName}/workflows`, ".js").map((file): WorkflowEntry => {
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

  return requireUniqueNames(workflows, "workflow");
}

/** A plain list of tool names; anything else, such as `Bash(git *)`, is one matcher. */
const TOOL_NAME_LIST = /^[A-Za-z0-9_-]+(\s*\|\s*[A-Za-z0-9_-]+)*$/;

function splitMatcher(
  matcher: unknown,
  event: string,
  relPath: string,
): string[] {
  if (typeof matcher !== "string") {
    throw new Error(`${relPath}: ${event} matcher must be a string`);
  }

  const trimmed = matcher.trim();

  if (trimmed === "" || trimmed === "*") {
    return [];
  }

  if (!TOOL_NAME_LIST.test(trimmed)) {
    return [trimmed];
  }

  return trimmed.split("|").map((part) => part.trim());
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
  let firesOnEveryTool = false;

  for (const raw of entries as unknown[]) {
    const entry = requireHookEntry(raw, event, relPath);

    if (entry.matcher === undefined) {
      firesOnEveryTool = true;
      continue;
    }

    const parts = splitMatcher(entry.matcher, event, relPath);

    firesOnEveryTool ||= parts.length === 0;

    for (const matcher of parts) {
      matchers.add(matcher);
    }
  }

  return firesOnEveryTool ? [] : [...matchers];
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

  const hooks = parsed.hooks;

  return Object.keys(hooks)
    .sort(compareNames)
    .map((event) => ({
      event,
      matchers: readMatchers(hooks[event], event, relPath),
    }));
}

export function readAgents(pluginDir: string, dirName: string): AgentEntry[] {
  const dir = join(pluginDir, "agents");

  const agents = byName(
    listFiles(dir, `${dirName}/agents`, ".md").map((file): AgentEntry => {
      const relPath = `${dirName}/agents/${file}`;
      const fields = readHeader(join(dir, file), relPath);

      return {
        name: requireField(fields, "name", relPath),
        summary: agentSummary(
          requireField(fields, "description", relPath),
          relPath,
        ),
        path: relPath,
      };
    }),
  );

  return requireUniqueNames(agents, "agent");
}

export function readCommands(
  pluginDir: string,
  dirName: string,
): CommandEntry[] {
  const dir = join(pluginDir, "commands");

  return byName(
    listFiles(dir, `${dirName}/commands`, ".md").map((file): CommandEntry => {
      const relPath = `${dirName}/commands/${file}`;
      const fields = readHeader(join(dir, file), relPath);

      return {
        name: file.slice(0, -".md".length),
        description: requireField(fields, "description", relPath),
        path: relPath,
      };
    }),
  );
}

export function readRules(pluginDir: string, dirName: string): RuleEntry[] {
  return byName(
    listFiles(join(pluginDir, "rules"), `${dirName}/rules`, ".md").map(
      (file): RuleEntry => ({
        name: file.slice(0, -".md".length),
        path: `${dirName}/rules/${file}`,
      }),
    ),
  );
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
