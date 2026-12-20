/** A hook reads as its event, then the tools it matches when it has matchers. */
export function hookLabel(event: string, matchers: readonly string[]): string {
  const last = matchers.at(-1);

  if (last === undefined) {
    return event;
  }

  if (matchers.length === 1) {
    return `${event} on ${last}`;
  }

  return `${event} on ${matchers.slice(0, -1).join(", ")} and ${last}`;
}
