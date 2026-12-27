import fullLight from "../../playford-brand/logo/playford-full-light.svg?url";
import fullDark from "../../playford-brand/logo/playford-full-dark.svg?url";
import compactLight from "../../playford-brand/logo/playford-compact-light.svg?url";
import compactDark from "../../playford-brand/logo/playford-compact-dark.svg?url";
import smallLight from "../../playford-brand/logo/playford-small-light.svg?url";
import smallDark from "../../playford-brand/logo/playford-small-dark.svg?url";

export type LogoVersion = "full" | "compact" | "small";

export const LOGOS: Record<LogoVersion, { light: string; dark: string }> = {
  full: { light: fullLight, dark: fullDark },
  compact: { light: compactLight, dark: compactDark },
  small: { light: smallLight, dark: smallDark },
};

/** BRAND.md: full at 64px and up, compact at 24 to 63px, small under 24px. */
export function versionFor(height: number): LogoVersion {
  return height >= 64 ? "full" : height >= 24 ? "compact" : "small";
}
