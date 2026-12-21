import { ArrowUp } from "lucide-react";
import type { ReactElement } from "react";
import { GitHubMark } from "@/components/GitHubMark";
import { Logo } from "@/components/Logo";
import { platformsWithPages } from "@/lib/platforms";
import { REPO_URL } from "@/lib/repo";
import { goToTop } from "@/lib/scroll";
import {
  PLUGINS_PATH,
  PRIVACY_PATH,
  SECURITY_PATH,
  SKILLS_PATH,
} from "@/lib/site";
import { useConsentStore } from "@/stores/useConsentStore";

interface FooterLink {
  label: string;
  href: string;
  /** Opens in a new tab: the link leaves the site. */
  external: boolean;
  icon?: ReactElement;
}

interface FooterColumn {
  heading: string;
  links: FooterLink[];
  /** The Cookie settings button follows the links. */
  cookieSettings?: true;
}

const BROWSE_LINKS: FooterLink[] = [
  { label: "Plugins", href: PLUGINS_PATH, external: false },
  { label: "Skills", href: SKILLS_PATH, external: false },
  { label: "Security", href: SECURITY_PATH, external: false },
];

const PLATFORM_LINKS: FooterLink[] = platformsWithPages().flatMap(
  ({ label, pagePath }) =>
    pagePath === undefined ? [] : [{ label, href: pagePath, external: false }],
);

const PROJECT_LINKS: FooterLink[] = [
  { label: "GitHub", href: REPO_URL, external: true, icon: <GitHubMark /> },
  {
    label: "License",
    href: `${REPO_URL}/blob/main/LICENSE`,
    external: true,
  },
  {
    label: "Contributing",
    href: `${REPO_URL}/blob/main/CONTRIBUTING.md`,
    external: true,
  },
  {
    label: "Releases",
    href: `${REPO_URL}/releases`,
    external: true,
  },
  { label: "Privacy", href: PRIVACY_PATH, external: false },
];

const COLUMNS: FooterColumn[] = [
  { heading: "Browse", links: BROWSE_LINKS },
  { heading: "Platforms", links: PLATFORM_LINKS },
  { heading: "Project", links: PROJECT_LINKS, cookieSettings: true },
];

/** The skip link's target, `<main id="main">` in `SiteFrame.tsx`. */
const MAIN_ID = "main";

function handleBackToTop(): void {
  goToTop(MAIN_ID);
}

function handleCookieSettings(): void {
  useConsentStore.getState().openSettings();
}

const FOCUS_ON_INK =
  "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-ink";

const FOOTER_ITEM = `flex min-h-11 items-center gap-2 rounded-base border-2 border-transparent px-2 py-2 font-bold hover:border-white ${FOCUS_ON_INK}`;

function FooterColumnList({ column }: { column: FooterColumn }): ReactElement {
  const headingId = `footer-${column.heading.toLowerCase()}`;

  return (
    <div>
      <p
        className="font-mono text-xs font-bold tracking-[0.08em] text-white/85 uppercase"
        id={headingId}
      >
        {column.heading}
      </p>
      <ul aria-labelledby={headingId} className="mt-2 flex flex-col gap-1">
        {column.links.map((link) => (
          <li key={link.href}>
            <a
              className={FOOTER_ITEM}
              href={link.href}
              {...(link.external
                ? { rel: "noreferrer", target: "_blank" }
                : {})}
            >
              {link.icon}
              {link.label}
            </a>
          </li>
        ))}
        {column.cookieSettings === true ? (
          <li>
            <button
              className={`${FOOTER_ITEM} w-full cursor-pointer`}
              onClick={handleCookieSettings}
              type="button"
            >
              Cookie settings
            </button>
          </li>
        ) : null}
      </ul>
    </div>
  );
}

export function Footer(): ReactElement {
  return (
    <footer className="border-t-3 border-border bg-ink text-white">
      <div className="mx-auto flex max-w-300 flex-wrap items-center justify-between gap-6 px-4 pt-8 pb-7 sm:px-6 md:gap-8 md:py-14">
        <div className="flex items-center gap-3 md:gap-4">
          <Logo
            className="size-14 shadow-[3px_3px_0px_0px_var(--color-white)] md:size-18 md:shadow-[4px_4px_0px_0px_var(--color-white)]"
            inverse
            mark="face"
            size="lg"
          />
          <p className="flex flex-col gap-0.75 md:gap-1">
            <span className="text-[19px] font-heading tracking-[-0.02em] md:text-2xl">
              AI Toolkit{" "}
              <span className="font-medium text-white/85">by Noppu Labs</span>
            </span>
            <span className="font-mono text-xs leading-[1.4] text-white/85 md:text-[13px] md:leading-normal">
              Deep code review and grounded investigation for coding agents.
            </span>
          </p>
        </div>
        <nav
          aria-label="Footer"
          className="grid w-full grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:w-auto md:gap-x-10"
        >
          {COLUMNS.map((column) => (
            <FooterColumnList column={column} key={column.heading} />
          ))}
        </nav>
        <button
          className={`-mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-base border-2 border-border bg-main text-[15px] font-heading text-main-foreground shadow-[3px_3px_0px_0px_var(--color-white)] md:hidden [&_svg]:size-4 ${FOCUS_ON_INK}`}
          onClick={handleBackToTop}
          type="button"
        >
          Back to top
          <ArrowUp aria-hidden="true" strokeWidth={2.5} />
        </button>
      </div>
    </footer>
  );
}
