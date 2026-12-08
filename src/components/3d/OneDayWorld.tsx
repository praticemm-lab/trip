import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import * as THREE from 'three';
import { INDIA_WAYPOINTS } from '@/utils/destinations';

export type WorldMode = 'scroll' | 'explore' | 'features' | 'about' | 'contact' | 'night';

interface SkyTheme {
  top: string;
  horizon: string;
  keyLight: string;
}

// Shades derived from the after-login palette (#1F5C5B, #174A49, #9A6B1F, #3D7A57, #A4483A, #FAF9F6, #1C1C1E)
const TIME_PALETTES: SkyTheme[] = [
  { top: '#174A49', horizon: '#E6B89C', keyLight: '#FAF9F6' }, // Dawn (Teal dusk -> warm sand)
  { top: '#1F5C5B', horizon: '#E8F0EF', keyLight: '#FFFFFF' }, // Morning (Heritage teal -> teal mist)
  { top: '#9A6B1F', horizon: '#F0EEEA', keyLight: '#FAF3E4' }, // Golden hour (Ochre -> warm sand)
  { top: '#A4483A', horizon: '#E8D5CE', keyLight: '#FAECEA' }, // Sunset (Terracotta -> warm rose)
  { top: '#112424', horizon: '#174A49', keyLight: '#E8F0EF' }, // Night (Deep teal ink -> darker teal)
];

function sampleTheme(progress: number): { top: THREE.Color; horizon: THREE.Color; light: THREE.Color } {
  const clamped = Math.min(1, Math.max(0, progress));
  const scaled = clamped * (TIME_PALETTES.length - 1);
  const idx = Math.min(TIME_PALETTES.length - 2, Math.floor(scaled));
  const frac = scaled - idx;

  const a = TIME_PALETTES[idx];
  const b = TIME_PALETTES[idx + 1];

  return {
    top: new THREE.Color(a.top).lerp(new THREE.Color(b.top), frac),
    horizon: new THREE.Color(a.horizon).lerp(new THREE.Color(b.horizon), frac),
    light: new THREE.Color(a.keyLight).lerp(new THREE.Color(b.keyLight), frac),
  };
}

function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
    );
  } catch {
    return false;
  }
}

function latLonToVec3(lat: number, lon: number, radius: number): THREE.Vector3 {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -(radius * Math.sin(phi) * Math.cos(theta)),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
}

const SkyDome: React.FC<{ progress: number }> = ({ progress }) => {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(
    () => ({
      uTop: { value: new THREE.Color(TIME_PALETTES[0].top) },
      uHorizon: { value: new THREE.Color(TIME_PALETTES[0].horizon) },
    }),
    []
  );

  useFrame(() => {
    if (!matRef.current) return;
    const sampled = sampleTheme(progress);
    matRef.current.uniforms.uTop.value.lerp(sampled.top, 0.08);
    matRef.current.uniforms.uHorizon.value.lerp(sampled.horizon, 0.08);
  });

  return (
    <mesh scale={[-1, 1, 1]}>
      <sphereGeometry args={[46, 32, 24]} />
      <shaderMaterial
        ref={matRef}
        side={THREE.BackSide}
        depthWrite={false}
        uniforms={uniforms}
        vertexShader={`
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `}
        fragmentShader={`
          uniform vec3 uTop;
          uniform vec3 uHorizon;
          varying vec3 vWorldPos;
          void main() {
            float h = normalize(vWorldPos).y;
            float t = smoothstep(-0.15, 0.65, h);
            gl_FragColor = vec4(mix(uHorizon, uTop, t), 1.0);
          }
        `}
      />
    </mesh>
  );
};

const HimalayanIsland: React.FC<{ reducedMotion: boolean }> = ({ reducedMotion }) => {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current || reducedMotion) return;
    ref.current.position.y = -0.3 + Math.sin(clock.getElapsedTime() * 0.6) * 0.07;
  });

  const peaks: Array<{ pos: [number, number, number]; radius: number; height: number; snowHeight: number }> = [
    { pos: [0, 0.95, 0], radius: 1.0, height: 1.85, snowHeight: 0.9 },
    { pos: [-0.9, 0.65, 0.3], radius: 0.72, height: 1.3, snowHeight: 0.62 },
    { pos: [0.88, 0.62, -0.25], radius: 0.78, height: 1.35, snowHeight: 0.66 },
  ];

  return (
    <group ref={ref} position={[2.25, -0.3, -0.4]}>
      <mesh position={[0, -0.65, 0]} castShadow>
        <coneGeometry args={[2.1, 1.5, 7]} />
        <meshStandardMaterial color="#174A49" flatShading roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[2.08, 2.1, 0.22, 7]} />
        <meshStandardMaterial color="#3D7A57" flatShading roughness={0.8} />
      </mesh>
      {peaks.map((pk, idx) => (
        <group key={idx} position={pk.pos}>
          <mesh castShadow>
            <coneGeometry args={[pk.radius, pk.height, 6]} />
            <meshStandardMaterial color="#1F5C5B" flatShading roughness={0.78} />
          </mesh>
          <mesh position={[0, pk.height * 0.28, 0]}>
            <coneGeometry args={[pk.radius * 0.52, pk.snowHeight, 6]} />
            <meshStandardMaterial color="#FAF9F6" flatShading roughness={0.45} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

const HotAirBalloon: React.FC<{
  basePos: [number, number, number];
  color: string;
  phase: number;
  reducedMotion: boolean;
}> = ({ basePos, color, phase, reducedMotion }) => {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = reducedMotion ? 0 : clock.getElapsedTime() + phase;
    ref.current.position.set(
      basePos[0] + Math.sin(t * 0.45) * 0.1,
      basePos[1] + Math.sin(t * 0.85) * 0.14,
      basePos[2]
    );
  });

  return (
    <group ref={ref} position={basePos} scale={0.32}>
      <mesh position={[0, 0.68, 0]}>
        <sphereGeometry args={[0.72, 12, 10]} />
        <meshStandardMaterial color={color} roughness={0.55} />
      </mesh>
      <mesh position={[0, -0.15, 0]}>
        <boxGeometry args={[0.3, 0.24, 0.3]} />
        <meshStandardMaterial color="#9A6B1F" roughness={0.8} />
      </mesh>
    </group>
  );
};

const GlobeWithPins: React.FC<{ visible: boolean; reducedMotion: boolean }> = ({ visible, reducedMotion }) => {
  const ref = useRef<THREE.Group>(null);
  const pins = useMemo(
    () => INDIA_WAYPOINTS.map((w) => ({ ...w, pos: latLonToVec3(w.lat, w.lon, 1.84) })),
    []
  );

  useFrame((_s, delta) => {
    if (!ref.current || !visible || reducedMotion) return;
    ref.current.rotation.y += delta * 0.14;
  });

  if (!visible) return null;

  return (
    <group ref={ref} position={[2.1, -0.1, -0.6]} rotation={[0.3, -1.35, 0]}>
      <mesh>
        <sphereGeometry args={[1.8, 36, 36]} />
        <meshStandardMaterial color="#F0EEEA" roughness={0.85} />
      </mesh>
      {pins.map((p) => (
        <mesh key={p.name} position={p.pos}>
          <sphereGeometry args={[0.065, 12, 12]} />
          <meshStandardMaterial color="#9A6B1F" emissive="#9A6B1F" emissiveIntensity={0.5} />
        </mesh>
      ))}
      <Line
        points={pins.map((p) => p.pos)}
        color="#1F5C5B"
        lineWidth={2}
      />
    </group>
  );
};

const CirclingPlane: React.FC<{ progress: number; reducedMotion: boolean }> = ({ progress, reducedMotion }) => {
  const planeRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!planeRef.current) return;
    const t = reducedMotion ? 0.4 : clock.getElapsedTime() * 0.48 + progress * 4.5;
    const x = 1.6 + Math.cos(t) * 2.55;
    const z = Math.sin(t) * 1.9;
    const y = 0.8 + Math.sin(t * 2) * 0.35;
    planeRef.current.position.set(x, y, z);

    const nt = t + 0.05;
    planeRef.current.lookAt(1.6 + Math.cos(nt) * 2.55, 0.8 + Math.sin(nt * 2) * 0.35, Math.sin(nt) * 1.9);
    planeRef.current.rotateZ(-0.22);
  });

  return (
    <group ref={planeRef} scale={0.2}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.38, 2.4, 10]} />
        <meshStandardMaterial color="#FAF9F6" roughness={0.35} />
      </mesh>
      <mesh position={[0, 0, 0.1]}>
        <boxGeometry args={[3.0, 0.08, 0.58]} />
        <meshStandardMaterial color="#1F5C5B" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.36, -0.92]}>
        <boxGeometry args={[0.08, 0.5, 0.36]} />
        <meshStandardMaterial color="#9A6B1F" emissive="#9A6B1F" emissiveIntensity={0.55} />
      </mesh>
    </group>
  );
};

const CloudAndStarLayers: React.FC<{ isMobile: boolean; reducedMotion: boolean; progress: number }> = ({
  isMobile,
  reducedMotion,
  progress,
}) => {
  const cloudsRef = useRef<THREE.Group>(null);
  const clouds = useMemo(() => {
    const count = isMobile ? 10 : 22;
    return Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2;
      const r = 1.6 + (i % 4) * 1.5;
      return {
        x: 1.2 + Math.cos(a) * r,
        y: -1.4 - (i % 3) * 0.28,
        z: Math.sin(a) * r * 0.8,
        s: 0.48 + (i % 3) * 0.2,
      };
    });
  }, [isMobile]);

  const stars = useMemo(() => {
    const count = isMobile ? 60 : 140;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 14 + (i % 6) * 1.2;
      const theta = i * 2.39996;
      const phi = Math.acos(1 - (2 * (i + 0.5)) / count);
      arr[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      arr[i * 3 + 1] = Math.abs(r * Math.cos(phi)) * 0.7 + 1.0;
      arr[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    return arr;
  }, [isMobile]);

  useFrame(({ clock }) => {
    if (!cloudsRef.current || reducedMotion) return;
    cloudsRef.current.rotation.y = clock.getElapsedTime() * 0.025 + progress * 0.5;
  });

  return (
    <>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" count={stars.length / 3} array={stars} itemSize={3} />
        </bufferGeometry>
        <pointsMaterial size={0.07} color="#FAF9F6" transparent opacity={0.45 + progress * 0.45} sizeAttenuation />
      </points>
      <group ref={cloudsRef}>
        {clouds.map((c, i) => (
          <mesh key={i} position={[c.x, c.y, c.z]} scale={[c.s * 1.4, c.s * 0.65, c.s]}>
            <sphereGeometry args={[0.85, 9, 9]} />
            <meshStandardMaterial color="#FAF9F6" transparent opacity={0.78 - progress * 0.35} roughness={0.95} />
          </mesh>
        ))}
      </group>
    </>
  );
};

const CameraController: React.FC<{
  progress: number;
  mouse: React.MutableRefObject<{ x: number; y: number }>;
  reducedMotion: boolean;
}> = ({ progress, mouse, reducedMotion }) => {
  const { camera } = useThree();
  useFrame(() => {
    const tx = (reducedMotion ? 0 : mouse.current.x * 0.42) + Math.sin(progress * Math.PI) * 0.4;
    const ty = 0.6 + (reducedMotion ? 0 : mouse.current.y * 0.25) - progress * 0.2;
    const tz = 6.7 - Math.sin(progress * Math.PI) * 1.1;
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, tx, 0.05);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, ty, 0.05);
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, tz, 0.05);
    camera.lookAt(0.75, 0.05, 0);
  });
  return null;
};

export const OneDayWorld: React.FC<{
  scrollProgress?: number;
  mode?: WorldMode;
  reducedMotion?: boolean;
  onReady?: () => void;
}> = ({ scrollProgress = 0, mode = 'scroll', reducedMotion = false, onReady }) => {
  const mouse = useRef({ x: 0, y: 0 });
  const [webglOk] = useState(() => (typeof window !== 'undefined' ? isWebGLAvailable() : true));
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  const effectiveProgress = useMemo(() => {
    if (mode === 'night') return 1;
    if (mode === 'explore') return 0.28;
    if (mode === 'features') return 0.52;
    if (mode === 'about') return 0.72;
    if (mode === 'contact') return 0.85;
    return scrollProgress;
  }, [mode, scrollProgress]);

  useEffect(() => {
    if (!webglOk && onReady) onReady();
  }, [webglOk, onReady]);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    const onMouseMove = (e: MouseEvent) => {
      mouse.current.x = (e.clientX / window.innerWidth - 0.5) * 2;
      mouse.current.y = -(e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('resize', onResize, { passive: true });
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('mousemove', onMouseMove);
    };
  }, []);

  if (!webglOk) {
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          background: 'linear-gradient(180deg, #174A49 0%, #1F5C5B 55%, #F0EEEA 100%)',
        }}
      />
    );
  }

  const showExploreGlobe = mode === 'explore' || (mode === 'scroll' && effectiveProgress > 0.22 && effectiveProgress < 0.55);

  return (
    <Canvas
      shadows
      camera={{ position: [0, 0.6, 6.7], fov: 42 }}
      dpr={isMobile ? [1, 1.35] : [1, 2]}
      gl={{
        antialias: !isMobile,
        outputColorSpace: THREE.SRGBColorSpace,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.05,
      }}
      onCreated={() => onReady?.()}
    >
      <SkyDome progress={effectiveProgress} />
      <CameraController progress={effectiveProgress} mouse={mouse} reducedMotion={reducedMotion} />

      <ambientLight intensity={0.82} color="#FAF9F6" />
      <directionalLight position={[6, 7, 5]} intensity={1.45} color="#FAF9F6" castShadow />
      <directionalLight position={[-5, 2, -4]} intensity={0.45} color="#E8F0EF" />

      <CloudAndStarLayers isMobile={isMobile} reducedMotion={reducedMotion} progress={effectiveProgress} />
      <CirclingPlane progress={effectiveProgress} reducedMotion={reducedMotion} />

      {showExploreGlobe ? (
        <GlobeWithPins visible reducedMotion={reducedMotion} />
      ) : (
        <>
          <HimalayanIsland reducedMotion={reducedMotion} />
          <HotAirBalloon basePos={[0.0, 1.35, 0.8]} color="#9A6B1F" phase={0} reducedMotion={reducedMotion} />
          <HotAirBalloon basePos={[3.7, 1.55, -0.5]} color="#3D7A57" phase={1.7} reducedMotion={reducedMotion} />
          <HotAirBalloon basePos={[0.8, 1.95, -1.1]} color="#A4483A" phase={3.1} reducedMotion={reducedMotion} />
        </>
      )}
    </Canvas>
  );
};

export default OneDayWorld;
