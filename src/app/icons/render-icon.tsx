import { ImageResponse } from "next/og";

type Glyph = "logo" | "minus" | "plus";

/**
 * Renders the Pocket mark as a PNG at build time.
 * `maskable` keeps the artwork inside the 80% safe zone on a full-bleed background.
 */
export function renderIcon(size: number, opts: { maskable?: boolean; glyph?: Glyph; rounded?: boolean } = {}) {
  const { maskable = false, glyph = "logo", rounded = false } = opts;
  const inner = maskable ? size * 0.62 : size * 0.78;
  const radius = rounded ? size * 0.22 : 0;
  return new ImageResponse(
    (
      <div
        style={{
          width: size,
          height: size,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #34d399 0%, #059669 100%)",
          borderRadius: radius,
        }}
      >
        {glyph === "logo" ? (
          <svg width={inner} height={inner} viewBox="0 0 48 48">
            <circle cx="31" cy="13" r="7.5" fill="#fde68a" />
            <path d="M9 17h30v12c0 8.3-6.7 15-15 15S9 37.3 9 29V17Z" fill="#ffffff" />
            <path d="M16 26.5c2.5 2.8 5.2 4.2 8 4.2s5.5-1.4 8-4.2" stroke="#059669" strokeWidth="3" strokeLinecap="round" fill="none" />
          </svg>
        ) : (
          <svg width={inner} height={inner} viewBox="0 0 48 48">
            <circle cx="24" cy="24" r="18" fill="#ffffff" />
            <path d="M15 24h18" stroke={glyph === "minus" ? "#ea580c" : "#059669"} strokeWidth="4.5" strokeLinecap="round" />
            {glyph === "plus" && <path d="M24 15v18" stroke="#059669" strokeWidth="4.5" strokeLinecap="round" />}
          </svg>
        )}
      </div>
    ),
    { width: size, height: size },
  );
}
