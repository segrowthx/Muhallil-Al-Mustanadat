import { forwardRef, type ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger-ghost";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  fullWidth?: boolean;
  /** Square icon-only button; must have an aria-label */
  iconOnly?: boolean;
}

/**
 * Figma component "Button" — Type: Primary | Secondary | Ghost, State: Default | Hover | Disabled.
 * Padding 8/16, radius 8, Label text style.
 */
const VARIANTS: Record<Variant, string> = {
  primary:
    "bg-accent text-on-accent hover:bg-accent-hover disabled:bg-sunken disabled:text-muted",
  secondary:
    "bg-surface text-ink border border-line-strong hover:bg-sunken disabled:bg-sunken disabled:border-line disabled:text-muted",
  ghost: "bg-transparent text-accent hover:bg-accent-subtle disabled:text-muted disabled:bg-transparent",
  "danger-ghost": "bg-transparent text-danger hover:bg-danger-bg disabled:text-muted disabled:bg-transparent",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", fullWidth, iconOnly, className = "", type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={[
        "inline-flex shrink-0 items-center justify-center gap-1 rounded-md text-label whitespace-nowrap",
        "transition-colors duration-150 disabled:cursor-not-allowed",
        iconOnly ? "size-8 p-0" : "min-h-8 px-4 py-2",
        fullWidth ? "w-full" : "",
        VARIANTS[variant],
        className,
      ].join(" ")}
      {...props}
    />
  );
});
