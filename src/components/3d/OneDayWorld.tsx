import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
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

// Consistent light editorial sky using private-page theme colours (#E8F0EF -> #FAF9F6)
const LightSkyDome: React.FC = () => {
  const uniforms = useMemo(
    () => ({
      uTop: { value: new THREE.Color('#DCEAE8') },
      uHorizon: { value: new THREE.Color('#FAF9F6') },
    }),
    []
  );

  return (
    <mesh scale={[-1, 1, 1]}>
      <sphereGeometry args={[46, 28, 20]} />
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
          uniform vec3 uTop;
          uniform vec3 uHorizon;
          varying vec3 vWorldPos;
          void main() {
            float h = normalize(vWorldPos).y;
            float t = smoothstep(-0.15, 0.7, h);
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
    ref.current.position.y = -0.3 + Math.sin(clock.getElapsedTime() * 0.55) * 0.06;
  });

  const peaks: Array<{ pos: [number, number, number]; radius: number; height: number; snowHeight: number }> = [
    { pos: [0, 0.95, 0], radius: 1.0, height: 1.85, snowHeight: 0.9 },
    { pos: [-0.9, 0.65, 0.3], radius: 0.72, height: 1.3, snowHeight: 0.62 },
    { pos: [0.88, 0.62, -0.25], radius: 0.78, height: 1.35, snowHeight: 0.66 },
  ];

  return (
    <group ref={ref} position={[2.3, -0.3, -0.5]}>
      <mesh position={[0, -0.65, 0]}>
        <coneGeometry args={[2.1, 1.5, 7]} />
        <meshStandardMaterial color="#174A49" flatShading roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[2.08, 2.1, 0.22, 7]} />
        <meshStandardMaterial color="#3D7A57" flatShading roughness={0.8} />
      </mesh>
      {peaks.map((pk, idx) => (
        <group key={idx} position={pk.pos}>
          <mesh>
            <coneGeometry args={[pk.radius, pk.height, 6]} />
            <meshStandardMaterial color="#1F5C5B" flatShading roughness={0.78} />
          </mesh>
          <mesh position={[0, pk.height * 0.28, 0]}>
            <coneGeometry args={[pk.radius * 0.52, pk.snowHeight, 6]} />
            <meshStandardMaterial color="#FFFFFF" flatShading roughness={0.45} />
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
      basePos[0] + Math.sin(t * 0.4) * 0.08,
      basePos[1] + Math.sin(t * 0.8) * 0.12,
      basePos[2]
    );
  });

  return (
    <group ref={ref} position={basePos} scale={0.3}>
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

const OrbitingPlane: React.FC<{ reducedMotion: boolean }> = ({ reducedMotion }) => {
  const planeRef = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!planeRef.current) return;
    const t = reducedMotion ? 0.5 : clock.getElapsedTime() * 0.42;
    const x = 1.9 + Math.cos(t) * 2.55;
    const z = Math.sin(t) * 1.85;
    const y = 0.85 + Math.sin(t * 2) * 0.28;
    planeRef.current.position.set(x, y, z);

    const nt = t + 0.05;
    planeRef.current.lookAt(1.9 + Math.cos(nt) * 2.55, 0.85 + Math.sin(nt * 2) * 0.28, Math.sin(nt) * 1.85);
    planeRef.current.rotateZ(-0.2);
  });

  return (
    <group ref={planeRef} scale={0.2}>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.38, 2.4, 10]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.35} />
      </mesh>
      <mesh position={[0, 0, 0.1]}>
        <boxGeometry args={[3.0, 0.08, 0.58]} />
        <meshStandardMaterial color="#1F5C5B" roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.36, -0.92]}>
        <boxGeometry args={[0.08, 0.5, 0.36]} />
        <meshStandardMaterial color="#9A6B1F" />
      </mesh>
    </group>
  );
};

const SoftClouds: React.FC<{ isMobile: boolean; reducedMotion: boolean }> = ({ isMobile, reducedMotion }) => {
  const groupRef = useRef<THREE.Group>(null);
  const clouds = useMemo(() => {
    const count = isMobile ? 8 : 18;
    return Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2;
      const r = 1.6 + (i % 4) * 1.45;
      return {
        x: 1.5 + Math.cos(a) * r,
        y: -1.4 - (i % 3) * 0.25,
        z: Math.sin(a) * r * 0.75,
        s: 0.45 + (i % 3) * 0.18,
      };
    });
  }, [isMobile]);

  useFrame(({ clock }) => {
    if (!groupRef.current || reducedMotion) return;
    groupRef.current.rotation.y = clock.getElapsedTime() * 0.02;
  });

  return (
    <group ref={groupRef}>
      {clouds.map((c, i) => (
        <mesh key={i} position={[c.x, c.y, c.z]} scale={[c.s * 1.4, c.s * 0.65, c.s]}>
          <sphereGeometry args={[0.85, 9, 9]} />
          <meshStandardMaterial color="#FFFFFF" transparent opacity={0.78} roughness={0.95} />
        </mesh>
      ))}
    </group>
  );
};

const ParallaxRig: React.FC<{
  mouse: React.MutableRefObject<{ x: number; y: number }>;
  reducedMotion: boolean;
}> = ({ mouse, reducedMotion }) => {
  const { camera } = useThree();
  useFrame(() => {
    const tx = reducedMotion ? 0 : mouse.current.x * 0.35;
    const ty = 0.6 + (reducedMotion ? 0 : mouse.current.y * 0.2);
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, tx, 0.04);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, ty, 0.04);
    camera.position.z = 6.8;
    camera.lookAt(0.75, 0.05, 0);
  });
  return null;
};

export const OneDayWorld: React.FC<{
  reducedMotion?: boolean;
}> = ({ reducedMotion = false }) => {
  const mouse = useRef({ x: 0, y: 0 });
  const [webglOk] = useState(() => (typeof window !== 'undefined' ? isWebGLAvailable() : true));
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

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
          background: 'linear-gradient(180deg, #E8F0EF 0%, #FAF9F6 100%)',
        }}
      />
    );
  }

  return (
    <Canvas
      camera={{ position: [0, 0.6, 6.8], fov: 42 }}
      dpr={isMobile ? [1, 1.35] : [1, 2]}
      gl={{
        antialias: !isMobile,
        outputColorSpace: THREE.SRGBColorSpace,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.0,
      }}
    >
      <LightSkyDome />
      <ParallaxRig mouse={mouse} reducedMotion={reducedMotion} />

      <ambientLight intensity={1.05} color="#FAF9F6" />
      <directionalLight position={[6, 7, 5]} intensity={1.15} color="#FFFFFF" />
      <directionalLight position={[-5, 2, -4]} intensity={0.4} color="#E8F0EF" />

      <SoftClouds isMobile={isMobile} reducedMotion={reducedMotion} />
      <HimalayanIsland reducedMotion={reducedMotion} />
      <OrbitingPlane reducedMotion={reducedMotion} />

      <HotAirBalloon basePos={[0.2, 1.35, 0.7]} color="#9A6B1F" phase={0} reducedMotion={reducedMotion} />
      <HotAirBalloon basePos={[3.7, 1.5, -0.5]} color="#3D7A57" phase={1.7} reducedMotion={reducedMotion} />
      <HotAirBalloon basePos={[0.9, 1.9, -1.0]} color="#A4483A" phase={3.1} reducedMotion={reducedMotion} />
    </Canvas>
  );
};

export default OneDayWorld;
