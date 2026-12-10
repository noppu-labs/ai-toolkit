import { describe, expect, it } from "vitest";
import { isJson, parseSchema, validate } from "./json-schema.ts";

describe("isJson", () => {
  it("accepts a plain object and nothing else", () => {
    expect(isJson({})).toBe(true);
    expect(isJson([])).toBe(false);
    expect(isJson(null)).toBe(false);
    expect(isJson("x")).toBe(false);
  });
});

describe("parseSchema", () => {
  it("keeps the keywords it models", () => {
    const schema = parseSchema({
      $schema: "x",
      title: "t",
      description: "d",
      type: ["object", "null"],
      required: ["a"],
      additionalProperties: false,
      properties: {
        a: { type: "string", enum: ["x"], pattern: "^x$" },
        b: { type: "array", items: { type: "number" } },
      },
    });

    expect(schema).toEqual({
      type: ["object", "null"],
      required: ["a"],
      additionalProperties: false,
      properties: {
        a: { type: "string", enum: ["x"], pattern: "^x$" },
        b: { type: "array", items: { type: "number" } },
      },
    });
  });

  it("refuses a keyword whose value has the wrong shape, and says where", () => {
    const wrong: [string, unknown][] = [
      ["type", 1],
      ["required", "a"],
      ["required", [1]],
      ["additionalProperties", "no"],
      ["additionalProperties", {}],
      ["enum", "x"],
      ["pattern", 2],
      ["properties", []],
    ];

    for (const [keyword, value] of wrong) {
      expect(() => parseSchema({ [keyword]: value })).toThrow(
        `$: ${keyword} has the wrong shape`,
      );
    }

    expect(() => parseSchema({ properties: { a: { required: "a" } } })).toThrow(
      "$.a: required has the wrong shape",
    );
  });

  it("refuses a schema that is not an object", () => {
    expect(() => parseSchema([])).toThrow("$: a schema must be an object");
  });

  it("refuses a keyword it does not model, and says where", () => {
    expect(() => parseSchema({ properties: { a: { minimum: 1 } } })).toThrow(
      "$.a: the validator does not model minimum",
    );
    expect(() => parseSchema({ items: { oneOf: [] } })).toThrow(
      "$[]: the validator does not model oneOf",
    );
  });
});

describe("validate", () => {
  it("checks each type name", () => {
    expect(validate({ type: "null" }, null)).toEqual([]);
    expect(validate({ type: "null" }, 0)).toEqual(["$: expected null"]);
    expect(validate({ type: "number" }, 1)).toEqual([]);
    expect(validate({ type: "number" }, "1")).toEqual(["$: expected number"]);
    expect(validate({ type: "array" }, [])).toEqual([]);
    expect(validate({ type: "array" }, {})).toEqual(["$: expected array"]);
    expect(validate({ type: "object" }, {})).toEqual([]);
    expect(validate({ type: "object" }, [])).toEqual(["$: expected object"]);
    expect(validate({ type: "string" }, "a")).toEqual([]);
    expect(validate({ type: "boolean" }, "a")).toEqual(["$: expected boolean"]);
  });

  it("accepts any of several types and names them all when none fits", () => {
    expect(validate({ type: ["string", "null"] }, null)).toEqual([]);
    expect(validate({ type: ["string", "null"] }, 1)).toEqual([
      "$: expected string|null",
    ]);
  });

  it("accepts anything when the schema names no type", () => {
    expect(validate({}, 1)).toEqual([]);
  });

  it("checks enum and pattern", () => {
    expect(validate({ enum: ["a"] }, "a")).toEqual([]);
    expect(validate({ enum: ["a"] }, "b")).toEqual(["$: not in enum"]);
    expect(validate({ pattern: "^a$" }, "a")).toEqual([]);
    expect(validate({ pattern: "^a$" }, "b")).toEqual([
      "$: does not match pattern",
    ]);
  });

  it("reports each array item by its index", () => {
    expect(validate({ items: { type: "string" } }, ["a", 1, 2])).toEqual([
      "$[1]: expected string",
      "$[2]: expected string",
    ]);
    expect(validate({ type: "array" }, [1])).toEqual([]);
  });

  it("reports a missing key, an unexpected key, and a bad child", () => {
    const schema = {
      required: ["a", "b"],
      additionalProperties: false,
      properties: { a: { type: "string" }, b: { type: "string" } },
    };

    expect(validate(schema, { a: 1, c: 2 }, "$.x")).toEqual([
      "$.x: missing b",
      "$.x.a: expected string",
      "$.x: unexpected c",
    ]);
  });

  it("lets an unknown key through unless the schema forbids it", () => {
    expect(validate({ properties: {} }, { c: 2 })).toEqual([]);
    expect(validate({}, { c: 2 })).toEqual([]);
  });
});
