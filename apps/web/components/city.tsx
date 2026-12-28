'use client';
import { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

type CityProps = { traffic?: number; activity?: number; running?: boolean; map?: boolean; layer?: string };
const buildings = Array.from({ length: 144 }, (_, i) => {
  const x = i % 12, z = Math.floor(i / 12);
  const noise = ((i * 7919 + 104729) % 997) / 997;
  return { x: (x - 5.5) * 1.12, z: (z - 5.5) * 1.12, h: 0.35 + noise * (Math.abs(x - 6) + Math.abs(z - 6) < 5 ? 3.2 : 1.4), park: (x * 3 + z * 7) % 11 < 2, color: ['#586580', '#8393af', '#657792', '#a6a2be'][i % 4] };
});
function Blocks({ layer }: { layer: string }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const structure = useMemo(() => buildings.filter(b => !b.park), []);
  useEffect(() => {
    if (!ref.current) return;
    const object = new THREE.Object3D();
    structure.forEach((b, i) => {
      object.position.set(b.x, b.h / 2 + 0.16, b.z); object.scale.set(0.72, b.h, 0.72); object.updateMatrix();
      ref.current!.setMatrixAt(i, object.matrix);
      ref.current!.setColorAt(i, new THREE.Color(layer === 'traffic' ? '#91a7ff' : b.color));
    });
    ref.current.instanceMatrix.needsUpdate = true;
    if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [structure, layer]);
  return <instancedMesh ref={ref} args={[undefined, undefined, structure.length]} castShadow receiveShadow><boxGeometry/><meshStandardMaterial roughness={0.65} metalness={0.15}/></instancedMesh>;
}
function Cars({ traffic, running }: { traffic: number; running: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const elapsed = useRef(0);
  const object = useMemo(() => new THREE.Object3D(), []);
  const count = Math.max(0, Math.min(120, Math.round(traffic * 120)));
  useFrame((_, delta) => {
    if (!ref.current) return;
    if (running) elapsed.current += delta;
    for (let i = 0; i < count; i++) {
      const road = (i % 11 - 5) * 1.12;
      const along = ((i * 1.71 + elapsed.current * (0.25 + i % 3 * 0.08)) % 13.4) - 6.7;
      object.position.set(i % 2 ? road : along, 0.24, i % 2 ? along : road);
      object.rotation.y = i % 2 ? 0 : Math.PI / 2; object.scale.set(0.075, 0.07, 0.19); object.updateMatrix();
      ref.current.setMatrixAt(i, object.matrix);
    }
    ref.current.count = count; ref.current.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh ref={ref} args={[undefined, undefined, 120]}><boxGeometry/><meshStandardMaterial color="#f7ce83" emissive="#f7ce83" emissiveIntensity={0.6}/></instancedMesh>;
}
function World({ traffic = 0, activity = 0, running = true, layer = 'standard' }: CityProps) {
  return <><ambientLight intensity={0.8}/><directionalLight position={[8, 15, 4]} intensity={2.5} color="#d3dcff" castShadow shadow-mapSize={[1024, 1024]}/><pointLight position={[-8, 5, -4]} color="#b8a1ff" intensity={45}/><group rotation={[0, -0.2, 0]}>
    <mesh position={[0, -0.2, 0]} receiveShadow><boxGeometry args={[14.5, 0.6, 14.5]}/><meshStandardMaterial color="#182234"/></mesh>
    <mesh position={[0, 0.112, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[14.3, 14.3]}/><meshStandardMaterial color="#283242"/></mesh>
    <gridHelper args={[14.56, 13, '#59657b', '#465268']} position={[0, 0.125, 0]}/><Blocks layer={layer}/>
    {buildings.filter(b => b.park).map((b, i) => <group key={i} position={[b.x, 0.15, b.z]}><mesh receiveShadow><boxGeometry args={[0.85, 0.08, 0.85]}/><meshStandardMaterial color="#365b50"/></mesh><mesh position={[0, 0.35, 0]} castShadow><coneGeometry args={[0.29, 0.7, 7]}/><meshStandardMaterial color="#6aa18b"/></mesh></group>)}
    {buildings.filter(b => !b.park).map((b, i) => <mesh key={i} position={[b.x, b.h * 0.72, b.z + 0.366]}><planeGeometry args={[0.43, 0.06]}/><meshStandardMaterial color="#e9d5a8" emissive="#f7ce83" emissiveIntensity={0.2 + activity / 100}/></mesh>)}
    <Cars traffic={traffic} running={running}/>
    <mesh position={[7.05, 0.15, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[0.35, 14]}/><meshStandardMaterial color="#6aaec4" metalness={0.7} roughness={0.2}/></mesh>
  </group><OrbitControls makeDefault enablePan={false} minDistance={12} maxDistance={30} maxPolarAngle={Math.PI / 2.4} autoRotate={false}/></>;
}
function MapView() { return <svg className="map-city" viewBox="0 0 600 600" role="img" aria-label="Synthetic city map. Building layout only; not district-level simulation data."><rect x="35" y="35" width="530" height="530" rx="20" fill="#1b2535"/>{buildings.map((b, i) => <rect key={i} x={55 + i % 12 * 41} y={55 + Math.floor(i / 12) * 41} width="31" height="31" rx="3" fill={b.park ? '#528774' : b.color}/>)}<path d="M555 45v510" stroke="#82d8f8" strokeWidth="5"/></svg>; }
class SceneBoundary extends Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <MapView/> : this.props.children; }
}
export default function City(props: CityProps) {
  const [supported, setSupported] = useState<boolean | null>(null);
  useEffect(() => { const canvas = document.createElement('canvas'); setSupported(!!canvas.getContext('webgl2')); }, []);
  if (props.map || supported === false) return <MapView/>;
  if (supported === null) return <div className="scene-loading">Preparing city…</div>;
  return <SceneBoundary><Canvas shadows dpr={[1, 1.5]} camera={{ position: [17, 15, 17], fov: 38 }} gl={{ antialias: true, powerPreference: 'low-power' }}><Suspense fallback={null}><World {...props}/></Suspense></Canvas></SceneBoundary>;
}
