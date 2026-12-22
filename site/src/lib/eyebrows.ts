export interface SectionSlot<K extends string> {
  id: K;
  /** The words after the number. */
  label: string;
  /** Whether the page shows this section. */
  present: boolean;
}

/** A numbered section eyebrow, such as `01 / Plugins`. */
export function makeEyebrow(position: number, label: string): string {
  return `${String(position).padStart(2, "0")} / ${label}`;
}

/** `01 / What it does` style eyebrows, numbered over the sections that are present. An absent section gets its bare label, which nothing shows. */
export function makeEyebrows<K extends string>(
  slots: readonly SectionSlot<K>[],
): Record<K, string> {
  let shown = 0;
  const entries = slots.map(({ id, label, present }): [K, string] => {
    if (!present) {
      return [id, label];
    }
    shown += 1;

    return [id, makeEyebrow(shown, label)];
  });

  return Object.fromEntries(entries) as Record<K, string>;
}
