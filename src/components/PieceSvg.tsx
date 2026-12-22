import React from 'react';

interface PieceSvgProps {
  piece: number; // 1 = Red Man, 2 = Red King, -1 = Black Man, -2 = Black King
  className?: string;
}

export function PieceSvg({ piece, className = 'w-full h-full' }: PieceSvgProps) {
  if (!piece || piece === 0) return null;
  const isRed = piece > 0;
  const isKing = Math.abs(piece) === 2;

  const baseOuter = isRed ? '#b91c1c' : '#0f172a';
  const baseMid = isRed ? '#dc2626' : '#1e293b';
  const rimStroke = isRed ? '#7f1d1d' : '#020617';
  const highlightRing = isRed ? '#fca5a5' : '#94a3b8';
  const innerRecess = isRed ? '#991b1b' : '#090d16';
  const crownFill = isRed ? '#fef08a' : '#fbbf24';
  const crownAccent = isRed ? '#fde047' : '#f59e0b';
  const crownStroke = isRed ? '#92400e' : '#78350f';

  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      {/* Ground contact shadow */}
      <ellipse cx="50" cy="56" rx="41" ry="39" fill="rgba(0, 0, 0, 0.45)" />

      {/* Lower 3D cylinder lip */}
      <circle
        cx="50"
        cy="52"
        r="40"
        fill={baseOuter}
        stroke={rimStroke}
        strokeWidth="3.5"
      />

      {/* Top main disc face */}
      <circle
        cx="50"
        cy="48.5"
        r="39.5"
        fill={baseMid}
        stroke={rimStroke}
        strokeWidth="3"
      />

      {/* Top specular highlight arc */}
      <path
        d="M 18 37 A 35 35 0 0 1 82 37"
        fill="none"
        stroke={highlightRing}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeOpacity="0.55"
      />

      {/* Concentric tournament ridge */}
      <circle
        cx="50"
        cy="48.5"
        r="30.5"
        fill={innerRecess}
        stroke={highlightRing}
        strokeWidth="2"
        strokeOpacity="0.5"
      />

      {/* Inner medallion disc */}
      <circle
        cx="50"
        cy="48.5"
        r="23.5"
        fill={baseMid}
        stroke={highlightRing}
        strokeWidth="1.4"
        strokeOpacity="0.35"
      />

      {/* Distinct King Crown Emblem */}
      {isKing && (
        <g transform="translate(50, 49.5)">
          {/* Outer crown silhouette */}
          <path
            d="M -17 9 L -20 -8 L -9 1 L 0 -14 L 9 1 L 20 -8 L 17 9 Z"
            fill={crownFill}
            stroke={crownStroke}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          {/* Crown jewel pips */}
          <circle cx="-20" cy="-10" r="2.3" fill={crownAccent} stroke={crownStroke} strokeWidth="1.2" />
          <circle cx="0" cy="-16" r="2.6" fill={crownAccent} stroke={crownStroke} strokeWidth="1.2" />
          <circle cx="20" cy="-10" r="2.3" fill={crownAccent} stroke={crownStroke} strokeWidth="1.2" />
          {/* Crown base band */}
          <rect
            x="-16.5"
            y="10.5"
            width="33"
            height="4.2"
            rx="1.6"
            fill={crownAccent}
            stroke={crownStroke}
            strokeWidth="1.6"
          />
        </g>
      )}
    </svg>
  );
}
