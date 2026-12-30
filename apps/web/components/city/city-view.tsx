'use client';
import { Component, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Canvas } from '@react-three/fiber';
import { CityMap } from './city-map';
import { CityScene, type CitySceneProps } from './city-scene';
import { QUALITY_CONFIGS } from './quality';

interface CityViewProps extends CitySceneProps {
  map?: boolean;
}

class SceneBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function CityView({ map = false, ...props }: CityViewProps) {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const canvas = document.createElement('canvas');
    setSupported(Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl')));
  }, []);

  useEffect(() => {
    if (!map) setContextLost(false);
  }, [map]);

  const fallback = (
    <CityMap
      layer={props.layer}
      districtSnapshot={props.districtSnapshot}
      selectedDistrict={props.selectedDistrict}
      onSelectDistrict={props.onSelectDistrict}
      traffic={props.traffic}
      activity={props.activity}
    />
  );

  if (map || supported === false || contextLost) return fallback;
  if (supported === null) return <div className="scene-loading">Preparing synthetic city…</div>;

  const q = QUALITY_CONFIGS[props.quality ?? 'balanced'];

  return (
    <SceneBoundary fallback={fallback}>
      <Canvas
        shadows={q.shadows}
        dpr={q.dpr}
        camera={{ position: [15.5, 13.5, 15.5], fov: 37 }}
        gl={{ antialias: q.antialias, powerPreference: 'low-power' }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            setContextLost(true);
          });
        }}
      >
        <Suspense fallback={null}>
          <CityScene {...props} />
        </Suspense>
      </Canvas>
    </SceneBoundary>
  );
}
