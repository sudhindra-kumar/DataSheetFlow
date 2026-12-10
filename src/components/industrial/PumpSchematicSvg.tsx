import { motion } from 'motion/react';
import { MACHINED_EASE } from './IndustrialPrimitives';

interface HeroSchematicProps {
  className?: string;
}

/**
 * Machined technical blueprint SVG: centrifugal pump sectional geometry + H-Q operating envelope.
 * Animates via GPU-composited opacity/transform and clean SVG pathLength draws.
 */
export function HeroPumpSchematicSvg({ className = '' }: HeroSchematicProps) {
  return (
    <svg
      viewBox="0 0 560 360"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Centrifugal pump P-101A sectional schematic and H-Q duty curve"
      className={`w-full h-auto ${className}`}
    >
      {/* Fine engineering coordinate grid */}
      <defs>
        <pattern id="dsf-hero-grid" width="28" height="28" patternUnits="userSpaceOnUse">
          <path
            d="M 28 0 L 0 0 0 28"
            fill="none"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="1"
          />
        </pattern>
      </defs>
      <rect width="560" height="360" fill="url(#dsf-hero-grid)" />

      {/* Frame crosshairs */}
      <path d="M 16 16 H 36 M 16 16 V 36" stroke="#E85D04" strokeWidth="1.25" />
      <path d="M 544 16 H 524 M 544 16 V 36" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
      <path d="M 16 344 H 36 M 16 344 V 324" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
      <path d="M 544 344 H 524 M 544 344 V 324" stroke="#E85D04" strokeWidth="1.25" />

      {/* Left: Centrifugal Volute & Impeller Sectional Diagram */}
      <g transform="translate(36, 48)">
        {/* Centerlines */}
        <line
          x1="0"
          y1="132"
          x2="250"
          y2="132"
          stroke="rgba(255,255,255,0.18)"
          strokeWidth="1"
          strokeDasharray="6 4"
        />
        <line
          x1="115"
          y1="10"
          x2="115"
          y2="255"
          stroke="rgba(255,255,255,0.18)"
          strokeWidth="1"
          strokeDasharray="6 4"
        />

        {/* Discharge flange vertical */}
        <motion.path
          d="M 162 22 H 204 M 168 22 V 62 M 198 22 V 82"
          stroke="#9AA4B0"
          strokeWidth="1.5"
          initial={{ pathLength: 0, opacity: 0.4 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{ duration: 0.7, ease: MACHINED_EASE }}
        />

        {/* Outer volute casing */}
        <motion.circle
          cx="115"
          cy="132"
          r="84"
          stroke="#F3F5F7"
          strokeWidth="1.75"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.85, ease: MACHINED_EASE }}
        />
        <circle
          cx="115"
          cy="132"
          r="70"
          stroke="rgba(255,255,255,0.22)"
          strokeWidth="1"
          strokeDasharray="3 3"
        />

        {/* Suction inlet flange left */}
        <motion.path
          d="M 8 98 V 166 M 8 108 H 36 M 8 156 H 36"
          stroke="#9AA4B0"
          strokeWidth="1.5"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.65, delay: 0.15, ease: MACHINED_EASE }}
        />

        {/* Impeller vanes (6 precision curved blades) */}
        <motion.g
          initial={{ opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.6, delay: 0.25, ease: MACHINED_EASE }}
          style={{ transformOrigin: '115px 132px' }}
        >
          <circle cx="115" cy="132" r="52" stroke="#E85D04" strokeWidth="1.4" />
          <circle cx="115" cy="132" r="20" stroke="#F3F5F7" strokeWidth="1.4" fill="#171C21" />
          <circle cx="115" cy="132" r="7" fill="#E85D04" />
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <path
              key={deg}
              d="M 115 112 Q 138 104 156 88"
              stroke="#E85D04"
              strokeWidth="1.35"
              transform={`rotate(${deg} 115 132)`}
            />
          ))}
        </motion.g>

        {/* Dimension callouts */}
        <text
          x="166"
          y="16"
          fill="#9AA4B0"
          fontFamily="IBM Plex Mono, monospace"
          fontSize="9"
          letterSpacing="0.08em"
        >
          DISCHARGE DN100
        </text>
        <text
          x="0"
          y="72"
          fill="#9AA4B0"
          fontFamily="IBM Plex Mono, monospace"
          fontSize="9"
          letterSpacing="0.08em"
        >
          SUCTION DN150
        </text>
        <text
          x="115"
          y="246"
          textAnchor="middle"
          fill="#F3F5F7"
          fontFamily="IBM Plex Mono, monospace"
          fontSize="9.5"
          letterSpacing="0.1em"
        >
          FIG 1.1 // IMPELLER Ø285 MM
        </text>
      </g>

      {/* Right: H-Q Performance & BEP Duty Curve */}
      <g transform="translate(310, 56)">
        <rect
          x="0"
          y="0"
          width="216"
          height="236"
          fill="#0E1114"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="1"
        />
        <text
          x="14"
          y="22"
          fill="#9AA4B0"
          fontFamily="IBM Plex Mono, monospace"
          fontSize="9"
          letterSpacing="0.12em"
        >
          H-Q PERFORMANCE ENVELOPE
        </text>

        {/* Axes */}
        <line x1="34" y1="42" x2="34" y2="196" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
        <line x1="34" y1="196" x2="196" y2="196" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />

        {/* Horizontal gridlines */}
        {[72, 104, 136, 168].map((y) => (
          <line
            key={y}
            x1="34"
            y1={y}
            x2="196"
            y2={y}
            stroke="rgba(255,255,255,0.07)"
            strokeWidth="1"
          />
        ))}

        {/* Pump Curve (Q vs H) */}
        <motion.path
          d="M 38 66 Q 112 72 188 158"
          stroke="#F3F5F7"
          strokeWidth="2"
          fill="none"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.85, delay: 0.2, ease: MACHINED_EASE }}
        />

        {/* System Resistance Curve */}
        <motion.path
          d="M 38 176 Q 116 154 186 78"
          stroke="#9AA4B0"
          strokeWidth="1.25"
          strokeDasharray="4 3"
          fill="none"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.8, delay: 0.35, ease: MACHINED_EASE }}
        />

        {/* BEP Operating Point Marker */}
        <line
          x1="126"
          y1="104"
          x2="126"
          y2="196"
          stroke="#E85D04"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <line
          x1="34"
          y1="104"
          x2="126"
          y2="104"
          stroke="#E85D04"
          strokeWidth="1"
          strokeDasharray="3 3"
        />
        <circle cx="126" cy="104" r="5" fill="#E85D04" />
        <circle cx="126" cy="104" r="10" stroke="#E85D04" strokeWidth="1" strokeOpacity="0.45" />

        <text
          x="126"
          y="78"
          textAnchor="middle"
          fill="#E85D04"
          fontFamily="IBM Plex Mono, monospace"
          fontSize="9"
          fontWeight="600"
        >
          BEP 84.5%
        </text>
        <text
          x="34"
          y="216"
          fill="#9AA4B0"
          fontFamily="IBM Plex Mono, monospace"
          fontSize="8.5"
        >
          0
        </text>
        <text
          x="196"
          y="216"
          textAnchor="end"
          fill="#9AA4B0"
          fontFamily="IBM Plex Mono, monospace"
          fontSize="8.5"
        >
          FLOW Q (m³/h)
        </text>
      </g>
    </svg>
  );
}

interface MetallurgyCutawaySvgProps {
  activeSubsystem: 'impeller' | 'sealing' | 'hydraulics';
}

/**
 * Interactive cutaway SVG highlighting wetted impeller, API 682 seal chamber, or hydraulic flow path.
 */
export function MetallurgyCutawaySvg({ activeSubsystem }: MetallurgyCutawaySvgProps) {
  const isImpeller = activeSubsystem === 'impeller';
  const isSealing = activeSubsystem === 'sealing';
  const isHydraulics = activeSubsystem === 'hydraulics';

  return (
    <svg
      viewBox="0 0 540 300"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Pump cutaway highlighting wetted metallurgy, shaft sealing, and hydraulic flow"
      className="w-full h-auto"
    >
      {/* Base grid */}
      <rect width="540" height="300" fill="#0E1114" />
      <path
        d="M 0 150 H 540"
        stroke="rgba(255,255,255,0.12)"
        strokeWidth="1"
        strokeDasharray="8 4"
      />

      {/* Casing body outline */}
      <path
        d="M 80 105 H 165 V 55 H 225 V 105 H 255 V 195 H 165 V 210 H 80 V 105 Z"
        stroke={isImpeller ? '#E85D04' : 'rgba(255,255,255,0.45)'}
        strokeWidth={isImpeller ? '2' : '1.4'}
        fill={isImpeller ? 'rgba(232,93,4,0.08)' : 'rgba(255,255,255,0.02)'}
      />

      {/* Impeller inside volute */}
      <path
        d="M 145 78 L 195 95 V 205 L 145 222 V 78 Z"
        stroke={isImpeller ? '#E85D04' : '#F3F5F7'}
        strokeWidth={isImpeller ? '2' : '1.3'}
        fill={isImpeller ? 'rgba(232,93,4,0.16)' : 'rgba(255,255,255,0.04)'}
      />

      {/* Horizontal Drive Shaft */}
      <rect
        x="185"
        y="138"
        width="290"
        height="24"
        stroke="rgba(255,255,255,0.55)"
        strokeWidth="1.4"
        fill="#171C21"
      />

      {/* API 682 Seal Chamber */}
      <rect
        x="255"
        y="112"
        width="76"
        height="76"
        stroke={isSealing ? '#E85D04' : 'rgba(255,255,255,0.45)'}
        strokeWidth={isSealing ? '2' : '1.4'}
        fill={isSealing ? 'rgba(232,93,4,0.14)' : '#171C21'}
      />
      <line
        x1="286"
        y1="112"
        x2="286"
        y2="188"
        stroke={isSealing ? '#E85D04' : '#9AA4B0'}
        strokeWidth="1.5"
      />
      <line
        x1="300"
        y1="112"
        x2="300"
        y2="188"
        stroke={isSealing ? '#E85D04' : '#9AA4B0'}
        strokeWidth="1.5"
      />

      {/* Bearing Housing Frame */}
      <rect
        x="345"
        y="96"
        width="115"
        height="108"
        stroke="rgba(255,255,255,0.3)"
        strokeWidth="1.25"
        fill="rgba(255,255,255,0.02)"
      />
      {/* Bearing elements */}
      <rect x="364" y="122" width="16" height="56" stroke="#9AA4B0" strokeWidth="1.2" />
      <rect x="424" y="122" width="16" height="56" stroke="#9AA4B0" strokeWidth="1.2" />

      {/* Hydraulic flow streamline path */}
      <motion.path
        d="M 35 150 H 150 Q 190 150 195 110 V 26"
        stroke={isHydraulics ? '#E85D04' : 'rgba(255,255,255,0.22)'}
        strokeWidth={isHydraulics ? '2.5' : '1.2'}
        strokeDasharray={isHydraulics ? '0' : '4 4'}
        fill="none"
        animate={{ opacity: isHydraulics ? 1 : 0.45 }}
        transition={{ duration: 0.3, ease: MACHINED_EASE }}
      />

      {/* Zone Callout Badges */}
      <g transform="translate(92, 240)">
        <rect
          width="88"
          height="24"
          fill={isImpeller ? '#E85D04' : '#171C21'}
          stroke={isImpeller ? '#E85D04' : 'rgba(255,255,255,0.2)'}
        />
        <text
          x="44"
          y="15.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="IBM Plex Mono, monospace"
          fontSize="9.5"
          fontWeight="600"
        >
          A · IMPELLER
        </text>
      </g>

      <g transform="translate(248, 240)">
        <rect
          width="90"
          height="24"
          fill={isSealing ? '#E85D04' : '#171C21'}
          stroke={isSealing ? '#E85D04' : 'rgba(255,255,255,0.2)'}
        />
        <text
          x="45"
          y="15.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="IBM Plex Mono, monospace"
          fontSize="9.5"
          fontWeight="600"
        >
          B · API 682
        </text>
      </g>

      <g transform="translate(384, 240)">
        <rect
          width="112"
          height="24"
          fill={isHydraulics ? '#E85D04' : '#171C21'}
          stroke={isHydraulics ? '#E85D04' : 'rgba(255,255,255,0.2)'}
        />
        <text
          x="56"
          y="15.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="IBM Plex Mono, monospace"
          fontSize="9.5"
          fontWeight="600"
        >
          C · HYDRAULICS
        </text>
      </g>
    </svg>
  );
}
