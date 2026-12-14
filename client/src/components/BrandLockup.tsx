import { useId } from "react";

export type BrandLockupVariant = "auto" | "light" | "dark" | "monochrome";

export interface BrandLockupProps {
  /** Mark height/width in px (enforced minimum 24px). */
  size?: number;
  variant?: BrandLockupVariant;
  /** Adds 1/4 mark-width clear space padding on all sides. */
  showClearSpace?: boolean;
  className?: string;
}

const HOUSE_PATH = "M6 27 32 6l26 21v27a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5Z";
const ARCH_PATH = "M22 59V46a10 10 0 0 1 20 0v13Z";

export function BrandLockup({
  size = 28,
  variant = "auto",
  showClearSpace = false,
  className = "",
}: BrandLockupProps) {
  const maskId = useId();
  const markSize = Math.max(24, size);
  const gap = markSize * 0.25;
  const textSize = markSize * 0.6;
  const clearSpace = showClearSpace ? markSize * 0.25 : undefined;

  const textColorClass =
    variant === "light"
      ? "text-[#15241F]"
      : variant === "dark"
        ? "text-[#E8F0ED]"
        : variant === "monochrome"
          ? ""
          : "text-text";

  const palette =
    variant === "light"
      ? { house: "#14483F", slot: "#F3F6F4", arch: "#F2A81D" }
      : variant === "dark"
        ? { house: "#8FD0BE", slot: "#0F1B18", arch: "#F2A81D" }
        : { house: "var(--primary)", slot: "var(--bg)", arch: "#F2A81D" };

  return (
    <span
      className={`inline-flex items-center select-none ${textColorClass} ${className}`.trim()}
      style={{
        gap: `${gap}px`,
        padding: clearSpace !== undefined ? `${clearSpace}px` : undefined,
      }}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 64 64"
        width={markSize}
        height={markSize}
        className="shrink-0"
        aria-hidden="true"
      >
        {variant === "monochrome" ? (
          <>
            <defs>
              <mask id={maskId}>
                <rect x="0" y="0" width="64" height="64" fill="white" />
                <rect x="21" y="26" width="22" height="6" rx="2" fill="black" />
                <path d={ARCH_PATH} fill="black" />
              </mask>
            </defs>
            <path fill="currentColor" mask={`url(#${maskId})`} d={HOUSE_PATH} />
          </>
        ) : (
          <>
            <path fill={palette.house} d={HOUSE_PATH} />
            <rect x="21" y="26" width="22" height="6" rx="2" fill={palette.slot} />
            <path fill={palette.arch} d={ARCH_PATH} />
          </>
        )}
      </svg>
      <span
        className="font-display font-bold tracking-[-0.02em] leading-none"
        style={{ fontSize: `${textSize}px` }}
      >
        Hearthfile
      </span>
    </span>
  );
}
