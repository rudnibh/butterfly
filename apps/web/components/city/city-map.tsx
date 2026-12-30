'use client';
import type { DistrictSummary } from '@/lib/types';
import { SHARED_LAYOUT, type DistrictId } from './procedural';
import { colorForLayer, type VisualizationLayer } from './quality';

interface MapProps {
  layer?: VisualizationLayer;
  districtSnapshot?: Record<string, Partial<DistrictSummary>>;
  selectedDistrict?: DistrictId | null;
  onSelectDistrict?: (id: DistrictId) => void;
  traffic?: number;
  activity?: number;
}

const toSvgX = (x: number) => 300 + x * 40;
const toSvgY = (z: number) => 300 + z * 40;

export function CityMap({
  layer = 'standard',
  districtSnapshot,
  selectedDistrict,
  onSelectDistrict,
  traffic = 0,
  activity = 0,
}: MapProps) {
  return (
    <svg
      className="map-city"
      viewBox="0 0 600 600"
      role="img"
      aria-label="Synthetic city 2D map showing districts, river, bridge, roads, and computed layer shading."
    >
      <rect x="20" y="20" width="560" height="560" rx="18" fill="#101725" stroke="#ffffff14" />

      {/* District footprints for clicking */}
      {SHARED_LAYOUT.districts.map((d) => {
        const x = toSvgX(d.bounds.minX);
        const y = toSvgY(d.bounds.minZ);
        const w = (d.bounds.maxX - d.bounds.minX) * 40;
        const h = (d.bounds.maxZ - d.bounds.minZ) * 40;
        const selected = selectedDistrict === d.id;
        return (
          <g
            key={d.id}
            style={{ cursor: onSelectDistrict ? 'pointer' : 'default' }}
            onClick={() => onSelectDistrict?.(d.id)}
          >
            <rect
              x={x}
              y={y}
              width={w}
              height={h}
              rx="8"
              fill={selected ? '#b8a1ff18' : '#18223455'}
              stroke={selected ? '#b8a1ff' : '#ffffff14'}
              strokeWidth={selected ? 2 : 1}
              strokeDasharray={selected ? undefined : '4 4'}
            />
          </g>
        );
      })}

      {/* River & bridge */}
      <path
        d={`M${toSvgX(SHARED_LAYOUT.riverX)} 24 C${toSvgX(SHARED_LAYOUT.riverX - 0.12)} 200, ${toSvgX(SHARED_LAYOUT.riverX + 0.12)} 400, ${toSvgX(SHARED_LAYOUT.riverX)} 576`}
        stroke="#4f99b8"
        strokeWidth="30"
        fill="none"
        opacity="0.7"
      />
      <rect x={toSvgX(SHARED_LAYOUT.riverX - 0.75)} y={toSvgY(-0.9)} width="60" height="24" rx="3" fill="#4f5b73" />
      <rect x={toSvgX(SHARED_LAYOUT.riverX - 0.75)} y={toSvgY(1.5)} width="60" height="20" rx="3" fill="#4f5b73" />

      {/* Roads */}
      {SHARED_LAYOUT.roadsX.map((rx) => (
        <line key={`rx-${rx}`} x1={toSvgX(rx)} x2={toSvgX(rx)} y1="30" y2="570" stroke="#2c374c" strokeWidth="3" />
      ))}
      {SHARED_LAYOUT.roadsZ.map((rz) => (
        <line key={`rz-${rz}`} x1="30" x2="570" y1={toSvgY(rz)} y2={toSvgY(rz)} stroke="#2c374c" strokeWidth="3" />
      ))}

      {/* Bike corridor highlight */}
      <line
        x1={toSvgX(-4.9)}
        x2={toSvgX(1.5)}
        y1={toSvgY(1.8)}
        y2={toSvgY(1.8)}
        stroke="#7de8c2"
        strokeWidth={layer === 'green' ? 4 : 2}
        strokeDasharray="6 5"
        opacity={layer === 'green' ? 0.9 : 0.45}
      />

      {/* Parks */}
      {SHARED_LAYOUT.parks.map((p, i) => (
        <rect
          key={`pk-${i}`}
          x={toSvgX(p.x - p.w / 2)}
          y={toSvgY(p.z - p.d / 2)}
          width={p.w * 40}
          height={p.d * 40}
          rx="4"
          fill="#3f7865"
          opacity={layer === 'green' ? 0.95 : 0.75}
        />
      ))}

      {/* Buildings */}
      {SHARED_LAYOUT.buildings.map((b, i) => {
        const fill = colorForLayer(layer, districtSnapshot?.[b.district], b.color, traffic, activity);
        return (
          <rect
            key={`b-${i}`}
            x={toSvgX(b.x - b.w / 2)}
            y={toSvgY(b.z - b.d / 2)}
            width={b.w * 40}
            height={b.d * 40}
            rx="2"
            fill={fill}
            opacity={selectedDistrict && selectedDistrict !== b.district ? 0.42 : 0.92}
            style={{ cursor: onSelectDistrict ? 'pointer' : 'default' }}
            onClick={() => onSelectDistrict?.(b.district)}
          />
        );
      })}

      {/* Transit hub markers */}
      {SHARED_LAYOUT.transitStops.map((s, i) => (
        <circle
          key={`ts-${i}`}
          cx={toSvgX(s.x)}
          cy={toSvgY(s.z)}
          r={layer === 'transit' ? 7 : 5}
          fill="#82d8f8"
          stroke="#07090f"
          strokeWidth="2"
        />
      ))}

      {/* District labels */}
      {SHARED_LAYOUT.districts.map((d) => {
        const label = d.name.split(' ')[0].toUpperCase();
        const lx = toSvgX(d.center[0]);
        const ly = toSvgY(d.bounds.maxZ - 0.35);
        const pillW = Math.max(58, label.length * 8.4 + 14);
        return (
          <g key={`lbl-${d.id}`} style={{ pointerEvents: 'none' }}>
            <rect
              x={lx - pillW / 2}
              y={ly - 13}
              width={pillW}
              height={18}
              rx="9"
              fill="#07090fe0"
              stroke={selectedDistrict === d.id ? '#b8a1ff' : '#ffffff22'}
              strokeWidth="1"
            />
            <text
              x={lx}
              y={ly}
              textAnchor="middle"
              fill={selectedDistrict === d.id ? '#f2f4fa' : '#d5dcf0'}
              fontSize="10"
              fontFamily="IBM Plex Mono, monospace"
              letterSpacing="0.8"
            >
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
