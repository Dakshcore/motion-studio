"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useStill } from "./core";

type Props = {
  /** Three colours: ground, main, highlight. */
  colors?: [string, string, string];
  /** Flow speed. 1 is the default drift. */
  speed?: number;
  /** Film grain amount, 0 to about 0.15. */
  grain?: number;
  /** Size and position. Usually "absolute inset-0". */
  className?: string;
};

const vertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Domain-warped noise mixed across three colours. The pointer pushes a soft bulge, scroll shifts the phase.
const fragment = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uScroll;
  uniform float uGrain;
  uniform vec2 uRes;
  uniform vec2 uPointer;
  uniform vec3 uA;
  uniform vec3 uB;
  uniform vec3 uC;
  varying vec2 vUv;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float fbm(vec2 p) {
    float v = 0.0, a = 0.5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.02 + vec2(17.3, 9.1); a *= 0.5; }
    return v;
  }

  void main() {
    vec2 aspect = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
    vec2 p = (vUv - 0.5) * aspect * 1.6;
    vec2 m = (uPointer - 0.5) * aspect * 1.6;
    float t = uTime * 0.08 + uScroll * 0.6;

    vec2 away = p - m;
    p += 0.9 * away * exp(-dot(away, away) * 3.0);

    vec2 q = vec2(fbm(p + t), fbm(p + vec2(5.2, 1.3) - t));
    vec2 r = vec2(fbm(p + 3.0 * q + vec2(1.7, 9.2) + t * 0.7), fbm(p + 3.0 * q + vec2(8.3, 2.8) - t * 0.5));
    float f = fbm(p + 3.0 * r);

    vec3 col = mix(uA, uB, smoothstep(0.25, 0.8, f));
    col = mix(col, uC, smoothstep(0.55, 1.05, length(r)) * 0.9);
    col *= 0.85 + 0.3 * f;
    col += (hash(vUv * uRes + fract(uTime)) - 0.5) * uGrain;

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

function Plane({ colors, speed, grain, still }: Required<Pick<Props, "colors" | "speed" | "grain">> & { still: boolean }) {
  const mat = useRef<THREE.ShaderMaterial>(null);
  const target = useRef(new THREE.Vector2(0.5, 0.5));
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
          depthTest: false,
          uniforms: {
            uTime: { value: 0 },
            uScroll: { value: 0 },
            uGrain: { value: 0 },
            uRes: { value: new THREE.Vector2(1, 1) },
            uPointer: { value: new THREE.Vector2(0.5, 0.5) },
            uA: { value: new THREE.Color() },
            uB: { value: new THREE.Color() },
            uC: { value: new THREE.Color() },
          },
        },
      ] as [THREE.ShaderMaterialParameters],
    [],
  );

  useEffect(() => {
    const on = (e: PointerEvent) => target.current.set(e.clientX / window.innerWidth, 1 - e.clientY / window.innerHeight);
    window.addEventListener("pointermove", on);
    return () => window.removeEventListener("pointermove", on);
  }, []);

  useFrame((state, delta) => {
    const u = mat.current?.uniforms;
    if (!u) return;
    // The still frame is always the same frame: time is 0, whenever the block went still.
    u.uTime.value = still ? 0 : u.uTime.value + delta * speed;
    u.uScroll.value = window.scrollY / window.innerHeight;
    u.uGrain.value = grain;
    u.uRes.value.set(state.size.width, state.size.height);
    if (still) u.uPointer.value.set(0.5, 0.5);
    else u.uPointer.value.lerp(target.current, 1 - Math.exp(-delta * 4));
    u.uA.value.set(colors[0]);
    u.uB.value.set(colors[1]);
    u.uC.value.set(colors[2]);
  });

  return (
    <mesh frustumCulled={false}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial ref={mat} args={args} />
    </mesh>
  );
}

/*
  A full-bleed animated gradient drawn by one fragment shader. Use it as a background layer and
  put real HTML text on top. It stops drawing when it is off screen, and under reduced motion it
  draws a single still frame.
*/
export function ShaderHero({
  colors = ["#0f0f0d", "#ff5b24", "#eceae2"],
  speed = 1,
  grain = 0.06,
  className = "absolute inset-0",
}: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const reduced = useStill();
  const [inView, setInView] = useState(true);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={wrap} data-block="ShaderHero" className={className} aria-hidden="true">
      <Canvas
        dpr={[1, 1.5]}
        gl={{ antialias: false, powerPreference: "high-performance" }}
        frameloop={reduced ? "demand" : inView ? "always" : "never"}
      >
        <Plane colors={colors} speed={speed} grain={grain} still={reduced} />
      </Canvas>
    </div>
  );
}
