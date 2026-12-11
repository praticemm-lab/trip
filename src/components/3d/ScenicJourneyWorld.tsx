import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Float, Line } from '@react-three/drei';
import * as THREE from 'three';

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

const SkyHorizonDome: React.FC = () => {
  const uniforms = useMemo(
    () => ({
      uZenith: { value: new THREE.Color('#DCEAE8') },
      uMid: { value: new THREE.Color('#FAF9F6') },
      uWarm: { value: new THREE.Color('#FAF3E4') },
    }),
    []
  );

  return (
    <mesh scale={[-1, 1, 1]}>
      <sphereGeometry args={[56, 28, 20]} />
      <shaderMaterial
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
          uniform vec3 uZenith;
          uniform vec3 uMid;
          uniform vec3 uWarm;
          varying vec3 vWorldPos;
          void main() {
            float h = normalize(vWorldPos).y;
            vec3 col = mix(uWarm, uMid, smoothstep(-0.2, 0.12, h));
            col = mix(col, uZenith, smoothstep(0.12, 0.65, h));
            gl_FragColor = vec4(col, 1.0);
          }
        `}
      />
    </mesh>
  );
};

// Winding Indian highway curve from Himalayan foothills -> Rajasthan sandstone -> Coastal horizon
function createHighwayCurve(): THREE.CatmullRomCurve3 {
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(-5.5, -0.8, 5.2),
    new THREE.Vector3(-1.4, -0.75, 2.2),
    new THREE.Vector3(2.2, -0.65, -0.8),
    new THREE.Vector3(4.2, -0.7, -5.0),
    new THREE.Vector3(1.2, -0.8, -9.8),
    new THREE.Vector3(-2.6, -0.82, -14.5),
  ]);
}

const ScenicHighway: React.FC<{ curve: THREE.CatmullRomCurve3 }> = ({ curve }) => {
  const { roadPoints, stripePoints } = useMemo(() => {
    const pts = curve.getPoints(90);
    const road = pts.map((p) => [p.x, p.y, p.z] as [number, number, number]);
    const stripe = pts.map((p) => [p.x, p.y + 0.03, p.z] as [number, number, number]);
    return { roadPoints: road, stripePoints: stripe };
  }, [curve]);

  const ribbonGeo = useMemo(() => new THREE.TubeGeometry(curve, 80, 0.28, 6, false), [curve]);

  return (
    <group>
      {/* Main tarmac ribbon */}
      <mesh geometry={ribbonGeo} scale={[1.4, 0.16, 1]}>
        <meshStandardMaterial color="#273236" roughness={0.85} />
      </mesh>
      {/* Subtle shoulder edges */}
      <Line points={roadPoints} color="#D5D2CA" lineWidth={1.2} transparent opacity={0.4} />
      {/* Warm amber highway centreline */}
      <Line
        points={stripePoints}
        color="#C68B3C"
        lineWidth={2.0}
        dashed
        dashSize={0.28}
        gapSize={0.2}
      />
    </group>
  );
};

const CruiserVehicle: React.FC<{ curve: THREE.CatmullRomCurve3; reducedMotion: boolean }> = ({
  curve,
  reducedMotion,
}) => {
  const carRef = useRef<THREE.Group>(null);
  const pos = useMemo(() => new THREE.Vector3(), []);
  const look = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ clock }) => {
    if (!carRef.current) return;
    const t = reducedMotion ? 0.24 : (clock.getElapsedTime() * 0.055) % 1;
    const nextT = (t + 0.015) % 1;
    curve.getPointAt(t, pos);
    curve.getPointAt(nextT, look);
    carRef.current.position.set(pos.x, pos.y + 0.14, pos.z);
    carRef.current.lookAt(look.x, look.y + 0.14, look.z);
  });

  return (
    <group ref={carRef} scale={0.42}>
      {/* Body */}
      <mesh position={[0, 0.22, 0]}>
        <boxGeometry args={[0.72, 0.3, 1.35]} />
        <meshStandardMaterial color="#1F5C5B" roughness={0.35} metalness={0.2} />
      </mesh>
      {/* Cabin */}
      <mesh position={[0, 0.44, -0.06]}>
        <boxGeometry args={[0.58, 0.24, 0.72]} />
        <meshStandardMaterial color="#FAF9F6" roughness={0.25} />
      </mesh>
      {/* Amber roof rack / luggage */}
      <mesh position={[0, 0.6, -0.1]}>
        <boxGeometry args={[0.42, 0.1, 0.44]} />
        <meshStandardMaterial color="#C68B3C" roughness={0.5} />
      </mesh>
      {/* Headlights */}
      <mesh position={[-0.22, 0.22, 0.68]}>
        <sphereGeometry args={[0.06, 8, 8]} />
        <meshBasicMaterial color="#FAF3E4" />
      </mesh>
      <mesh position={[0.22, 0.22, 0.68]}>
        <sphereGeometry args={[0.06, 8, 8]} />
        <meshBasicMaterial color="#FAF3E4" />
      </mesh>
    </group>
  );
};

const LayeredLandscapes: React.FC = () => {
  const mountains: Array<{ pos: [number, number, number]; r: number; h: number; color: string; snow?: boolean }> = [
    { pos: [4.8, 0.35, -1.5], r: 2.2, h: 2.9, color: '#143E3D', snow: true },
    { pos: [6.5, 0.15, -3.5], r: 2.4, h: 2.6, color: '#1F5C5B', snow: true },
    { pos: [-5.6, -0.05, -3.2], r: 2.1, h: 2.1, color: '#3D7A57' },
    { pos: [5.4, -0.1, -8.8], r: 2.5, h: 2.3, color: '#C68B3C' },
    { pos: [-5.2, -0.2, -10.5], r: 2.3, h: 1.9, color: '#1F5C5B' },
    { pos: [3.2, -0.35, -15.0], r: 2.8, h: 1.7, color: '#2B7B79' },
  ];

  return (
    <group>
      {/* Ground terrain plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.92, -5]}>
        <planeGeometry args={[48, 48]} />
        <meshStandardMaterial color="#EAE7DF" roughness={0.95} />
      </mesh>

      {/* Coastal water band in distance */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[-2, -0.89, -15]}>
        <planeGeometry args={[28, 8]} />
        <meshStandardMaterial color="#DCEAE8" roughness={0.35} metalness={0.1} />
      </mesh>

      {mountains.map((m, idx) => (
        <group key={idx} position={m.pos}>
          <mesh>
            <coneGeometry args={[m.r, m.h, 6]} />
            <meshStandardMaterial color={m.color} flatShading roughness={0.82} />
          </mesh>
          {m.snow && (
            <mesh position={[0, m.h * 0.28, 0]}>
              <coneGeometry args={[m.r * 0.45, m.h * 0.44, 6]} />
              <meshStandardMaterial color="#FAF9F6" flatShading roughness={0.45} />
            </mesh>
          )}
        </group>
      ))}
    </group>
  );
};

const HighAltitudePlane: React.FC<{ reducedMotion: boolean }> = ({ reducedMotion }) => {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = reducedMotion ? 0.4 : clock.getElapsedTime() * 0.28;
    const x = Math.sin(t) * 5.2 + 1.5;
    const z = -4.5 + Math.cos(t) * 3.8;
    const y = 2.45 + Math.sin(t * 2) * 0.18;
    ref.current.position.set(x, y, z);
    ref.current.lookAt(Math.sin(t + 0.05) * 5.2 + 1.5, y, -4.5 + Math.cos(t + 0.05) * 3.8);
  });

  return (
    <group ref={ref} scale={0.22}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.35, 2.2, 8]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.3} />
      </mesh>
      <mesh position={[0, 0, 0.1]}>
        <boxGeometry args={[2.9, 0.07, 0.55]} />
        <meshStandardMaterial color="#1F5C5B" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.34, -0.88]}>
        <boxGeometry args={[0.07, 0.46, 0.34]} />
        <meshStandardMaterial color="#C68B3C" />
      </mesh>
    </group>
  );
};

const MilestoneBeacons: React.FC<{ reducedMotion: boolean }> = ({ reducedMotion }) => {
  const milestones: Array<{ pos: [number, number, number]; color: string }> = [
    { pos: [-1.2, -0.1, 1.9], color: '#C68B3C' },
    { pos: [2.3, 0.0, -1.0], color: '#1F5C5B' },
    { pos: [3.9, -0.05, -5.2], color: '#C68B3C' },
    { pos: [0.9, -0.1, -9.9], color: '#1F5C5B' },
  ];

  return (
    <group>
      {milestones.map((m, idx) => (
        <Float key={idx} speed={reducedMotion ? 0 : 1.8} floatIntensity={reducedMotion ? 0 : 0.25}>
          <group position={m.pos}>
            <mesh position={[0, 0.28, 0]}>
              <octahedronGeometry args={[0.16, 0]} />
              <meshStandardMaterial color={m.color} emissive={m.color} emissiveIntensity={0.35} roughness={0.3} />
            </mesh>
            <mesh position={[0, -0.25, 0]}>
              <cylinderGeometry args={[0.02, 0.02, 0.7, 6]} />
              <meshStandardMaterial color="#6B6B70" />
            </mesh>
          </group>
        </Float>
      ))}
    </group>
  );
};

const CameraChoreography: React.FC<{
  scrollRef: React.MutableRefObject<number>;
  mouseRef: React.MutableRefObject<{ x: number; y: number }>;
  chapterBiasRef: React.MutableRefObject<number>;
  reducedMotion: boolean;
}> = ({ scrollRef, mouseRef, chapterBiasRef, reducedMotion }) => {
  const { camera } = useThree();

  useFrame(() => {
    const baseScroll = scrollRef.current;
    const blended = Math.min(1, Math.max(0, Math.max(baseScroll, chapterBiasRef.current * (1 - baseScroll))));
    const s = reducedMotion ? 0 : blended;
    const mx = reducedMotion ? 0 : mouseRef.current.x * 0.45;
    const my = reducedMotion ? 0 : mouseRef.current.y * 0.22;

    const targetX = THREE.MathUtils.lerp(1.4, -0.4, s) + mx;
    const targetY = THREE.MathUtils.lerp(1.25, 1.85, s) + my;
    const targetZ = THREE.MathUtils.lerp(6.4, -3.5, s);

    camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetX, 0.045);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY, 0.045);
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, targetZ, 0.045);
    camera.lookAt(0.6, -0.25, targetZ - 6.5);
  });

  return null;
};

export const ScenicJourneyWorld: React.FC<{
  reducedMotion?: boolean;
  activeChapter?: number;
}> = ({ reducedMotion = false, activeChapter = 0 }) => {
  const scrollRef = useRef(0);
  const mouseRef = useRef({ x: 0, y: 0 });
  const chapterBiasRef = useRef(0);
  const [webglOk] = useState(() => (typeof window !== 'undefined' ? isWebGLAvailable() : true));
  const [contextLost, setContextLost] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    chapterBiasRef.current = activeChapter === 0 ? 0 : activeChapter === 1 ? 0.42 : 0.82;
  }, [activeChapter]);

  const curve = useMemo(() => createHighwayCurve(), []);

  useEffect(() => {
    const onScroll = () => {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      scrollRef.current = window.scrollY / max;
    };
    const onMove = (e: MouseEvent) => {
      mouseRef.current.x = (e.clientX / window.innerWidth - 0.5) * 2;
      mouseRef.current.y = -(e.clientY / window.innerHeight - 0.5) * 2;
    };
    const onResize = () => setIsMobile(window.innerWidth < 768);

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  if (!webglOk || contextLost) {
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          background: 'linear-gradient(180deg, #DCEAE8 0%, #FAF9F6 55%, #FAF3E4 100%)',
        }}
      />
    );
  }

  return (
    <Canvas
      camera={{ position: [1.4, 1.25, 6.4], fov: 46 }}
      dpr={isMobile ? [1, 1.25] : [1, 1.65]}
      gl={{
        antialias: !isMobile,
        outputColorSpace: THREE.SRGBColorSpace,
        toneMapping: THREE.ACESFilmicToneMapping,
      }}
      onCreated={({ gl }) => {
        gl.domElement.addEventListener('webglcontextlost', () => setContextLost(true));
      }}
    >
      <fog attach="fog" args={['#FAF9F6', 12, 34]} />
      <SkyHorizonDome />
      <CameraChoreography
        scrollRef={scrollRef}
        mouseRef={mouseRef}
        chapterBiasRef={chapterBiasRef}
        reducedMotion={reducedMotion}
      />

      <ambientLight intensity={1.1} color="#FAF9F6" />
      <directionalLight position={[8, 10, 6]} intensity={1.2} color="#FFFFFF" />
      <directionalLight position={[-6, 3, -5]} intensity={0.45} color="#FAF3E4" />

      <LayeredLandscapes />
      <ScenicHighway curve={curve} />
      <CruiserVehicle curve={curve} reducedMotion={reducedMotion} />
      <HighAltitudePlane reducedMotion={reducedMotion} />
      <MilestoneBeacons reducedMotion={reducedMotion} />
    </Canvas>
  );
};

export default ScenicJourneyWorld;
