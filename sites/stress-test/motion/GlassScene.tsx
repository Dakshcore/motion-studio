"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, MeshTransmissionMaterial } from "@react-three/drei";
import { Bloom, EffectComposer, Noise, Vignette } from "@react-three/postprocessing";
import type { EffectComposer as Composer } from "postprocessing";
import { easing } from "maath";
import * as THREE from "three";
import { ScrollTrigger, useMotion, useReducedMotion, useStill } from "./core";

type Shape = "knot" | "ring" | "gem" | "orb";

type Props = {
  /** HTML laid over the canvas. It can read scroll progress from the CSS variable --p. */
  children?: ReactNode;
  /** Scroll distance the scene is held for, in screen heights. */
  length?: number;
  shape?: Shape;
  /** Scene background. Use the site's ground colour. */
  ground?: string;
  /** Tint of the glass. */
  tint?: string;
  /** Colour of the glowing bars behind the glass and of one studio light. */
  accent?: string;
  className?: string;
};

// Phones and small laptops get a cheaper glass and no post effects.
const noop = () => () => {};
const isLite = () => window.matchMedia("(pointer: coarse)").matches || (navigator.hardwareConcurrency ?? 8) <= 4;

function Glass({
  progress,
  shape,
  tint,
  accent,
  still,
  lite,
}: {
  progress: RefObject<number>;
  shape: Shape;
  tint: string;
  accent: string;
  still: boolean;
  lite: boolean;
}) {
  const body = useRef<THREE.Group>(null);
  const bars = useRef<THREE.Group>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const composer = useRef<Composer>(null);
  const invalidate = useThree((s) => s.invalidate);
  // On a tall, narrow screen the glass is scaled down so it still fits the width.
  const fit = useThree((s) => Math.min(1, (s.size.width / s.size.height) * 1.1));

  useEffect(() => {
    const on = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", on);
    return () => window.removeEventListener("pointermove", on);
  }, []);

  // Under reduced motion the canvas only draws on demand. Ask for a few frames so the
  // lighting and the refraction are ready in the still picture.
  useEffect(() => {
    if (!still) return;
    const ids = [0, 150, 500, 1200].map((ms) => window.setTimeout(() => invalidate(), ms));
    return () => ids.forEach((id) => window.clearTimeout(id));
  }, [still, invalidate, shape, tint, accent]);

  useFrame((state, delta) => {
    // The grain is drawn from a clock that each effect pass keeps for itself. It starts at
    // the first frame, which is not the same moment in every visit, so the still picture
    // holds it at 0. Without this two still frames of the same page differ in their grain.
    for (const pass of composer.current?.passes ?? []) {
      const timed = pass as unknown as { timeScale?: number; fullscreenMaterial?: { time?: number } };
      if (typeof timed.timeScale !== "number") continue;
      timed.timeScale = still ? 0 : 1;
      if (still && timed.fullscreenMaterial && typeof timed.fullscreenMaterial.time === "number") timed.fullscreenMaterial.time = 0;
    }
    const g = body.current;
    if (!g) return;
    const p = progress.current ?? 0;
    const t = still ? 0 : state.clock.elapsedTime;
    const { x, y } = still ? { x: 0, y: 0 } : pointer.current;
    const rx = 0.35 + p * Math.PI * 0.6 - y * 0.25;
    const ry = t * 0.12 + p * Math.PI * 1.5 + x * 0.4;
    if (still) {
      g.rotation.set(rx, ry, 0);
      g.position.set(0, 0, 0);
      state.camera.position.set(0, 0, 5.2);
    } else {
      easing.dampE(g.rotation, [rx, ry, 0], 0.25, delta);
      easing.damp3(g.position, [0, Math.sin(t * 0.6) * 0.08, 0], 0.4, delta);
      easing.damp3(state.camera.position, [x * 0.5, y * 0.3, 5.2 - p * 0.8], 0.3, delta);
    }
    state.camera.lookAt(0, 0, 0);
    if (bars.current) bars.current.rotation.z = -0.35 + p * Math.PI * 0.5;
  });

  return (
    <>
      <group ref={bars} position={[0, 0, -2.6]}>
        {[-1.5, 0, 1.5].map((y, i) => (
          <mesh key={y} position={[i === 1 ? 0.6 : -0.4, y, 0]}>
            <planeGeometry args={[i === 1 ? 7 : 4.5, 0.14]} />
            <meshBasicMaterial color={accent} toneMapped={false} />
          </mesh>
        ))}
      </group>
      <group ref={body} scale={fit}>
        <mesh>
          {shape === "knot" && <torusKnotGeometry args={[0.9, 0.32, lite ? 120 : 220, lite ? 20 : 32]} />}
          {shape === "ring" && <torusGeometry args={[1.05, 0.42, lite ? 32 : 48, lite ? 80 : 128]} />}
          {shape === "gem" && <icosahedronGeometry args={[1.35, 0]} />}
          {shape === "orb" && <sphereGeometry args={[1.3, 64, 64]} />}
          <MeshTransmissionMaterial
            samples={lite ? 3 : 6}
            resolution={lite ? 256 : 512}
            transmission={1}
            thickness={0.9}
            roughness={0.06}
            ior={1.3}
            chromaticAberration={0.35}
            anisotropicBlur={0.2}
            distortion={0.25}
            distortionScale={0.4}
            temporalDistortion={still ? 0 : 0.15}
            color={tint}
          />
        </mesh>
      </group>
      <Environment resolution={256}>
        <Lightformer form="rect" intensity={3} position={[0, 4, 2]} scale={[6, 2, 1]} />
        <Lightformer form="ring" color={accent} intensity={4} position={[-4, 0, 2]} scale={3} />
        <Lightformer form="rect" intensity={1.5} position={[4, -1, 3]} rotation-y={-Math.PI / 2} scale={[2, 6, 1]} />
      </Environment>
      {!lite && (
        <EffectComposer ref={composer} multisampling={0}>
          <Bloom mipmapBlur luminanceThreshold={0.7} intensity={0.9} />
          <Noise opacity={0.05} />
          <Vignette eskil={false} offset={0.2} darkness={0.8} />
        </EffectComposer>
      )}
    </>
  );
}

/*
  A piece of glass held on screen while the scroll turns it. It bends the light of three
  glowing bars behind it, with bloom, grain and a vignette on top. Built with drei
  (MeshTransmissionMaterial, Environment), @react-three/postprocessing and maath.

  The lighting is made in code, so nothing is fetched from another server. Under reduced
  motion it is one still frame and the section is one screen tall.
*/
export function GlassScene({
  children,
  length = 2,
  shape = "knot",
  ground = "#0f0f0d",
  tint = "#ffffff",
  accent = "#ff5b24",
  className = "",
}: Props) {
  const progress = useRef(0);
  const reduced = useReducedMotion();
  const still = useStill();
  const lite = useSyncExternalStore(noop, isLite, () => false);
  const [inView, setInView] = useState(true);

  const ref = useMotion<HTMLElement>(({ root, motion }) => {
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    io.observe(root);
    if (motion) {
      ScrollTrigger.create({
        trigger: root,
        start: "top top",
        end: "bottom bottom",
        onUpdate: (self) => {
          progress.current = self.progress;
          root.style.setProperty("--p", self.progress.toFixed(4));
        },
      });
    }
    return () => {
      io.disconnect();
      progress.current = 0;
    };
  });

  return (
    <section
      ref={ref}
      data-block="GlassScene"
      className={`relative ${className}`}
      style={{ height: reduced ? "100svh" : `${(length + 1) * 100}svh`, ["--p" as string]: 0 }}
    >
      <div className="sticky top-0 h-[100svh] overflow-hidden" style={{ background: ground }}>
        <div className="absolute inset-0" aria-hidden="true" data-final>
          <Canvas
            dpr={lite ? [1, 1.25] : [1, 1.75]}
            camera={{ position: [0, 0, 5.2], fov: 38 }}
            gl={{ antialias: true, powerPreference: "high-performance" }}
            frameloop={still ? "demand" : inView ? "always" : "never"}
          >
            <color attach="background" args={[ground]} />
            <Glass progress={progress} shape={shape} tint={tint} accent={accent} still={still} lite={lite} />
          </Canvas>
        </div>
        <div className="relative h-full" data-final>{children}</div>
      </div>
    </section>
  );
}
