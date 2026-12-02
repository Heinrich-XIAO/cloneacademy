import type { ReactElement } from "react";

/**
 * Simple drawn icons for Khan's six badge categories, keyed by category index (see format.ts).
 * They are geometric stand-ins drawn here, not Khan's badge artwork.
 */
export function CategoryIcon({ index, size = 80 }: { index: number; size?: number }) {
  return (
    <svg className="category-icon" width={size} height={size} viewBox="0 0 72 72" aria-hidden focusable="false">
      {ICONS[index]?.() ?? <circle cx="36" cy="36" r="30" fill="#bdbec0" />}
    </svg>
  );
}

const ICONS: Record<number, () => ReactElement> = {
  // Challenge patches: a navy hexagon with a lighter star field.
  5: () => (
    <>
      <polygon points="36,4 64,20 64,52 36,68 8,52 8,20" fill="#32557e" />
      <polygon points="36,12 56,24 56,48 36,60 16,48 16,24" fill="#4f74a6" />
      <circle cx="28" cy="30" r="2" fill="#ffffff" />
      <circle cx="42" cy="38" r="1.6" fill="#ffffff" />
      <circle cx="34" cy="46" r="1.4" fill="#ffffff" />
    </>
  ),
  // Black holes: a dark core with a bright accretion ring.
  4: () => (
    <>
      <circle cx="36" cy="36" r="32" fill="#a8397f" />
      <circle cx="36" cy="36" r="22" fill="#f5c6e3" />
      <circle cx="36" cy="36" r="15" fill="#000000" />
    </>
  ),
  // Sun: a yellow disc with rays.
  2: () => (
    <>
      {Array.from({ length: 12 }, (_, i) => (
        <line
          key={i}
          x1="36"
          y1="2"
          x2="36"
          y2="10"
          stroke="#e8a440"
          strokeWidth="4"
          strokeLinecap="round"
          transform={`rotate(${i * 30} 36 36)`}
        />
      ))}
      <circle cx="36" cy="36" r="22" fill="#f6c343" />
      <circle cx="36" cy="36" r="14" fill="#ffe59a" />
    </>
  ),
  // Earth: a blue globe with green land shapes.
  3: () => (
    <>
      <circle cx="36" cy="36" r="32" fill="#4fa27e" />
      <circle cx="36" cy="36" r="26" fill="#3b7fc4" />
      <ellipse cx="28" cy="30" rx="9" ry="12" fill="#5fb865" />
      <ellipse cx="44" cy="44" rx="6" ry="8" fill="#5fb865" />
    </>
  ),
  // Moon: a pale grey disc with a few craters.
  1: () => (
    <>
      <circle cx="36" cy="36" r="32" fill="#3e8f92" />
      <circle cx="36" cy="36" r="26" fill="#d9dadb" />
      <circle cx="30" cy="30" r="5" fill="#b4b6b9" />
      <circle cx="44" cy="42" r="4" fill="#b4b6b9" />
      <circle cx="40" cy="26" r="2.5" fill="#b4b6b9" />
    </>
  ),
  // Meteorite: a rust-red ring around a brown rock.
  0: () => (
    <>
      <circle cx="36" cy="36" r="32" fill="#c8573a" />
      <circle cx="36" cy="36" r="26" fill="#6b4a3a" />
      <circle cx="29" cy="31" r="4" fill="#4a3228" />
      <circle cx="43" cy="42" r="5" fill="#4a3228" />
      <circle cx="41" cy="28" r="2.5" fill="#4a3228" />
    </>
  ),
};
