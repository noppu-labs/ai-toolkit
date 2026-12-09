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

function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string")
  );
}

const KEYWORD_SHAPES: Record<string, (value: unknown) => boolean> = {
  type: (value: unknown): boolean =>
    typeof value === "string" || isStringArray(value),
  required: isStringArray,
  additionalProperties: (value: unknown): boolean => typeof value === "boolean",
  enum: Array.isArray,
  pattern: (value: unknown): boolean => typeof value === "string",
  properties: isJson,
};

function checkKeywordShapes(value: Json, path: string): void {
  for (const [keyword, hasShape] of Object.entries(KEYWORD_SHAPES)) {
    if (value[keyword] !== undefined && !hasShape(value[keyword])) {
      throw new Error(`${path}: ${keyword} has the wrong shape`);
    }
  }
}

function parseKeywords(value: Json): Schema {
  const schema: Schema = {};
  const { type, required, additionalProperties } = value;

  if (typeof type === "string" || isStringArray(type)) {
    schema.type = type;
  }

  if (isStringArray(required)) {
    schema.required = required;
  }

  if (typeof additionalProperties === "boolean") {
    schema.additionalProperties = additionalProperties;
  }

  if (Array.isArray(value.enum)) {
    schema.enum = value.enum;
  }

  if (typeof value.pattern === "string") {
    schema.pattern = value.pattern;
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

  checkKeywordShapes(value, path);

  const schema = parseKeywords(value);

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
