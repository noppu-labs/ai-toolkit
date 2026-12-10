export type Json = Record<string, unknown>;

export type Schema = {
  type?: string | string[];
  properties?: Record<string, Schema>;
  required?: string[];
  additionalProperties?: boolean;
  items?: Schema;
  enum?: unknown[];
  pattern?: string;
};

const SCHEMA_KEYWORDS = new Set([
  "type",
  "properties",
  "required",
  "additionalProperties",
  "items",
  "enum",
  "pattern",
]);
const SCHEMA_ANNOTATIONS = new Set(["$schema", "title", "description"]);

export function isJson(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string")
  );
}

function takeKeyword<T>(
  value: Json,
  keyword: string,
  path: string,
  hasShape: (candidate: unknown) => candidate is T,
): T | undefined {
  const candidate = value[keyword];

  if (candidate === undefined) {
    return undefined;
  }

  if (!hasShape(candidate)) {
    throw new Error(`${path}: ${keyword} has the wrong shape`);
  }

  return candidate;
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

function isUnknownArray(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

function isTypeName(value: unknown): value is string | string[] {
  return isString(value) || isStringArray(value);
}

function parseKeywords(value: Json, path: string): Schema {
  const schema: Schema = {};
  const type = takeKeyword(value, "type", path, isTypeName);
  const required = takeKeyword(value, "required", path, isStringArray);
  const additionalProperties = takeKeyword(
    value,
    "additionalProperties",
    path,
    isBoolean,
  );
  const enumValues = takeKeyword(value, "enum", path, isUnknownArray);
  const pattern = takeKeyword(value, "pattern", path, isString);

  takeKeyword(value, "properties", path, isJson);

  if (type !== undefined) {
    schema.type = type;
  }

  if (required !== undefined) {
    schema.required = required;
  }

  if (additionalProperties !== undefined) {
    schema.additionalProperties = additionalProperties;
  }

  if (enumValues !== undefined) {
    schema.enum = enumValues;
  }

  if (pattern !== undefined) {
    schema.pattern = pattern;
  }

  return schema;
}

export function parseSchema(value: unknown, path = "$"): Schema {
  if (!isJson(value)) {
    throw new Error(`${path}: a schema must be an object`);
  }

  for (const key of Object.keys(value)) {
    if (!SCHEMA_KEYWORDS.has(key) && !SCHEMA_ANNOTATIONS.has(key)) {
      throw new Error(`${path}: the validator does not model ${key}`);
    }
  }

  const schema = parseKeywords(value, path);

  if (isJson(value.properties)) {
    schema.properties = Object.fromEntries(
      Object.entries(value.properties).map(([key, child]) => [
        key,
        parseSchema(child, `${path}.${key}`),
      ]),
    );
  }

  if (value.items !== undefined) {
    schema.items = parseSchema(value.items, `${path}[]`);
  }

  return schema;
}

function matchesType(type: string, value: unknown): boolean {
  if (type === "null") {
    return value === null;
  }

  if (type === "array") {
    return Array.isArray(value);
  }

  if (type === "object") {
    return isJson(value);
  }

  return typeof value === type;
}

function validateObject(schema: Schema, value: Json, path: string): string[] {
  const errors: string[] = [];
  const properties = schema.properties ?? {};

  for (const key of schema.required ?? []) {
    if (!(key in value)) {
      errors.push(`${path}: missing ${key}`);
    }
  }

  for (const [key, child] of Object.entries(value)) {
    const childSchema = properties[key];

    if (childSchema !== undefined) {
      errors.push(...validate(childSchema, child, `${path}.${key}`));
    } else if (schema.additionalProperties === false) {
      errors.push(`${path}: unexpected ${key}`);
    }
  }

  return errors;
}

export function validate(schema: Schema, value: unknown, path = "$"): string[] {
  const types = [schema.type ?? []].flat();

  if (types.length > 0 && !types.some((type) => matchesType(type, value))) {
    return [`${path}: expected ${types.join("|")}`];
  }

  if (schema.enum && !schema.enum.includes(value)) {
    return [`${path}: not in enum`];
  }

  if (schema.pattern && !new RegExp(schema.pattern).test(String(value))) {
    return [`${path}: does not match pattern`];
  }

  if (Array.isArray(value) && schema.items) {
    const items = schema.items;

    return value.flatMap((item, i) => validate(items, item, `${path}[${i}]`));
  }

  if (isJson(value)) {
    return validateObject(schema, value, path);
  }

  return [];
}
