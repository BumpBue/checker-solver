import React from 'react';

interface PieceSvgProps {
  piece: number; // 1 = Red Man, 2 = Red King, -1 = Black Man, -2 = Black King
  className?: string;
}

export function PieceSvg({ piece, className = 'w-full h-full' }: PieceSvgProps) {
  if (!piece || piece === 0) return null;
  const isRed = piece > 0;
  const isKing = Math.abs(piece) === 2;

  const outerHalo = isRed ? 'rgba(254, 202, 202, 0.25)' : 'rgba(203, 213, 225, 0.35)';
  const baseOuter = isRed ? '#991b1b' : '#090d16';
  const baseMid = isRed ? '#dc2626' : '#182234';
  const rimStroke = isRed ? '#691212' : '#020617';
  const highlightRing = isRed ? '#fecaca' : '#cbd5e1';
  const innerRecess = isRed ? '#b91c1c' : '#0c121e';
  const crownFill = isRed ? '#fef08a' : '#fcd34d';
  const crownAccent = isRed ? '#fde047' : '#f59e0b';
  const crownStroke = isRed ? '#7c2d12' : '#78350f';

  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      {/* Soft contact drop shadow */}
      <ellipse cx="50" cy="56.5" rx="41.5" ry="39" fill="rgba(0, 0, 0, 0.5)" />

      {/* Subtle outer contrast halo so dark pieces pop cleanly on Slate Dark & Wood */}
      <circle cx="50" cy="50" r="41.5" fill="none" stroke={outerHalo} strokeWidth="1.8" />

      {/* Lower 3D cylinder lip */}
      <circle
        cx="50"
        cy="52"
        r="40"
        fill={baseOuter}
        stroke={rimStroke}
        strokeWidth="3.2"
      />

      {/* Top main disc face */}
      <circle
        cx="50"
        cy="48.5"
        r="39.5"
        fill={baseMid}
        stroke={rimStroke}
        strokeWidth="2.8"
      />

      {/* Top specular highlight arc */}
      <path
        d="M 18 36.5 A 35 35 0 0 1 82 36.5"
        fill="none"
        stroke={highlightRing}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeOpacity={isRed ? '0.6' : '0.52'}
      />

      {/* Concentric tournament ridge */}
      <circle
        cx="50"
        cy="48.5"
        r="30.5"
        fill={innerRecess}
        stroke={highlightRing}
        strokeWidth="2"
        strokeOpacity={isRed ? '0.48' : '0.45'}
      />

      {/* Inner medallion disc */}
      <circle
        cx="50"
        cy="48.5"
        r="23.5"
        fill={baseMid}
        stroke={highlightRing}
        strokeWidth="1.4"
        strokeOpacity="0.34"
      />

      {/* Distinct King Crown Emblem */}
      {isKing && (
        <g transform="translate(50, 49.5)">
          {/* Subtle dark backing for crown contrast */}
          <path
            d="M -17 9 L -20 -8 L -9 1 L 0 -14 L 9 1 L 20 -8 L 17 9 Z"
            fill="rgba(0, 0, 0, 0.35)"
            transform="translate(0, 1.8)"
          />
          <path
            d="M -17 9 L -20 -8 L -9 1 L 0 -14 L 9 1 L 20 -8 L 17 9 Z"
            fill={crownFill}
            stroke={crownStroke}
            strokeWidth="2.1"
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
