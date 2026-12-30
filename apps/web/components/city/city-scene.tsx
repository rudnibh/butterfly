'use client';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import * as THREE from 'three';
import type { DistrictSummary } from '@/lib/types';
import { SHARED_LAYOUT, type DistrictId } from './procedural';
import {
  CAMERA_VIEWS,
  colorForLayer,
  MOOD_PALETTES,
  QUALITY_CONFIGS,
  type CameraPreset,
  type LightingMood,
  type QualityPreset,
  type VisualizationLayer,
} from './quality';

export interface CitySceneProps {
  traffic: number;
  transitShare?: number;
  activeShare?: number;
  activity?: number;
  ghostTraffic?: number | null;
  ghostOpacity?: number;
  running?: boolean;
  layer?: VisualizationLayer;
  mood?: LightingMood;
  quality?: QualityPreset;
  cameraPreset?: CameraPreset;
  resetNonce?: number;
  heroMode?: boolean;
  selectedDistrict?: DistrictId | null;
  onSelectDistrict?: (id: DistrictId) => void;
  districtSnapshot?: Record<string, Partial<DistrictSummary>>;
  onFpsSample?: (fps: number) => void;
}

function Buildings({
  layer,
  districtSnapshot,
  selectedDistrict,
  onSelectDistrict,
  traffic,
  activity,
  shadows,
}: {
  layer: VisualizationLayer;
  districtSnapshot?: Record<string, Partial<DistrictSummary>>;
  selectedDistrict?: DistrictId | null;
  onSelectDistrict?: (id: DistrictId) => void;
  traffic: number;
  activity: number;
  shadows: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const windowRef = useRef<THREE.InstancedMesh>(null);
  const crownRef = useRef<THREE.InstancedMesh>(null);
  const buildings = SHARED_LAYOUT.buildings;
  const crowns = useMemo(() => buildings.filter((b) => b.hasCrown), [buildings]);

  useEffect(() => {
    if (!ref.current || !windowRef.current) return;
    const obj = new THREE.Object3D();
    const color = new THREE.Color();
    buildings.forEach((b, i) => {
      obj.position.set(b.x, b.h / 2 + 0.14, b.z);
      obj.rotation.set(0, 0, 0);
      obj.scale.set(b.w, b.h, b.d);
      obj.updateMatrix();
      ref.current!.setMatrixAt(i, obj.matrix);

      const baseHex = colorForLayer(layer, districtSnapshot?.[b.district], b.color, traffic, activity);
      color.set(baseHex);
      if (selectedDistrict && selectedDistrict !== b.district) {
        color.multiplyScalar(0.5);
      }
      ref.current!.setColorAt(i, color);

      // Subtle glowing window band on front face
      obj.position.set(b.x, b.windowY, b.z + b.d / 2 + 0.008);
      obj.scale.set(b.w * 0.62, 0.055, 1);
      obj.updateMatrix();
      windowRef.current!.setMatrixAt(i, obj.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
    windowRef.current.instanceMatrix.needsUpdate = true;
  }, [buildings, layer, districtSnapshot, selectedDistrict, traffic, activity]);

  useEffect(() => {
    if (!crownRef.current) return;
    const obj = new THREE.Object3D();
    crowns.forEach((b, i) => {
      obj.position.set(b.x, b.h + 0.22, b.z);
      obj.scale.set(b.w * 0.62, 0.18, b.d * 0.62);
      obj.updateMatrix();
      crownRef.current!.setMatrixAt(i, obj.matrix);
    });
    crownRef.current.instanceMatrix.needsUpdate = true;
  }, [crowns]);

  const handleClick = (e: { instanceId?: number; stopPropagation: () => void }) => {
    if (!onSelectDistrict || e.instanceId === undefined) return;
    e.stopPropagation();
    const spec = buildings[e.instanceId];
    if (spec) onSelectDistrict(spec.district);
  };

  return (
    <group>
      <instancedMesh
        ref={ref}
        args={[undefined, undefined, buildings.length]}
        castShadow={shadows}
        receiveShadow={shadows}
        onClick={handleClick}
      >
        <boxGeometry />
        <meshStandardMaterial roughness={0.58} metalness={0.22} />
      </instancedMesh>
      <instancedMesh ref={windowRef} args={[undefined, undefined, buildings.length]}>
        <planeGeometry />
        <meshStandardMaterial
          color="#f0dfc0"
          emissive="#f7ce83"
          emissiveIntensity={0.2 + (activity / 100) * 0.95}
          roughness={0.4}
        />
      </instancedMesh>
      {crowns.length > 0 && (
        <instancedMesh ref={crownRef} args={[undefined, undefined, crowns.length]}>
          <boxGeometry />
          <meshStandardMaterial
            color="#8b96bd"
            emissive="#b8a1ff"
            emissiveIntensity={0.22}
            roughness={0.35}
            metalness={0.45}
          />
        </instancedMesh>
      )}
    </group>
  );
}

function Foliage({ layer, shadows }: { layer: VisualizationLayer; shadows: boolean }) {
  const conesRef = useRef<THREE.InstancedMesh>(null);
  const canopiesRef = useRef<THREE.InstancedMesh>(null);
  const cones = useMemo(() => SHARED_LAYOUT.trees.filter((t) => t.variant === 'cone'), []);
  const canopies = useMemo(() => SHARED_LAYOUT.trees.filter((t) => t.variant === 'canopy'), []);
  const obj = useMemo(() => new THREE.Object3D(), []);
  const clockRef = useRef(0);

  useFrame((_, delta) => {
    clockRef.current += Math.min(delta, 0.05);
    const t = clockRef.current;
    if (conesRef.current) {
      cones.forEach((tree, i) => {
        const sway = Math.sin(t * 0.9 + tree.phase) * 0.025;
        obj.position.set(tree.x, 0.16 + 0.32 * tree.scale, tree.z);
        obj.rotation.set(sway, 0, sway * 0.6);
        obj.scale.set(tree.scale, tree.scale, tree.scale);
        obj.updateMatrix();
        conesRef.current!.setMatrixAt(i, obj.matrix);
      });
      conesRef.current.instanceMatrix.needsUpdate = true;
    }
    if (canopiesRef.current) {
      canopies.forEach((tree, i) => {
        const sway = Math.cos(t * 0.75 + tree.phase) * 0.02;
        obj.position.set(tree.x, 0.16 + 0.28 * tree.scale, tree.z);
        obj.rotation.set(sway, 0, -sway * 0.5);
        obj.scale.set(tree.scale, tree.scale * 0.85, tree.scale);
        obj.updateMatrix();
        canopiesRef.current!.setMatrixAt(i, obj.matrix);
      });
      canopiesRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  const treeColor = layer === 'green' ? '#7de8c2' : '#5e9d87';
  return (
    <group>
      {SHARED_LAYOUT.parks.map((p, i) => (
        <mesh key={i} position={[p.x, 0.145, p.z]} receiveShadow={shadows}>
          <boxGeometry args={[p.w, 0.05, p.d]} />
          <meshStandardMaterial
            color={layer === 'green' ? '#3d7d69' : '#2d4f46'}
            roughness={0.9}
          />
        </mesh>
      ))}
      <instancedMesh ref={conesRef} args={[undefined, undefined, cones.length]} castShadow={shadows}>
        <coneGeometry args={[0.17, 0.54, 7]} />
        <meshStandardMaterial color={treeColor} roughness={0.85} />
      </instancedMesh>
      <instancedMesh ref={canopiesRef} args={[undefined, undefined, canopies.length]} castShadow={shadows}>
        <dodecahedronGeometry args={[0.17, 0]} />
        <meshStandardMaterial color={treeColor} roughness={0.82} />
      </instancedMesh>
    </group>
  );
}

function TrafficStreams({
  traffic,
  transitShare,
  activeShare,
  ghostTraffic,
  ghostOpacity = 0.28,
  running,
  maxCars,
  maxBuses,
  maxPedestrians,
}: {
  traffic: number;
  transitShare: number;
  activeShare: number;
  ghostTraffic?: number | null;
  ghostOpacity?: number;
  running: boolean;
  maxCars: number;
  maxBuses: number;
  maxPedestrians: number;
}) {
  const carsRef = useRef<THREE.InstancedMesh>(null);
  const ghostRef = useRef<THREE.InstancedMesh>(null);
  const busesRef = useRef<THREE.InstancedMesh>(null);
  const pedsRef = useRef<THREE.InstancedMesh>(null);
  const elapsed = useRef(0);
  const obj = useMemo(() => new THREE.Object3D(), []);
  const roadsX = SHARED_LAYOUT.roadsX;
  const roadsZ = SHARED_LAYOUT.roadsZ;

  const carCount = Math.max(0, Math.min(maxCars, Math.round(traffic * maxCars * 1.4)));
  const ghostCount =
    ghostTraffic === null || ghostTraffic === undefined
      ? 0
      : Math.max(0, Math.min(maxCars, Math.round(ghostTraffic * maxCars * 1.4)));
  const busCount = Math.max(0, Math.min(maxBuses, Math.round(transitShare * maxBuses * 1.8)));
  const pedCount = Math.max(0, Math.min(maxPedestrians, Math.round(activeShare * maxPedestrians * 1.7)));

  useFrame((_, delta) => {
    if (running) elapsed.current += Math.min(delta, 0.05);
    const t = elapsed.current;

    if (carsRef.current) {
      for (let i = 0; i < carCount; i++) {
        const horiz = i % 2 === 0;
        const lane = horiz ? roadsZ[i % roadsZ.length] : roadsX[i % roadsX.length];
        const dir = i % 4 < 2 ? 1 : -1;
        const along = (((i * 1.47 + t * (0.65 + (i % 3) * 0.18)) % 13.0) - 6.5) * dir;
        obj.position.set(horiz ? along : lane + dir * 0.08, 0.21, horiz ? lane + dir * 0.08 : along);
        obj.rotation.set(0, horiz ? Math.PI / 2 : 0, 0);
        obj.scale.set(0.085, 0.065, 0.2);
        obj.updateMatrix();
        carsRef.current.setMatrixAt(i, obj.matrix);
      }
      carsRef.current.count = carCount;
      carsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (ghostRef.current) {
      for (let i = 0; i < ghostCount; i++) {
        const horiz = i % 2 === 0;
        const lane = horiz ? roadsZ[i % roadsZ.length] : roadsX[i % roadsX.length];
        const dir = i % 4 < 2 ? 1 : -1;
        const along = (((i * 1.63 + t * 0.55 + 1.2) % 13.0) - 6.5) * dir;
        obj.position.set(horiz ? along : lane - dir * 0.08, 0.3, horiz ? lane - dir * 0.08 : along);
        obj.rotation.set(0, horiz ? Math.PI / 2 : 0, 0);
        obj.scale.set(0.095, 0.08, 0.22);
        obj.updateMatrix();
        ghostRef.current.setMatrixAt(i, obj.matrix);
      }
      ghostRef.current.count = ghostCount;
      ghostRef.current.instanceMatrix.needsUpdate = true;
    }

    if (busesRef.current) {
      for (let i = 0; i < busCount; i++) {
        // Shuttles loop smoothly across the bridge (-0.6 & 1.8) and main avenue (-0.6)
        const p = (i / Math.max(1, busCount) + t * 0.075) % 1;
        const seg = Math.floor(p * 4);
        const f = p * 4 - seg;
        let x = -0.6;
        let z = -0.6;
        let rot = 0;
        if (seg === 0) {
          x = -5.2 + f * 10.6;
          z = -0.6;
          rot = Math.PI / 2;
        } else if (seg === 1) {
          x = 5.4;
          z = -0.6 + f * 2.4;
          rot = 0;
        } else if (seg === 2) {
          x = 5.4 - f * 10.6;
          z = 1.8;
          rot = -Math.PI / 2;
        } else {
          x = -5.2;
          z = 1.8 - f * 2.4;
          rot = Math.PI;
        }
        obj.position.set(x, 0.24, z);
        obj.rotation.set(0, rot, 0);
        obj.scale.set(0.14, 0.12, 0.44);
        obj.updateMatrix();
        busesRef.current.setMatrixAt(i, obj.matrix);
      }
      busesRef.current.count = busCount;
      busesRef.current.instanceMatrix.needsUpdate = true;
    }

    if (pedsRef.current) {
      for (let i = 0; i < pedCount; i++) {
        const corridorZ = i % 3 === 0 ? 1.8 : i % 3 === 1 ? -0.6 : 0.6;
        const along = ((i * 0.77 + t * (0.24 + (i % 5) * 0.05)) % 12.2) - 6.1;
        const jitter = Math.sin(i * 3.1 + t * 1.4) * 0.22;
        obj.position.set(along, 0.18, corridorZ + jitter);
        obj.rotation.set(0, 0, 0);
        obj.scale.set(0.055, 0.09, 0.055);
        obj.updateMatrix();
        pedsRef.current.setMatrixAt(i, obj.matrix);
      }
      pedsRef.current.count = pedCount;
      pedsRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      <instancedMesh ref={carsRef} args={[undefined, undefined, maxCars]}>
        <boxGeometry />
        <meshStandardMaterial color="#f7ce83" emissive="#f7ce83" emissiveIntensity={0.68} />
      </instancedMesh>
      <instancedMesh ref={ghostRef} args={[undefined, undefined, maxCars]} visible={ghostCount > 0}>
        <boxGeometry />
        <meshBasicMaterial color="#ff939f" transparent opacity={ghostOpacity} wireframe={false} />
      </instancedMesh>
      <instancedMesh ref={busesRef} args={[undefined, undefined, maxBuses]}>
        <boxGeometry />
        <meshStandardMaterial color="#82d8f8" emissive="#82d8f8" emissiveIntensity={0.85} />
      </instancedMesh>
      <instancedMesh ref={pedsRef} args={[undefined, undefined, maxPedestrians]}>
        <sphereGeometry args={[0.7, 6, 6]} />
        <meshStandardMaterial color="#7de8c2" emissive="#7de8c2" emissiveIntensity={0.65} />
      </instancedMesh>
    </group>
  );
}

function HeroTrajectories() {
  const butterflyRef = useRef<THREE.Group>(null);
  const lineObjects = useMemo(() => {
    const curves = [
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-4.5, 1.4, -2.5),
        new THREE.Vector3(-1.0, 5.2, -0.5),
        new THREE.Vector3(3.2, 6.4, 2.0),
        new THREE.Vector3(6.4, 5.4, 3.8),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-4.5, 1.4, -2.5),
        new THREE.Vector3(0.0, 4.4, 0.8),
        new THREE.Vector3(3.8, 5.1, -2.6),
        new THREE.Vector3(6.6, 4.2, -4.5),
      ]),
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-4.5, 1.4, -2.5),
        new THREE.Vector3(-2.1, 4.8, 2.6),
        new THREE.Vector3(1.8, 5.9, 4.2),
        new THREE.Vector3(5.2, 6.8, 1.5),
      ]),
    ];
    const colors = ['#b8a1ff', '#7de8c2', '#82d8f8'];
    return curves.map((c, i) => {
      const geom = new THREE.BufferGeometry().setFromPoints(c.getPoints(48));
      const mat = new THREE.LineBasicMaterial({ color: colors[i], transparent: true, opacity: 0.36 });
      return new THREE.Line(geom, mat);
    });
  }, []);

  useEffect(() => {
    return () => {
      lineObjects.forEach((line) => {
        line.geometry.dispose();
        (line.material as THREE.Material).dispose();
      });
    };
  }, [lineObjects]);

  useFrame((state) => {
    if (!butterflyRef.current) return;
    const t = state.clock.elapsedTime * 0.45;
    butterflyRef.current.position.set(
      Math.sin(t) * 4.2,
      4.9 + Math.sin(t * 2) * 0.7,
      Math.cos(t * 0.8) * 3.6,
    );
    butterflyRef.current.rotation.y = Math.cos(t) * 0.8;
    const wing = Math.sin(t * 14) * 0.42;
    butterflyRef.current.children[0].rotation.z = wing;
    butterflyRef.current.children[1].rotation.z = -wing;
  });

  return (
    <group>
      {lineObjects.map((obj, i) => (
        <primitive key={i} object={obj} />
      ))}
      <group ref={butterflyRef}>
        <mesh position={[-0.14, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.16, 6]} />
          <meshBasicMaterial color="#b8a1ff" side={THREE.DoubleSide} transparent opacity={0.8} />
        </mesh>
        <mesh position={[0.14, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.16, 6]} />
          <meshBasicMaterial color="#b8a1ff" side={THREE.DoubleSide} transparent opacity={0.8} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.045, 8, 8]} />
          <meshBasicMaterial color="#f2f4fa" />
        </mesh>
      </group>
    </group>
  );
}

function CameraRig({
  preset,
  selectedDistrict,
  resetNonce,
  heroMode,
  controlsRef,
}: {
  preset: CameraPreset;
  selectedDistrict?: DistrictId | null;
  resetNonce: number;
  heroMode: boolean;
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}) {
  const { camera, pointer } = useThree();
  const goalPos = useRef(new THREE.Vector3(15.5, 13.5, 15.5));
  const goalTarget = useRef(new THREE.Vector3(0, 0.4, 0));
  const transitioning = useRef(false);
  const lastPreset = useRef(`${preset}-${selectedDistrict ?? ''}-${resetNonce}`);

  useEffect(() => {
    const key = `${preset}-${selectedDistrict ?? ''}-${resetNonce}`;
    if (key === lastPreset.current && resetNonce === 0) return;
    lastPreset.current = key;
    if (preset === 'district' && selectedDistrict) {
      const geo = SHARED_LAYOUT.districts.find((d) => d.id === selectedDistrict);
      if (geo) {
        goalPos.current.set(...geo.cameraPos);
        goalTarget.current.set(...geo.cameraTarget);
        transitioning.current = true;
        return;
      }
    }
    const view = CAMERA_VIEWS[preset === 'district' ? 'overview' : preset];
    goalPos.current.set(...view.position);
    goalTarget.current.set(...view.target);
    transitioning.current = true;
  }, [preset, selectedDistrict, resetNonce]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    if (heroMode && !transitioning.current) {
      const baseAngle = state.clock.elapsedTime * 0.06;
      const radius = 23.5;
      goalPos.current.set(
        Math.cos(baseAngle) * radius + pointer.x * 1.4,
        14.2 + pointer.y * 0.9,
        Math.sin(baseAngle) * radius,
      );
      camera.position.lerp(goalPos.current, dt * 1.8);
      if (controlsRef.current) {
        controlsRef.current.target.lerp(new THREE.Vector3(0, 0.9, 0), dt * 2.0);
        controlsRef.current.update();
      }
      return;
    }

    if (preset === 'cinematic' && !transitioning.current) {
      const angle = state.clock.elapsedTime * 0.14;
      const radius = 20.5;
      camera.position.x = Math.cos(angle) * radius;
      camera.position.z = Math.sin(angle) * radius;
      camera.position.y = 10.5 + Math.sin(angle * 0.7) * 1.1;
      controlsRef.current?.target.lerp(new THREE.Vector3(0, 0.6, 0), dt * 2);
      controlsRef.current?.update();
      return;
    }

    if (transitioning.current) {
      camera.position.lerp(goalPos.current, dt * 3.6);
      if (controlsRef.current) {
        controlsRef.current.target.lerp(goalTarget.current, dt * 3.6);
        controlsRef.current.update();
      }
      if (camera.position.distanceTo(goalPos.current) < 0.08) {
        transitioning.current = false;
      }
    }
  });

  return null;
}

function FpsSampler({ onSample }: { onSample?: (fps: number) => void }) {
  const frames = useRef(0);
  const last = useRef(performance.now());
  useFrame(() => {
    if (!onSample) return;
    frames.current += 1;
    const now = performance.now();
    if (now - last.current >= 1000) {
      onSample(Math.round((frames.current * 1000) / (now - last.current)));
      frames.current = 0;
      last.current = now;
    }
  });
  return null;
}

export function CityScene({
  traffic,
  transitShare = 0.25,
  activeShare = 0.2,
  activity = 65,
  ghostTraffic = null,
  ghostOpacity = 0.3,
  running = true,
  layer = 'standard',
  mood = 'night',
  quality = 'balanced',
  cameraPreset = 'overview',
  resetNonce = 0,
  heroMode = false,
  selectedDistrict = null,
  onSelectDistrict,
  districtSnapshot,
  onFpsSample,
}: CitySceneProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  const palette = MOOD_PALETTES[mood];
  const q = QUALITY_CONFIGS[quality];

  return (
    <>
      <color attach="background" args={[palette.bg]} />
      <fog attach="fog" args={[palette.fog, 28, 62]} />

      <ambientLight intensity={palette.ambient} />
      <hemisphereLight args={[palette.hemiSky, palette.hemiGround, 0.85]} />
      <directionalLight
        position={[11, 18, 9]}
        intensity={palette.keyIntensity}
        color={palette.keyColor}
        castShadow={q.shadows}
        shadow-mapSize={[q.shadowSize, q.shadowSize]}
        shadow-camera-left={-11}
        shadow-camera-right={11}
        shadow-camera-top={11}
        shadow-camera-bottom={-11}
      />
      <pointLight position={[-10, 7, -8]} color={palette.rimColor} intensity={palette.rimIntensity} />
      <pointLight position={[8, 4, 8]} color="#82d8f8" intensity={18} />

      <group>
        {/* Architectural diorama plinth */}
        <mesh position={[0, -0.22, 0]} receiveShadow={q.shadows}>
          <boxGeometry args={[14.8, 0.56, 14.8]} />
          <meshStandardMaterial color={palette.baseColor} roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.08, 0]} receiveShadow={q.shadows}>
          <boxGeometry args={[14.4, 0.1, 14.4]} />
          <meshStandardMaterial color={palette.roadColor} roughness={0.88} />
        </mesh>

        {/* Fine road grid lines */}
        {SHARED_LAYOUT.roadsX.map((rx) => (
          <mesh key={`rx-${rx}`} position={[rx, 0.132, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.18, 14.2]} />
            <meshStandardMaterial color="#313c52" roughness={0.9} />
          </mesh>
        ))}
        {SHARED_LAYOUT.roadsZ.map((rz) => (
          <mesh key={`rz-${rz}`} position={[0, 0.132, rz]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[14.2, 0.18]} />
            <meshStandardMaterial color="#313c52" roughness={0.9} />
          </mesh>
        ))}

        {/* Bike corridor strip (mint accent) */}
        <mesh position={[-1.7, 0.138, 1.8]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[6.8, 0.11]} />
          <meshStandardMaterial
            color="#7de8c2"
            emissive="#7de8c2"
            emissiveIntensity={layer === 'green' ? 0.65 : 0.25}
          />
        </mesh>

        {/* River channel & two arched bridge decks */}
        <mesh position={[SHARED_LAYOUT.riverX, 0.105, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.3, 14.3]} />
          <meshStandardMaterial color={palette.waterColor} metalness={0.72} roughness={0.22} />
        </mesh>
        {[-0.6, 1.8].map((bz) => (
          <group key={bz} position={[SHARED_LAYOUT.riverX, 0.17, bz]}>
            <mesh receiveShadow={q.shadows} castShadow={q.shadows}>
              <boxGeometry args={[1.7, 0.08, 0.65]} />
              <meshStandardMaterial color="#58647c" roughness={0.6} />
            </mesh>
            <mesh position={[0, 0.08, -0.31]}>
              <boxGeometry args={[1.66, 0.07, 0.04]} />
              <meshStandardMaterial color="#91a7ff" emissive="#91a7ff" emissiveIntensity={0.35} />
            </mesh>
            <mesh position={[0, 0.08, 0.31]}>
              <boxGeometry args={[1.66, 0.07, 0.04]} />
              <meshStandardMaterial color="#91a7ff" emissive="#91a7ff" emissiveIntensity={0.35} />
            </mesh>
          </group>
        ))}

        {/* Transit hub station markers */}
        {SHARED_LAYOUT.transitStops.map((stop, i) => (
          <group key={i} position={[stop.x, 0.16, stop.z]}>
            <mesh>
              <cylinderGeometry args={[0.16, 0.2, 0.08, 12]} />
              <meshStandardMaterial
                color="#82d8f8"
                emissive="#82d8f8"
                emissiveIntensity={layer === 'transit' ? 1.1 : 0.45}
              />
            </mesh>
          </group>
        ))}

        {/* Clickable district highlight pad when selected */}
        {selectedDistrict &&
          (() => {
            const d = SHARED_LAYOUT.districts.find((item) => item.id === selectedDistrict);
            if (!d) return null;
            const w = d.bounds.maxX - d.bounds.minX;
            const depth = d.bounds.maxZ - d.bounds.minZ;
            return (
              <mesh position={[(d.bounds.minX + d.bounds.maxX) / 2, 0.136, (d.bounds.minZ + d.bounds.maxZ) / 2]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[w, depth]} />
                <meshBasicMaterial color={d.accent} transparent opacity={0.14} />
              </mesh>
            );
          })()}

        <Buildings
          layer={layer}
          districtSnapshot={districtSnapshot}
          selectedDistrict={selectedDistrict}
          onSelectDistrict={onSelectDistrict}
          traffic={traffic}
          activity={activity}
          shadows={q.shadows}
        />

        {q.showTrees && <Foliage layer={layer} shadows={q.shadows} />}

        <TrafficStreams
          traffic={traffic}
          transitShare={transitShare}
          activeShare={activeShare}
          ghostTraffic={ghostTraffic}
          ghostOpacity={ghostOpacity}
          running={running}
          maxCars={q.maxCars}
          maxBuses={q.maxBuses}
          maxPedestrians={q.maxPedestrians}
        />

        {heroMode && <HeroTrajectories />}
      </group>

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enablePan={!heroMode}
        enableZoom={!heroMode}
        minDistance={6.5}
        maxDistance={34}
        maxPolarAngle={Math.PI / 2.2}
      />
      <CameraRig
        preset={cameraPreset}
        selectedDistrict={selectedDistrict}
        resetNonce={resetNonce}
        heroMode={heroMode}
        controlsRef={controlsRef}
      />
      <FpsSampler onSample={onFpsSample} />
    </>
  );
}
