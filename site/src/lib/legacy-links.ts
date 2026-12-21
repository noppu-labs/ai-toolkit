/** The catalogue's URL parameters, in the order `/skills` URLs write them. */
const CATALOGUE_PARAMS = ["skill", "plugin", "q"] as const;

/**
 * Where an old home-page catalogue link (`/?skill=`, `/?plugin=`, `/?q=`) now lives, or
 * `null` when `search` holds none of them, so the home page stays put.
 */
export function legacySkillsUrl(search: string): string | null {
  const params = new URLSearchParams(search);
  const kept = new URLSearchParams();
  for (const name of CATALOGUE_PARAMS) {
    const value = params.get(name);
    if (value !== null && value !== "") {
      kept.set(name, value);
    }
  }

  return kept.size === 0 ? null : `/skills?${kept.toString()}`;
}
