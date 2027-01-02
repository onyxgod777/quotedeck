"use client";

import { useEffect, useRef } from "react";

/**
 * Animated 3D background for the public and sign-in pages. It draws a slow
 * field of glowing points, a wireframe polyhedron and two orbit rings with
 * three.js. Visitors who ask for reduced motion get one still frame. If WebGL
 * is not available, the CSS background behind the canvas stays visible.
 */
export function FuturisticBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let stopped = false;
    let cleanup: (() => void) | undefined;

    const start = async () => {
      let THREE: typeof import("three");
      try {
        THREE = await import("three");
      } catch {
        return;
      }
      if (stopped) return;

      let webgl: import("three").WebGLRenderer;
      try {
        webgl = new THREE.WebGLRenderer({
          canvas,
          alpha: true,
          antialias: true,
          powerPreference: "low-power",
        });
      } catch {
        return;
      }
      const renderer = webgl;

      const reduceMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      const narrow = window.innerWidth < 760;

      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
      renderer.setClearColor(0x000000, 0);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100);
      camera.position.set(0, 0, 9.5);

      const world = new THREE.Group();
      scene.add(world);

      // Point field, like distant stars in blue, indigo and orange.
      const count = narrow ? 520 : 1100;
      const positions = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const palette = [
        new THREE.Color("#65c8ff"),
        new THREE.Color("#7d8cff"),
        new THREE.Color("#ff8a3d"),
      ];
      for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 28;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 14;
        positions[i * 3 + 2] = -7 + Math.random() * 13;
        const pick = Math.random();
        const color =
          pick > 0.82 ? palette[2] : pick > 0.4 ? palette[1] : palette[0];
        const dim = 0.45 + Math.random() * 0.55;
        colors[i * 3] = color.r * dim;
        colors[i * 3 + 1] = color.g * dim;
        colors[i * 3 + 2] = color.b * dim;
      }
      const starGeometry = new THREE.BufferGeometry();
      starGeometry.setAttribute(
        "position",
        new THREE.BufferAttribute(positions, 3)
      );
      starGeometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      const stars = new THREE.Points(
        starGeometry,
        new THREE.PointsMaterial({
          size: 0.06,
          vertexColors: true,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          sizeAttenuation: true,
        })
      );
      world.add(stars);

      // Wireframe polyhedron with a small orange core, on the right side.
      const orb = new THREE.Group();
      orb.add(
        new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(2.35, 0)),
          new THREE.LineBasicMaterial({
            color: 0x5fa8ff,
            transparent: true,
            opacity: 0.34,
          })
        )
      );
      orb.add(
        new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.OctahedronGeometry(0.85, 0)),
          new THREE.LineBasicMaterial({
            color: 0xff8a3d,
            transparent: true,
            opacity: 0.7,
          })
        )
      );
      const orbBaseX = narrow ? 1.1 : 4.6;
      const orbBaseY = narrow ? 1.8 : 0.6;
      orb.position.set(orbBaseX, orbBaseY, -2);
      orb.scale.setScalar(narrow ? 0.72 : 1);
      world.add(orb);

      // Two tilted orbit rings with small glowing beads.
      const beadGeometry = new THREE.SphereGeometry(0.055, 10, 10);
      const makeOrbit = (
        radius: number,
        tiltX: number,
        tiltY: number,
        color: number,
        opacity: number,
        beadColor: number,
        beadCount: number
      ) => {
        const tilt = new THREE.Group();
        tilt.rotation.x = tiltX;
        tilt.rotation.y = tiltY;
        const spin = new THREE.Group();
        spin.add(
          new THREE.Mesh(
            new THREE.TorusGeometry(radius, 0.012, 8, 160),
            new THREE.MeshBasicMaterial({
              color,
              transparent: true,
              opacity,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          )
        );
        const beadMaterial = new THREE.MeshBasicMaterial({
          color: beadColor,
          transparent: true,
          opacity: 0.95,
        });
        for (let i = 0; i < beadCount; i++) {
          const bead = new THREE.Mesh(beadGeometry, beadMaterial);
          const angle = (i / beadCount) * Math.PI * 2 + 0.6;
          bead.position.set(
            Math.cos(angle) * radius,
            Math.sin(angle) * radius,
            0
          );
          spin.add(bead);
        }
        tilt.add(spin);
        return { tilt, spin };
      };
      const orbits = new THREE.Group();
      const orbitA = makeOrbit(3.05, 1.15, 0.15, 0xff8a3d, 0.4, 0xffb072, 3);
      const orbitB = makeOrbit(3.55, -0.95, 0.5, 0x65c8ff, 0.28, 0x9adcff, 2);
      orbits.add(orbitA.tilt, orbitB.tilt);
      orbits.position.copy(orb.position);
      orbits.scale.copy(orb.scale);
      world.add(orbits);

      const pointer = { x: 0, y: 0 };
      const onPointerMove = (event: PointerEvent) => {
        pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
        pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
      };
      window.addEventListener("pointermove", onPointerMove, { passive: true });

      const resize = () => {
        const width = window.innerWidth;
        const height = window.innerHeight;
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
        renderer.setSize(width, height, false);
        camera.aspect = width / Math.max(height, 1);
        camera.updateProjectionMatrix();
      };
      window.addEventListener("resize", resize);
      resize();

      let raf = 0;
      const clock = new THREE.Clock();
      const frame = () => {
        raf = requestAnimationFrame(frame);
        const t = clock.getElapsedTime();
        stars.rotation.y = t * 0.02;
        stars.rotation.x = Math.sin(t * 0.06) * 0.04;
        orb.rotation.y = t * 0.16;
        orb.rotation.x = Math.sin(t * 0.2) * 0.18;
        orb.position.y = orbBaseY + Math.sin(t * 0.45) * 0.25;
        orbits.position.y = orb.position.y;
        orbitA.spin.rotation.z = t * 0.35;
        orbitB.spin.rotation.z = -t * 0.24;
        camera.position.x += (pointer.x * 0.65 - camera.position.x) * 0.035;
        camera.position.y += (-pointer.y * 0.4 - camera.position.y) * 0.035;
        camera.lookAt(0, 0, 0);
        renderer.render(scene, camera);
      };

      if (reduceMotion) {
        camera.lookAt(0, 0, 0);
        renderer.render(scene, camera);
      } else {
        frame();
      }

      const onVisibility = () => {
        if (reduceMotion) return;
        if (document.hidden) {
          cancelAnimationFrame(raf);
          raf = 0;
        } else if (raf === 0) {
          frame();
        }
      };
      document.addEventListener("visibilitychange", onVisibility);

      cleanup = () => {
        cancelAnimationFrame(raf);
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("resize", resize);
        document.removeEventListener("visibilitychange", onVisibility);
        scene.traverse((object) => {
          const item = object as unknown as {
            geometry?: { dispose?: () => void };
            material?: { dispose?: () => void } | { dispose?: () => void }[];
          };
          item.geometry?.dispose?.();
          if (Array.isArray(item.material)) {
            for (const material of item.material) material.dispose?.();
          } else {
            item.material?.dispose?.();
          }
        });
        renderer.dispose();
      };
    };

    start().catch(() => {
      // If anything fails, the CSS background stays visible.
    });

    return () => {
      stopped = true;
      cleanup?.();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="bg-canvas no-print"
      aria-hidden="true"
    />
  );
}
