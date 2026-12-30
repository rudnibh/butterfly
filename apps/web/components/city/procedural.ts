export type DistrictId = 'civic-core' | 'midtown' | 'westside' | 'harbor' | 'north-ridge';

export interface DistrictGeo {
  id: DistrictId;
  name: string;
  kind: string;
  center: [number, number];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  cameraTarget: [number, number, number];
  cameraPos: [number, number, number];
  accent: string;
}

export interface BuildingSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  district: DistrictId;
  kind: 'commercial' | 'residential' | 'civic' | 'mixed';
  color: string;
  hasCrown: boolean;
  windowY: number;
}

export interface TreeSpec {
  x: number;
  z: number;
  scale: number;
  variant: 'cone' | 'canopy';
  district: DistrictId;
  phase: number;
}

export interface ParkSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  district: DistrictId;
}

export interface TransitStopSpec {
  x: number;
  z: number;
  district: DistrictId;
}

export interface CityLayout {
  districts: DistrictGeo[];
  buildings: BuildingSpec[];
  trees: TreeSpec[];
  parks: ParkSpec[];
  transitStops: TransitStopSpec[];
  roadsX: number[];
  roadsZ: number[];
  riverX: number;
}

export const DISTRICT_GEO: DistrictGeo[] = [
  {
    id: 'civic-core',
    name: 'Civic Core',
    kind: 'Civic & university',
    center: [-0.8, 0.2],
    bounds: { minX: -2.9, maxX: 1.4, minZ: -2.1, maxZ: 2.3 },
    cameraTarget: [-0.8, 0.8, 0.2],
    cameraPos: [5.5, 6.2, 6.5],
    accent: '#b8a1ff',
  },
  {
    id: 'midtown',
    name: 'Midtown Commercial',
    kind: 'Commercial towers',
    center: [-0.6, -4.1],
    bounds: { minX: -3.2, maxX: 2.1, minZ: -6.4, maxZ: -2.1 },
    cameraTarget: [-0.6, 1.4, -4.1],
    cameraPos: [6.8, 7.6, 2.8],
    accent: '#91a7ff',
  },
  {
    id: 'westside',
    name: 'Westside Commons',
    kind: 'Mixed & parks',
    center: [-4.9, 0.8],
    bounds: { minX: -6.8, maxX: -2.9, minZ: -3.0, maxZ: 5.8 },
    cameraTarget: [-4.9, 0.5, 0.8],
    cameraPos: [-11.5, 6.5, 7.8],
    accent: '#7de8c2',
  },
  {
    id: 'harbor',
    name: 'Harbor Residential',
    kind: 'Waterfront residential',
    center: [4.8, 0.2],
    bounds: { minX: 2.9, maxX: 6.7, minZ: -5.8, maxZ: 5.8 },
    cameraTarget: [4.8, 0.5, 0.2],
    cameraPos: [12.0, 6.8, 7.2],
    accent: '#82d8f8',
  },
  {
    id: 'north-ridge',
    name: 'North Ridge',
    kind: 'Outer residential',
    center: [-0.2, 4.6],
    bounds: { minX: -2.9, maxX: 2.1, minZ: 2.3, maxZ: 6.4 },
    cameraTarget: [-0.2, 0.5, 4.6],
    cameraPos: [6.2, 6.6, 11.4],
    accent: '#f7ce83',
  },
];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function classifyDistrict(x: number, z: number): DistrictId {
  if (x >= 2.2) return 'harbor';
  if (x < -2.9) return 'westside';
  if (z < -2.1) return 'midtown';
  if (z > 2.3) return 'north-ridge';
  return 'civic-core';
}

export function generateCityLayout(seed = 2026): CityLayout {
  const rand = mulberry32(seed);
  const riverX = 2.45;
  const roadsX = [-5.4, -3.0, -0.6, 1.5, 3.6, 5.7];
  const roadsZ = [-5.4, -3.0, -0.6, 1.8, 4.2, 6.0];

  const buildings: BuildingSpec[] = [];
  const parks: ParkSpec[] = [];
  const trees: TreeSpec[] = [];

  const gridCount = 12;
  const step = 1.06;
  const offset = (gridCount - 1) / 2;

  for (let gx = 0; gx < gridCount; gx++) {
    for (let gz = 0; gz < gridCount; gz++) {
      const x = (gx - offset) * step;
      const z = (gz - offset) * step;

      // Leave clear channel for the river (except bridge lanes around z ≈ -0.6 and z ≈ 1.8)
      if (Math.abs(x - riverX) < 0.85) continue;

      const district = classifyDistrict(x, z);
      const r = rand();

      // Dedicated green commons in Westside and scattered pocket parks elsewhere
      const isPark =
        (district === 'westside' && r < 0.34) ||
        (district === 'civic-core' && gx === 4 && gz === 6) ||
        (district === 'north-ridge' && r < 0.16) ||
        (district === 'harbor' && r < 0.18) ||
        (district === 'midtown' && r < 0.08);

      if (isPark) {
        parks.push({ x, z, w: 0.9, d: 0.9, district });
        const treeCount = 2 + Math.floor(rand() * 3);
        for (let t = 0; t < treeCount; t++) {
          trees.push({
            x: x + (rand() - 0.5) * 0.55,
            z: z + (rand() - 0.5) * 0.55,
            scale: 0.65 + rand() * 0.65,
            variant: rand() > 0.42 ? 'cone' : 'canopy',
            district,
            phase: rand() * Math.PI * 2,
          });
        }
        continue;
      }

      // Compute architectural typology & height by district
      let kind: BuildingSpec['kind'] = 'residential';
      let h = 0.55 + rand() * 0.85;
      let w = 0.56 + rand() * 0.2;
      let d = 0.56 + rand() * 0.2;
      let color = '#5e6d88';
      let hasCrown = false;

      if (district === 'midtown') {
        kind = 'commercial';
        const distCenter = Math.hypot(x + 0.6, z + 4.1);
        h = 1.6 + Math.max(0, 2.3 - distCenter * 0.45) + rand() * 1.4;
        w = 0.54 + rand() * 0.22;
        d = 0.54 + rand() * 0.22;
        color = ['#5b6985', '#7485a3', '#8c8fae', '#667896'][Math.floor(rand() * 4)];
        hasCrown = h > 2.8;
      } else if (district === 'civic-core') {
        kind = r < 0.45 ? 'civic' : 'mixed';
        h = kind === 'civic' ? 1.15 + rand() * 1.25 : 1.3 + rand() * 1.5;
        w = kind === 'civic' ? 0.72 : 0.6 + rand() * 0.16;
        d = kind === 'civic' ? 0.72 : 0.6 + rand() * 0.16;
        color = ['#787fa3', '#8c8eb8', '#687996', '#9a97c2'][Math.floor(rand() * 4)];
        hasCrown = h > 2.1;
      } else if (district === 'westside') {
        kind = 'mixed';
        h = 0.55 + rand() * 0.95;
        color = ['#556e7d', '#627c8c', '#587482', '#6a8291'][Math.floor(rand() * 4)];
        if (rand() < 0.45) {
          trees.push({
            x: x + (rand() > 0.5 ? 0.42 : -0.42),
            z: z + (rand() - 0.5) * 0.35,
            scale: 0.5 + rand() * 0.35,
            variant: 'canopy',
            district,
            phase: rand() * Math.PI * 2,
          });
        }
      } else if (district === 'harbor') {
        kind = 'residential';
        h = 0.5 + rand() * 1.05;
        color = ['#5c718c', '#6a829d', '#738ca6', '#566b85'][Math.floor(rand() * 4)];
      } else {
        kind = 'residential';
        h = 0.45 + rand() * 0.85;
        color = ['#606c85', '#6e7c94', '#7d839e', '#58647d'][Math.floor(rand() * 4)];
      }

      buildings.push({
        x,
        z,
        w,
        d,
        h,
        district,
        kind,
        color,
        hasCrown,
        windowY: 0.16 + h * (0.55 + rand() * 0.25),
      });
    }
  }

  const transitStops: TransitStopSpec[] = [
    { x: -3.0, z: -0.6, district: 'westside' },
    { x: -0.6, z: -0.6, district: 'civic-core' },
    { x: -0.6, z: -3.6, district: 'midtown' },
    { x: 4.1, z: -0.6, district: 'harbor' },
    { x: -0.6, z: 4.2, district: 'north-ridge' },
  ];

  return { districts: DISTRICT_GEO, buildings, trees, parks, transitStops, roadsX, roadsZ, riverX };
}

export const SHARED_LAYOUT = generateCityLayout(2026);
