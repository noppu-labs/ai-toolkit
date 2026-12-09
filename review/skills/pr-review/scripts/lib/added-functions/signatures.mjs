// Finds function and method declarations on added lines, and completes each
// signature from the head file when it does not close on its first line.
// Every pattern is anchored at the start of the line and has no quantifier
// nested over characters another part of it also matches, so a long line
// costs time linear in its length.

// Limits of matching one line at a time, kept on purpose: a `def`, `function`
// or method line inside a docstring, heredoc or template literal is listed;
// an object-literal method is listed as a method; a PHP declaration after an
// attribute on the same line, a method whose `{` is on the next line, a
// class-field arrow function and an indented `const f = () =>` are not.

export const MAX_LINE_LENGTH = 2000;
export const MAX_SIGNATURE_LINES = 30;
export const MAX_SIGNATURE_LENGTH = 4000;

const NAME = String.raw`[\p{L}_$][\p{L}\p{N}_$]*`;
const PHP_DECLARATION = new RegExp(
  String.raw`^(\s*)((?:(?:abstract|final|public|protected|private|static|readonly)\s+)*)function(?:\s+|\s*&\s*)(${NAME})\s*\(`,
  "u",
);
const SCRIPT_FUNCTION = new RegExp(
  String.raw`^(\s*)(?:export\s+)?(?:default\s+)?(?:declare\s+)?(?:async\s+)?function(?:\s+|\s*\*\s*)(${NAME})\s*(?:<[^(]*)?\(`,
  "u",
);
const SCRIPT_VALUE = new RegExp(
  String.raw`^(?:export\s+)?(?:declare\s+)?(?:const|let|var)\s+(${NAME})\s*(?::[^=]*)?=\s*`,
  "u",
);
const SCRIPT_METHOD = new RegExp(
  String.raw`^(\s*)((?:(?:public|private|protected|static|async|readonly|abstract|override|declare|get|set)\s+)*)(?:\*(?=[\p{L}_$]))?(${NAME})\s*(?:<[^(]*)?\(`,
  "u",
);
const PYTHON_DECLARATION = new RegExp(
  String.raw`^(\s*)(?:async\s+)?def\s+(${NAME})\s*\(`,
  "u",
);
const ARROW_PARAMETER = new RegExp(String.raw`^${NAME}\s*=>`, "u");
const PHP_MODIFIERS =
  /\b(?:abstract|final|public|protected|private|static|readonly)\b/;
const NOT_A_METHOD = new Set([
  "if",
  "for",
  "while",
  "switch",
  "catch",
  "with",
  "return",
  "function",
  "else",
  "case",
  "default",
  "do",
  "try",
  "finally",
  "throw",
  "new",
  "await",
  "yield",
  "typeof",
  "void",
  "delete",
  "in",
  "of",
  "super",
  "import",
  "async",
]);
const TYPE_OPENERS = "|&:?<,([";
const LANGUAGES = new Map([
  [".php", "php"],
  [".ts", "typescript"],
  [".tsx", "typescript"],
  [".mts", "typescript"],
  [".cts", "typescript"],
  [".js", "javascript"],
  [".jsx", "javascript"],
  [".mjs", "javascript"],
  [".cjs", "javascript"],
  [".py", "python"],
]);

export function getLanguage(path) {
  const dot = path.lastIndexOf(".");

  return dot < 0
    ? null
    : (LANGUAGES.get(path.slice(dot).toLowerCase()) ?? null);
}

// The index of the quote that closes the string opened at `open`.
function findStringEnd(text, open) {
  for (let index = open + 1; index < text.length; index += 1) {
    if (text[index] === "\\") {
      index += 1;
    } else if (text[index] === text[open]) {
      return index;
    } else if (text[index] === "\n" && text[open] !== "`") {
      return index;
    }
  }

  return text.length;
}

function findLineEnd(text, from) {
  const end = text.indexOf("\n", from);

  return end < 0 ? text.length : end;
}

function hasHashComments(language, text, index) {
  if (language === "python") {
    return true;
  }

  return language === "php" && text[index + 1] !== "[";
}

// Where the comment that starts at `index` ends, or -1 when none starts there.
function findCommentEnd(language, text, index) {
  const char = text[index];

  if (char === "#") {
    return hasHashComments(language, text, index)
      ? findLineEnd(text, index)
      : -1;
  }

  if (char !== "/" || language === "python") {
    return -1;
  }

  if (text[index + 1] === "/") {
    return findLineEnd(text, index);
  }

  if (text[index + 1] !== "*") {
    return -1;
  }

  const close = text.indexOf("*/", index + 2);

  return close < 0 ? text.length : close + 2;
}

// The text without its comments (a block comment becomes one space), so a quote
// in a comment cannot open a string and a comment stays out of the signature.
function stripComments(language, text) {
  const parts = [];
  let index = 0;

  while (index < text.length) {
    const commentEnd = findCommentEnd(language, text, index);
    const isString = "\"'`".includes(text[index]);
    const next = isString ? findStringEnd(text, index) + 1 : index + 1;

    parts.push(commentEnd < 0 ? text.slice(index, next) : " ");
    index = commentEnd < 0 ? next : commentEnd;
  }

  return parts.join("");
}

// Calls `visit(char, index)` for each character outside a string, and for the
// quote that opens one, from `start`; stops when `visit` returns true. Returns
// the index it stopped at, or the length of the text.
function walkCode(text, start, visit) {
  for (let index = start; index < text.length; index += 1) {
    if (visit(text[index], index)) {
      return index;
    }

    if ("\"'`".includes(text[index])) {
      index = findStringEnd(text, index);
    }
  }

  return text.length;
}

function getBracketChange(char) {
  if ("([{".includes(char)) {
    return 1;
  }

  return ")]}".includes(char) ? -1 : 0;
}

// The index of the parenthesis that closes the one at `open`, or -1.
function findClosingParen(text, open) {
  let depth = 0;
  let close = -1;

  walkCode(text, open, (char, index) => {
    depth += getBracketChange(char);

    if (depth === 0) {
      close = char === ")" ? index : -1;
    }

    return depth === 0;
  });

  return close;
}

function skipSpaces(text, from) {
  let index = from;

  while (text[index] === " " || text[index] === "\t") {
    index += 1;
  }

  return index;
}

// An angle bracket counts as a bracket in a type, except the `>` of `=>` and
// `->`.
function getTypeDepthChange(text, index) {
  const char = text[index];

  if (char === "<") {
    return 1;
  }

  if (char === ">") {
    return "=-".includes(text[index - 1] ?? " ") ? 0 : -1;
  }

  return getBracketChange(char);
}

// A brace that follows nothing, or `|`, `&`, `:`, `?`, opens an object type;
// any other brace opens the body.
function opensBody(last, options) {
  return !options.objects || (last !== "" && !TYPE_OPENERS.includes(last));
}

function endsType(text, index, last, options) {
  const char = text[index];

  if (char === "\n" || char === ";") {
    return true;
  }

  if (options.colon && char === ":") {
    return true;
  }

  if (options.arrow && text.startsWith("=>", index)) {
    return true;
  }

  return char === "{" && opensBody(last, options);
}

// Reads a written type from `start` to the first depth-0 end: a newline, `;`,
// and, as `options` ask, a colon (Python), an arrow, or the opening brace of a
// body. `type` is null when a bracket stays open to the end of the text.
function readType(text, start, options) {
  let depth = 0;
  let last = "";
  const end = walkCode(text, start, (char, index) => {
    if (depth === 0 && endsType(text, index, last, options)) {
      return true;
    }

    depth = Math.max(0, depth + getTypeDepthChange(text, index));
    last = char.trim() === "" ? last : char;

    return false;
  });

  return { type: depth === 0 ? text.slice(start, end).trim() : null, end };
}

function collapse(text) {
  return text.replace(/\s+/g, " ").trim();
}

function readPythonTail(text, close) {
  const from = skipSpaces(text, close + 1);

  if (!text.startsWith("->", from)) {
    return {
      returnType: null,
      end: close + 1,
      accepted: true,
      unclosed: false,
    };
  }

  const read = readType(text, from + 2, {
    colon: true,
    arrow: false,
    objects: false,
  });

  return {
    returnType: read.type || null,
    end: read.end,
    accepted: true,
    unclosed: read.type === null,
  };
}

// An arrow needs its `=>`; a method needs a body brace, or a written return
// type and then the end of the declaration, which is what tells an overload
// signature from a call.
function acceptsTail(shape, text, after, returnType) {
  if (shape === "arrow") {
    return text.startsWith("=>", after);
  }

  if (shape !== "method") {
    return true;
  }

  const next = text[after];

  return (
    next === "{" ||
    (returnType !== null &&
      (next === ";" || next === "\n" || next === undefined))
  );
}

// What follows the closing parenthesis: the written return type, or null, and
// where the signature ends. `shape` says what is being read.
function readTail(language, shape, text, close) {
  if (language === "python") {
    return readPythonTail(text, close);
  }

  const from = skipSpaces(text, close + 1);
  const hasType =
    text[from] === ":" && !(language === "javascript" && shape === "method");
  const options = {
    colon: false,
    arrow: shape === "arrow",
    objects: language !== "php",
  };
  const read = hasType
    ? readType(text, from + 1, options)
    : { type: null, end: close + 1 };
  const returnType = read.type || null;
  const after = hasType ? skipSpaces(text, read.end) : from;

  return {
    returnType,
    end: read.end,
    accepted: acceptsTail(shape, text, after, returnType),
    unclosed: hasType && read.type === null,
  };
}

function makeMatch(name, kind, shape, open) {
  return { name, kind, shape, open };
}

function matchPhp(line) {
  const match = PHP_DECLARATION.exec(line);

  if (match === null) {
    return null;
  }

  const isMethod = match[1] !== "" || PHP_MODIFIERS.test(match[2]);

  return makeMatch(
    match[3],
    isMethod ? "method" : "function",
    "declaration",
    match[0].length - 1,
  );
}

function matchPython(line) {
  const match = PYTHON_DECLARATION.exec(line);

  return match === null
    ? null
    : makeMatch(
        match[2],
        match[1] === "" ? "function" : "method",
        "declaration",
        match[0].length - 1,
      );
}

// The index of the `(` after a type-parameter list (`<T,>(`) at the start of
// `value`, or -1: JSX also starts with `<`.
function findArrowParen(value) {
  if (value.startsWith("(")) {
    return 0;
  }

  const match = /^<[^(]*>\s*\(/.exec(value);

  return match === null ? -1 : match[0].length - 1;
}

// `const f = (a) =>`, `const f = async <T>(a) =>`, `const f = x =>` and
// `const f = function (a) {`, written at the start of a line.
function matchScriptValue(line) {
  const match = SCRIPT_VALUE.exec(line);

  if (match === null) {
    return null;
  }

  const afterEquals = match[0].length;
  const rest = line.slice(afterEquals);
  const asyncPrefix = /^async\s+/.exec(rest)?.[0].length ?? 0;
  const value = rest.slice(asyncPrefix);
  const offset = afterEquals + asyncPrefix;

  if (/^function\b/.test(value)) {
    return makeMatch(
      match[1],
      "function",
      "declaration",
      offset + value.indexOf("("),
    );
  }

  const open = findArrowParen(value);

  if (open >= 0) {
    return makeMatch(match[1], "function", "arrow", offset + open);
  }

  return ARROW_PARAMETER.test(value)
    ? makeMatch(match[1], "function", "arrow-bare", -1)
    : null;
}

function matchScript(line) {
  const declaration = SCRIPT_FUNCTION.exec(line);

  if (declaration !== null) {
    const kind = declaration[1] === "" ? "function" : "method";

    return makeMatch(
      declaration[2],
      kind,
      "declaration",
      declaration[0].length - 1,
    );
  }

  const value = matchScriptValue(line);

  if (value !== null) {
    return value;
  }

  const method = SCRIPT_METHOD.exec(line);

  if (method === null || NOT_A_METHOD.has(method[3])) {
    return null;
  }

  return makeMatch(method[3], "method", "method", method[0].length - 1);
}

function matchDeclaration(language, line) {
  if (language === "php") {
    return matchPhp(line);
  }

  return language === "python" ? matchPython(line) : matchScript(line);
}

function describeBareArrow(match, line) {
  const end = line.indexOf("=>");

  return {
    name: match.name,
    kind: match.kind,
    returnType: null,
    signature: collapse(line.slice(0, end)),
  };
}

function describePartial(match, line) {
  return {
    name: match.name,
    kind: match.kind,
    returnType: null,
    signature: collapse(line),
  };
}

// The comment-free text of the declaration and the tail after its parameters,
// or a null tail when they never close. Continuation lines are read once, when
// the parameters or the return type are still open on the first line.
function readSignature(language, match, line, readContinuation) {
  const first = stripComments(language, line);
  const close = findClosingParen(first, match.open);
  const firstTail =
    close < 0 ? null : readTail(language, match.shape, first, close);

  if (firstTail !== null && !firstTail.unclosed) {
    return { text: first, tail: firstTail };
  }

  const text = stripComments(
    language,
    [line, ...readContinuation()].join("\n").slice(0, MAX_SIGNATURE_LENGTH),
  );
  const end = findClosingParen(text, match.open);

  return {
    text,
    tail: end < 0 ? null : readTail(language, match.shape, text, end),
  };
}

/** @typedef {{ name: string, kind: string, returnType: string | null, signature: string }} Described */
// The declaration on `line`, or null when the line is not one. `readContinuation`
// returns the lines after it, and is called only when the parameters do not
// close on the line itself.
/**
 * @param {string} language
 * @param {string} line
 * @param {() => string[]} readContinuation
 * @returns {Described | null}
 */
export function describeDeclaration(language, line, readContinuation) {
  const match = matchDeclaration(language, line);

  if (match === null) {
    return null;
  }

  if (match.shape === "arrow-bare") {
    return describeBareArrow(match, line);
  }

  const { text, tail } = readSignature(language, match, line, readContinuation);

  if (tail === null) {
    return match.shape === "declaration"
      ? describePartial(match, stripComments(language, line))
      : null;
  }

  return tail.accepted
    ? {
        name: match.name,
        kind: match.kind,
        returnType: tail.returnType === null ? null : collapse(tail.returnType),
        signature: collapse(text.slice(0, tail.end)),
      }
    : null;
}

/** @typedef {Described & { line: number, path: string, language: string }} Found */
// One candidate per added line that declares a function or a method.
// `readHeadLines` returns the lines of the head file, or null; it is called at
// most once.
/**
 * @param {string} path
 * @param {string} language
 * @param {{ line: number, text: string }[]} added
 * @param {() => string[] | null} readHeadLines
 * @returns {Found[]}
 */
export function findCandidates(path, language, added, readHeadLines) {
  let headLines;
  const readContinuation = (line) => () => {
    headLines ??= readHeadLines() ?? [];

    const next = headLines.slice(line, line + MAX_SIGNATURE_LINES - 1);
    const tooLong = next.findIndex((text) => text.length > MAX_LINE_LENGTH);

    return tooLong < 0 ? next : next.slice(0, tooLong);
  };
  const candidates = [];

  for (const { line, text } of added) {
    if (text.length > MAX_LINE_LENGTH) {
      continue;
    }

    const described = describeDeclaration(
      language,
      text,
      readContinuation(line),
    );

    if (described !== null) {
      candidates.push({
        path,
        line,
        name: described.name,
        language,
        kind: described.kind,
        returnType: described.returnType,
        signature: described.signature,
      });
    }
  }

  return candidates;
}
