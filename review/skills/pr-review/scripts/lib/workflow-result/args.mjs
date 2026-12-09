import { refuse } from "./refusal.mjs";
import { USAGE } from "./usage.mjs";

// The values a flag has now, after checking that it may be given again.
function takeFlag(name, spec, named) {
  const seen = named.get(name) ?? [];

  if (spec === undefined || (seen.length > 0 && !spec.repeat)) {
    refuse("usage", USAGE);
  }

  return seen;
}

// Split argv into positional arguments and the named flags a command takes.
// `flags` maps each flag to { repeat } or { repeat, bare }; a flag given twice
// is a usage error unless it repeats, and a flag the command does not take is
// one too. A bare flag takes no value and is stored as "".
export function parseArgs(args, flags) {
  const positional = [];
  const named = new Map();

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];

    if (!arg.startsWith("--")) {
      positional.push(arg);
      continue;
    }

    const name = arg.slice(2);
    // Inherited names such as --toString are not flags the command takes.
    const spec = Object.hasOwn(flags, name) ? flags[name] : undefined;
    const seen = takeFlag(name, spec, named);
    const value = args[i + 1];

    if (spec.bare === true) {
      named.set(name, [...seen, ""]);
      continue;
    }

    if (value === undefined || value.startsWith("--")) {
      refuse("usage", USAGE);
    }

    named.set(name, [...seen, value]);
    i += 1;
  }

  return { positional, named };
}

export function firstOf(named, name) {
  return named.get(name)?.[0] ?? null;
}
