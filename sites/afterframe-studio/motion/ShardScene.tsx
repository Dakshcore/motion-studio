"use client";

import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { ScrollTrigger, useMotion, useReducedMotion, useStill } from "./core";

type Props = {
  /** HTML laid over the canvas. It can read scroll progress from the CSS variable --p. */
  children?: ReactNode;
  /** Two lines shown over the object: the first gives way to the second as scroll goes 0 to 1. Under reduced motion both show, stacked. */
  lines?: [string, string];
  /** Classes added to both lines (size, case). The second line is accent coloured by default. */
  linesClassName?: string;
  /** Scroll distance the scene is held for, in screen heights. */
  length?: number;
  /** Body colour of the sculpture. */
  color?: string;
  /** Rim light and the few highlighted shards. */
  accent?: string;
  /** Start blown apart and assemble on scroll, instead of the other way round. */
  assemble?: boolean;
  className?: string;
};

const vertex = /* glsl */ `
  attribute vec3 aCenter;
  attribute float aRand;
  uniform float uExplode;
  uniform float uTime;
  varying vec3 vN;
  varying vec3 vPos;
  varying float vRand;

  mat3 rotAxis(vec3 a, float t) {
    float c = cos(t), s = sin(t), o = 1.0 - c;
    return mat3(
      o * a.x * a.x + c,       o * a.x * a.y + a.z * s, o * a.z * a.x - a.y * s,
      o * a.x * a.y - a.z * s, o * a.y * a.y + c,       o * a.y * a.z + a.x * s,
      o * a.z * a.x + a.y * s, o * a.y * a.z - a.x * s, o * a.z * a.z + c);
  }

  void main() {
    vec3 n = normalize(aCenter);
    float e = uExplode * (0.35 + aRand * 1.4);
    vec3 axis = normalize(vec3(aRand - 0.5, fract(aRand * 7.3) - 0.5, fract(aRand * 3.1) - 0.5) + 1e-3);
    mat3 R = rotAxis(axis, e * 2.4);
    vec3 local = (position - aCenter) * (1.0 - 0.25 * uExplode);
    vec3 p = aCenter + R * local + n * e * 1.6 + n * sin(uTime * 0.6 + aRand * 6.2832) * 0.03;
    vN = normalize(normalMatrix * (R * n));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vPos = mv.xyz;
    vRand = aRand;
    gl_Position = projectionMatrix * mv;
  }
`;

const fragment = /* glsl */ `
  precision highp float;
  uniform vec3 uColor;
  uniform vec3 uAccent;
  varying vec3 vN;
  varying vec3 vPos;
  varying float vRand;

  void main() {
    vec3 n = normalize(vN);
    if (!gl_FrontFacing) n = -n;
    float diffuse = max(dot(n, normalize(vec3(0.5, 0.8, 0.6))), 0.0);
    float rim = pow(1.0 - max(dot(n, normalize(-vPos)), 0.0), 3.0);
    vec3 col = uColor * (0.12 + 0.88 * diffuse) + uAccent * rim * 0.9;
    col = mix(col, uAccent * (0.35 + 0.65 * diffuse), step(0.93, vRand));
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

/* An icosphere cut into its triangles. Each triangle knows its own centre, so the shader can move it alone. */
function makeShards() {
  const geo = new THREE.IcosahedronGeometry(1.35, 2);
  const pos = geo.getAttribute("position");
  const centers = new Float32Array(pos.count * 3);
  const rands = new Float32Array(pos.count);
  const c = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 3) {
    c.set(0, 0, 0);
    for (let j = 0; j < 3; j++) c.add(new THREE.Vector3().fromBufferAttribute(pos, i + j));
    c.divideScalar(3);
    // Seeded from the face index so the layout is the same on every visit.
    const rand = Math.abs(Math.sin((i / 3 + 1) * 12.9898) * 43758.5453) % 1;
    for (let j = 0; j < 3; j++) {
      c.toArray(centers, (i + j) * 3);
      rands[i + j] = rand;
    }
  }
  geo.setAttribute("aCenter", new THREE.BufferAttribute(centers, 3));
  geo.setAttribute("aRand", new THREE.BufferAttribute(rands, 1));
  return geo;
}

type ShardsProps = {
  progress: RefObject<number>;
  color: string;
  accent: string;
  assemble: boolean;
  still: boolean;
};

function Shards({ progress, color, accent, assemble, still }: ShardsProps) {
  const group = useRef<THREE.Group>(null);
  const mat = useRef<THREE.ShaderMaterial>(null);
  const pointer = useRef(new THREE.Vector2());
  const geometry = useMemo(() => makeShards(), []);
  const invalidate = useThree((s) => s.invalidate);

  // The loop draws on demand when still, so ask for the still frame.
  useEffect(() => {
    if (!still) return;
    const ids = [0, 150, 500].map((ms) => window.setTimeout(() => invalidate(), ms));
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [still, invalidate]);

  const args = useMemo(
    () =>
      [
        {
          vertexShader: vertex,
          fragmentShader: fragment,
          side: THREE.DoubleSide,
          uniforms: {
            uExplode: { value: 0 },
            uTime: { value: 0 },
            uColor: { value: new THREE.Color() },
            uAccent: { value: new THREE.Color() },
          },
        },
      ] as [THREE.ShaderMaterialParameters],
    [],
  );

  useEffect(() => () => geometry.dispose(), [geometry]);

  useEffect(() => {
    if (still) return;
    const on = (e: PointerEvent) =>
      pointer.current.set((e.clientX / window.innerWidth) * 2 - 1, -((e.clientY / window.innerHeight) * 2 - 1));
    window.addEventListener("pointermove", on);
    return () => window.removeEventListener("pointermove", on);
  }, [still]);

  useFrame((state, delta) => {
    const u = mat.current?.uniforms;
    const g = group.current;
    if (!u || !g) return;
    const p = progress.current ?? 0;
    u.uTime.value = still ? 0 : u.uTime.value + delta;
    u.uExplode.value = assemble ? 1 - p : p;
    u.uColor.value.set(color);
    u.uAccent.value.set(accent);
    g.rotation.y = u.uTime.value * 0.15 + p * Math.PI;
    g.rotation.x = 0.25 + p * 0.5;
    // Camera parallax: ease toward the pointer, keep looking at the centre.
    const k = still ? 1 : 1 - Math.exp(-delta * 3);
    state.camera.position.x += (pointer.current.x * 0.7 - state.camera.position.x) * k;
    state.camera.position.y += (pointer.current.y * 0.45 - state.camera.position.y) * k;
    state.camera.lookAt(0, 0, 0);
  });

  return (
    <group ref={group}>
      <mesh geometry={geometry}>
        <shaderMaterial ref={mat} args={args} />
      </mesh>
    </group>
  );
}

/*
  A 3D sculpture held on screen while the page scrolls. Scroll progress blows it apart into
  shards (or assembles it), the pointer moves the camera, and HTML children sit on top.
  The same progress is written to --p on the section for the overlay to use.
  Under reduced motion it renders one still frame of the whole sculpture and takes one screen.
*/
export function ShardScene({
  children,
  lines,
  linesClassName = "",
  length = 2,
  color = "#eceae2",
  accent = "#ff5b24",
  assemble = false,
  className = "",
}: Props) {
  const progress = useRef(0);
  const reduced = useReducedMotion();
  const still = useStill();
  const ref = useMotion<HTMLElement>(({ root, motion }) => {
    if (!motion) return;
    ScrollTrigger.create({
      trigger: root,
      start: "top top",
      end: "bottom bottom",
      onUpdate: (self) => {
        progress.current = self.progress;
        root.style.setProperty("--p", self.progress.toFixed(4));
      },
    });
    return () => {
      progress.current = 0;
    };
  });

  return (
    <section
      ref={ref}
      data-block="ShardScene"
      className={`relative ${className}`}
      style={{ height: reduced ? "100svh" : `${(length + 1) * 100}svh`, ["--p" as string]: 0 }}
    >
      <div className="sticky top-0 h-[100svh] overflow-hidden">
        <div className="absolute inset-0" aria-hidden="true" data-final>
          <Canvas
            dpr={[1, 1.75]}
            camera={{ position: [0, 0, 5.2], fov: 38 }}
            gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
            frameloop={still ? "demand" : "always"}
          >
            <Shards progress={progress} color={color} accent={accent} assemble={assemble && !reduced} still={still} />
          </Canvas>
        </div>
        <div className="relative h-full" data-final>
          {lines ? (
            <div className="pointer-events-none absolute inset-0 grid place-content-center place-items-center gap-6 px-5 text-center">
              <h2
                className={`display max-w-[18ch] text-[clamp(2.2rem,7vw,6rem)] leading-[0.95] [grid-area:1/1] motion-reduce:[grid-area:auto] motion-reduce:opacity-100! ${linesClassName}`}
                style={{ opacity: "calc(1 - var(--p) * 2)" }}
              >
                {lines[0]}
              </h2>
              <p
                className={`display max-w-[18ch] text-[clamp(2.2rem,7vw,6rem)] leading-[0.95] text-accent [grid-area:1/1] motion-reduce:[grid-area:auto] motion-reduce:opacity-100! ${linesClassName}`}
                style={{ opacity: "calc(var(--p) * 2 - 1)" }}
              >
                {lines[1]}
              </p>
            </div>
          ) : null}
          {children}
        </div>
      </div>
    </section>
  );
}
