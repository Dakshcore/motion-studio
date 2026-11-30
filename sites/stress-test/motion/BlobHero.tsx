"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer } from "@react-three/drei";
import CustomShaderMaterial from "three-custom-shader-material/vanilla";
import { easing } from "maath";
import * as THREE from "three";
import { useStill } from "./core";

type Props = {
  /** Colour of the body. */
  color?: string;
  /** Colour of the side light reflected in it. */
  accent?: string;
  /** How far the surface moves, 0 to about 0.6. */
  amount?: number;
  /** Drift speed. 1 is the default. */
  speed?: number;
  /** Size and position. Usually "absolute inset-0". */
  className?: string;
};

const noop = () => () => {};
const isLite = () => window.matchMedia("(pointer: coarse)").matches || (navigator.hardwareConcurrency ?? 8) <= 4;

// Simplex noise by Ian McEwan and Stefan Gustavson (MIT), then a displaced sphere whose
// normals are rebuilt from two nearby points so the lighting follows the new surface.
const vertex = /* glsl */ `
  uniform float uTime;
  uniform float uAmount;

  vec4 permute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
  float snoise(vec3 v) {
    const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + 2.0 * C.xxx;
    vec3 x3 = x0 - 1.0 + 3.0 * C.xxx;
    i = mod(i, 289.0);
    vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 1.0 / 7.0;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
  }

  vec3 moved(vec3 p) {
    vec3 n = normalize(p);
    float d = snoise(n * 0.9 + uTime * 0.22) + 0.2 * snoise(n * 2.2 - uTime * 0.31);
    return p + n * d * uAmount;
  }

  void main() {
    vec3 n = normalize(position);
    vec3 t = normalize(abs(n.y) < 0.99 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0)));
    vec3 b = cross(n, t);
    float r = length(position);
    float e = 0.01;
    vec3 p = moved(position);
    vec3 pt = moved(normalize(n + t * e) * r);
    vec3 pb = moved(normalize(n + b * e) * r);
    csm_Position = p;
    csm_Normal = normalize(cross(pt - p, pb - p));
  }
`;

function Blob({ color, amount, speed, still, lite }: { color: string; amount: number; speed: number; still: boolean; lite: boolean }) {
  const group = useRef<THREE.Group>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const mesh = useRef<THREE.Mesh>(null);
  const material = useMemo(
    () =>
      new CustomShaderMaterial({
        baseMaterial: THREE.MeshPhysicalMaterial,
        vertexShader: vertex,
        uniforms: { uTime: { value: 0 }, uAmount: { value: 0 } },
        roughness: 0.22,
        metalness: 0.15,
        clearcoat: 1,
        clearcoatRoughness: 0.15,
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  const invalidate = useThree((s) => s.invalidate);
  // On a tall, narrow screen the body is scaled down so it still fits the width.
  const fit = useThree((s) => Math.min(1, (s.size.width / s.size.height) * 1.1));

  useEffect(() => {
    const on = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", on);
    return () => window.removeEventListener("pointermove", on);
  }, []);

  useEffect(() => {
    if (!still) return;
    const ids = [0, 150, 500, 1200].map((ms) => window.setTimeout(() => invalidate(), ms));
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [still, invalidate, color, amount]);

  useFrame((state, delta) => {
    const m = mesh.current?.material as (THREE.MeshPhysicalMaterial & { uniforms: Record<string, { value: number }> }) | undefined;
    const g = group.current;
    if (!m || !g) return;
    const u = m.uniforms;
    m.color.set(color);
    if (still) {
      u.uTime.value = 4;
      u.uAmount.value = amount;
      g.rotation.set(0, 0, 0);
      g.position.set(0, 0, 0);
      return;
    }
    const { x, y } = pointer.current;
    // Scrolling the hero away stirs the surface harder.
    const scroll = Math.min(window.scrollY / window.innerHeight, 1);
    u.uTime.value += delta * speed * (1 + scroll * 2);
    u.uAmount.value = amount * (1 + scroll * 0.6);
    easing.dampE(g.rotation, [-y * 0.3, x * 0.5, 0], 0.4, delta);
    easing.damp3(g.position, [x * 0.25, y * 0.15, 0], 0.5, delta);
  });

  return (
    <group ref={group} scale={fit}>
      <mesh ref={mesh} material={material}>
        <sphereGeometry args={[1.1, lite ? 96 : 192, lite ? 96 : 192]} />
      </mesh>
    </group>
  );
}

/*
  A soft lit body whose surface slowly moves. The pointer turns it, and scrolling away
  stirs it harder. Built with three-custom-shader-material (noise added to a standard
  lit material), drei (studio lighting made in code) and maath (easing).

  The canvas is see-through, so the section's own background shows behind it.
  Under reduced motion it is one still frame.
*/
export function BlobHero({
  color = "#eceae2",
  accent = "#ff5b24",
  amount = 0.3,
  speed = 1,
  className = "absolute inset-0",
}: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const reduced = useStill();
  const lite = useSyncExternalStore(noop, isLite, () => false);
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={wrap} data-block="BlobHero" className={className} aria-hidden="true">
      <Canvas
        dpr={lite ? [1, 1.25] : [1, 1.75]}
        camera={{ position: [0, 0, 5], fov: 38 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        frameloop={reduced ? "demand" : inView ? "always" : "never"}
      >
        <Blob color={color} amount={amount} speed={speed} still={reduced} lite={lite} />
        <Environment resolution={256}>
          <Lightformer form="rect" intensity={2.5} position={[0, 4, 3]} scale={[8, 3, 1]} />
          <Lightformer form="rect" color={accent} intensity={5} position={[-5, -1, 1]} rotation-y={Math.PI / 2} scale={[4, 6, 1]} />
          <Lightformer form="circle" intensity={1.2} position={[5, 1, 2]} rotation-y={-Math.PI / 2} scale={4} />
        </Environment>
      </Canvas>
    </div>
  );
}
