import { type ReactElement, useCallback } from "react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useSearchParam } from "@/hooks/useSearchParam";
import { PLATFORM_IDS, PLATFORMS, type PlatformId } from "@/lib/platforms";
import { PLATFORM_PARAM, writeSearchParams } from "@/lib/url-state";
import { PluginCard, type PluginCardProps } from "./PluginCard.tsx";

const ALL = "all";

export type CatalogueCard = PluginCardProps & {
  platforms: readonly PlatformId[];
};

interface Chip {
  /** A platform id, or `all`. */
  value: string;
  label: string;
  count: number;
}

/** "All", then a chip per platform at least one card installs on, in the site's platform order. */
function chipsFor(cards: readonly CatalogueCard[]): Chip[] {
  const platformChips = PLATFORM_IDS.map((id) => ({
    value: id,
    label: PLATFORMS[id].tagLabel,
    count: cards.filter((card) => card.platforms.includes(id)).length,
  })).filter(({ count }) => count > 0);

  return [{ value: ALL, label: "All", count: cards.length }, ...platformChips];
}

/**
 * The platform the URL names when the catalogue has a chip for it, else `all`. The server
 * snapshot of `useSearchParam` is `null`, so the build and the hydration render show everything.
 */
function selectedChip(param: string | null, chips: readonly Chip[]): string {
  return chips.some(({ value }) => value === param && value !== ALL)
    ? (param ?? ALL)
    : ALL;
}

const CHIP_CLASS =
  "group/chip h-10 gap-2 rounded-full bg-background pr-1.25 pl-3.5 font-mono text-[13px] font-bold text-foreground shadow-none data-pressed:bg-main data-pressed:text-black data-pressed:shadow-shadow-md md:h-11 md:gap-2.5 md:pr-1.5 md:pl-4 md:text-sm";

const COUNT_CLASS =
  "inline-flex h-6.5 min-w-6.5 items-center justify-center rounded-full bg-foreground px-1.75 font-sans text-[13px] leading-none font-bold text-background tabular-nums group-data-pressed/chip:bg-black group-data-pressed/chip:text-white";

/** Every plugin as a card, filtered by the agent it installs on; the filter lives in `?platform=`. */
export function PluginCatalogue({
  cards,
}: {
  cards: readonly CatalogueCard[];
}): ReactElement {
  const chips = chipsFor(cards);
  const selected = selectedChip(useSearchParam(PLATFORM_PARAM), chips);
  const shown =
    selected === ALL
      ? cards
      : cards.filter((card) =>
          card.platforms.some((platform) => platform === selected),
        );

  // Pressing the pressed chip would empty a single-select group; keep it.
  const handleChange = useCallback((value: string[]): void => {
    const [next] = value;
    if (next !== undefined) {
      writeSearchParams({ [PLATFORM_PARAM]: next === ALL ? null : next });
    }
  }, []);

  return (
    <section className="mx-auto max-w-300 px-4 pb-16 sm:px-6 md:pb-24">
      <ToggleGroup
        aria-label="Filter plugins by agent"
        className="w-full flex-wrap gap-2.5"
        onValueChange={handleChange}
        spacing={2}
        value={[selected]}
      >
        {chips.map(({ value, label, count }) => (
          <ToggleGroupItem className={CHIP_CLASS} key={value} value={value}>
            {label}
            <span className={COUNT_CLASS}>{count}</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <p
        aria-live="polite"
        className="mt-4 font-mono text-[13px] text-muted-foreground"
      >
        {`Showing ${shown.length} of ${cards.length} plugins`}
      </p>
      <div className="mt-6 grid gap-6 md:grid-cols-2 md:gap-8 lg:grid-cols-3">
        {shown.map((card) => (
          <PluginCard key={card.name} {...card} />
        ))}
      </div>
    </section>
  );
}
