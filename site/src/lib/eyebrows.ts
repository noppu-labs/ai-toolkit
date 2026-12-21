export interface SectionSlot<K extends string> {
  id: K;
  /** The words after the number. */
  label: string;
  /** Whether the page shows this section. */
  present: boolean;
}

/** `01 — What it does` style eyebrows, numbered over the sections that are present. An absent section gets its bare label, which nothing shows. */
export function makeEyebrows<K extends string>(
  slots: readonly SectionSlot<K>[],
): Record<K, string> {
  let shown = 0;
  const entries = slots.map(({ id, label, present }): [K, string] => {
    if (!present) {
      return [id, label];
    }
    shown += 1;

    return [id, `${String(shown).padStart(2, "0")} — ${label}`];
  });

  return Object.fromEntries(entries) as Record<K, string>;
}
