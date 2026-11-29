import React from 'react';

interface PieceSvgProps {
  piece: number; // 1 = Red Man, 2 = Red King, -1 = Black Man, -2 = Black King
  className?: string;
}

export function PieceSvg({ piece, className = 'w-full h-full' }: PieceSvgProps) {
  if (piece === 0) return null;
  const isRed = piece > 0;
  const isKing = Math.abs(piece) === 2;

  const baseFill = isRed ? '#dc2626' : '#1e293b';
  const rimStroke = isRed ? '#991b1b' : '#0f172a';
  const highlightRing = isRed ? '#f87171' : '#64748b';
  const innerFill = isRed ? '#b91c1c' : '#0f172a';
  const crownColor = isRed ? '#fef08a' : '#fbbf24';
  const crownStroke = isRed ? '#b45309' : '#92400e';

  return (
    <svg
      viewBox="0 0 100 100"
      className={className}
      aria-hidden="true"
    >
      {/* Drop shadow */}
      <circle cx="50" cy="54" r="40" fill="rgba(0,0,0,0.45)" />
      {/* Outer beveled rim */}
      <circle
        cx="50"
        cy="50"
        r="40"
        fill={baseFill}
        stroke={rimStroke}
        strokeWidth="4"
      />
      {/* Concentric ridge */}
      <circle
        cx="50"
        cy="50"
        r="32"
        fill={innerFill}
        stroke={highlightRing}
        strokeWidth="2.5"
        strokeOpacity="0.65"
      />
      {/* Inner recessed disc */}
      <circle
        cx="50"
        cy="50"
        r="24"
        fill={baseFill}
        stroke={highlightRing}
        strokeWidth="1.5"
        strokeOpacity="0.4"
      />
      {/* King Crown Vector */}
      {isKing && (
        <g transform="translate(50, 51)">
          <path
            d="M -18 10 L -21 -8 L -9 1 L 0 -14 L 9 1 L 21 -8 L 18 10 Z"
            fill={crownColor}
            stroke={crownStroke}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <rect
            x="-17"
            y="11"
            width="34"
            height="4"
            rx="1.5"
            fill={crownColor}
            stroke={crownStroke}
            strokeWidth="1.5"
          />
        </g>
      )}
    </svg>
  );
}
