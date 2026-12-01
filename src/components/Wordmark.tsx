/**
 * Figma component "Wordmark" + S21 brand spec:
 * 32px logo mark, Arabic name first on its own line (RTL, lang="ar"), English beneath.
 * `compact` = 75% lockup for the mobile top bar.
 * The logo mark and accent colour are placeholders until the owner supplies brand assets.
 */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden focusable="false" className="shrink-0">
      <rect width="32" height="32" rx="8" className="fill-accent" />
      <rect x="10" y="8" width="12" height="16" rx="6" className="fill-surface" />
    </svg>
  );
}

export function Wordmark({ compact = false, as: Tag = "div" }: { compact?: boolean; as?: "div" | "h1" }) {
  return (
    <Tag className={`flex items-center ${compact ? "gap-2" : "gap-3"}`}>
      <LogoMark size={compact ? 24 : 32} />
      <span className="flex min-w-0 flex-col">
        <span
          lang="ar"
          dir="rtl"
          className={`text-ink ${compact ? "text-[15px] leading-6 font-semibold" : "text-ar-heading"} text-start`}
        >
          محلل المستندات
        </span>
        <span lang="en" className={`text-ink-2 ${compact ? "text-[10px] leading-3" : "text-caption"}`}>
          Muhallil al-Mustanadat
        </span>
      </span>
    </Tag>
  );
}
