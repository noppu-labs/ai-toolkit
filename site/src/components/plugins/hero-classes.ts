export const CRUMB_LINK =
  "rounded-sm text-foreground underline underline-offset-3 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export const CHIP =
  "inline-flex items-center gap-2 rounded-full border-2 border-edge bg-secondary-background px-2.5 py-1 font-mono text-xs font-bold md:px-3 md:text-[13px] md:shadow-shadow-sm";

// Full-width and stacked on phones; side by side from `sm`.
export const CTA_CLASSES =
  "h-12 w-full px-5.5 font-heading text-base focus-visible:ring-offset-background sm:h-13 sm:w-auto sm:text-[17px]";

/** The frame of a page section: centred, with the page's side padding. */
export const SECTION_FRAME =
  "mx-auto max-w-300 px-4 pt-6 pb-10 sm:px-6 md:pt-8 md:pb-16";

/** A link styled as a button; add colours, the border colour and the text size where it is used. */
export const LINK_BUTTON =
  "inline-flex min-h-11 items-center gap-2 rounded-base border-2 px-3.5 py-2 no-underline shadow-shadow-md transition-all hover:translate-x-0.75 hover:translate-y-0.75 hover:shadow-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:outline-hidden";

/** A section's `h2`. */
export const SECTION_H2 =
  "mt-2 text-[32px] leading-[1.05] tracking-[-0.03em] text-balance md:mt-3 md:text-[44px]";

/** The frame of a page's hero section: centred, with the page's side padding and less top space than a section. */
export const HERO_FRAME =
  "mx-auto max-w-300 px-4 pt-5 pb-10 sm:px-6 md:pt-7 md:pb-16";

/** A hero's `h1`. */
export const HERO_TITLE =
  "text-[40px] leading-[1.02] tracking-[-0.04em] text-balance md:text-[clamp(44px,5.5vw,68px)]";

/** The tilted box around part of an `h1`; add the `bg-*` colour where it is used. */
export const TITLE_MARK =
  "inline-block -rotate-[1.5deg] rounded-base border-3 border-border px-2 text-main-foreground shadow-[3px_3px_0_0_var(--color-border)] md:rounded-[8px] md:px-3 md:shadow-[5px_5px_0_0_var(--color-border)]";

/** A card's label, as a pill; add the `bg-*` colour where it is used. */
export const CARD_TAG =
  "rounded-full border-2 border-border px-2 py-px font-mono text-xs font-bold text-black";

/** A hero's lede, the paragraph under its `h1`. */
export const HERO_LEDE =
  "mt-4 max-w-150 text-base leading-normal text-muted-foreground md:mt-5 md:text-lg md:leading-[1.55]";
