// Glyphs for the course and unit pages, drawn for CloneAcademy. They follow Khan's shapes loosely; none is Khan's artwork.

type IconProps = { size?: number; className?: string };

export function CrownIcon({ size = 14 }: IconProps) {
  return (
    <svg width={size} height={size * 0.7} viewBox="0 0 14 10" aria-hidden focusable="false">
      <path d="M1 9.5 1.6 3.2 4.6 5.8 7 1 9.4 5.8 12.4 3.2 13 9.5z" fill="currentColor" />
    </svg>
  );
}

export function BoltIcon({ size = 12 }: IconProps) {
  return (
    <svg width={size} height={size * 1.2} viewBox="0 0 10 12" aria-hidden focusable="false">
      <path d="M6.2 0 0.4 6.9h3.9L3.4 12l6.2-7.3H5.7z" fill="currentColor" />
    </svg>
  );
}

export function StarIcon({ size = 14 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 14 14" aria-hidden focusable="false">
      <path d="M7 .6l1.9 4.2 4.5.5-3.4 3 1 4.5L7 10.5 3 12.8l1-4.5L.6 5.3l4.5-.5z" fill="currentColor" />
    </svg>
  );
}

export function HomeIcon({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden focusable="false">
      <path d="M8 1.5 1.5 7.2h1.8V14h3.6v-4h2.2v4h3.6V7.2h1.8z" fill="currentColor" />
    </svg>
  );
}

export function SparkleIcon({ size = 16 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden focusable="false">
      <path
        d="M7 2.2c.4 2.6 1.4 3.6 4 4-2.6.4-3.6 1.4-4 4-.4-2.6-1.4-3.6-4-4 2.6-.4 3.6-1.4 4-4zM12.2 9.4c.2 1.2.7 1.7 1.9 1.9-1.2.2-1.7.7-1.9 1.9-.2-1.2-.7-1.7-1.9-1.9 1.2-.2 1.7-.7 1.9-1.9z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PlayIcon({ size = 10 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 10 10" aria-hidden focusable="false">
      <path d="M2 .8 9 5 2 9.2z" fill="currentColor" />
    </svg>
  );
}

export function ArticleIcon({ size = 12 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden focusable="false">
      <path d="M2 .8h5.6L10 3.2V11.2H2z" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M4 6h4M4 8.4h4" stroke="currentColor" strokeWidth="1.1" />
    </svg>
  );
}

export function BookIcon({ size = 20 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden focusable="false">
      <path
        d="M1.5 3.5c2.6-1 5.2-.8 8.5 1.2v12.3c-3.3-2-5.9-2.2-8.5-1.2zM18.5 3.5c-2.6-1-5.2-.8-8.5 1.2v12.3c3.3-2 5.9-2.2 8.5-1.2z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Stand-in course mark when Khan's course icon is missing: a neutral disc split by two lines. */
export function CourseDisc({ size = 46 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 46 46" aria-hidden focusable="false">
      <circle cx="23" cy="23" r="22" fill="#5aa9c8" />
      <path d="M23 23 5 9M23 23l18-14M23 23 23 45" stroke="#2f7ea3" strokeWidth="1.6" fill="none" />
    </svg>
  );
}
