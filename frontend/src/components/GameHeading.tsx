import type { ReactNode } from "react";

export function GameHeading({
  title,
  children,
  football = false,
}: {
  title: string;
  children?: ReactNode;
  football?: boolean;
}) {
  return (
    <header className="game-heading">
      <h2>{title}</h2>
      {children}
      <svg className="game-art" viewBox="0 0 300 144" fill="none" stroke="currentColor" aria-hidden="true">
        {football ? (
          <g transform="rotate(-18 160 72)" strokeWidth="2">
            <path d="M66 -70 V214 M284 -70 V214 M66 -55 H284 V196 H66" />
            <circle cx="66" cy="72" r="36" />
            <circle cx="66" cy="72" r="3" fill="currentColor" />
            <path d="M284 5 H214 V139 H284 M284 40 H260 V104 H284 M214 44 Q188 72 214 100" />
            <circle cx="239" cy="72" r="3" fill="currentColor" />
            <path d="M117 102 Q120 43 159 32 T244 50" strokeDasharray="5 6" />
            <path d="m233 49 12 2 -4 -12 M108 96l16 16m0 -16 -16 16M161 67l14 14m0 -14 -14 14" strokeWidth="3" />
          </g>
        ) : (
          <g strokeWidth="3">
            <circle cx="106" cy="116" r="58" />
            <circle cx="106" cy="116" r="42" />
            <circle cx="209" cy="31" r="72" />
            <circle cx="209" cy="31" r="54" />
            <path d="m209 0 9 20 22 3 -16 16 4 22 -19 -11 -20 11 4 -22 -16 -16 22 -3Z" />
            <circle cx="281" cy="148" r="58" />
          </g>
        )}
      </svg>
    </header>
  );
}
