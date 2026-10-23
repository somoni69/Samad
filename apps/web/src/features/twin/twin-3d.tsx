"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentRef } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { CameraControls, Environment, Html, Lightformer } from "@react-three/drei";
import { Bloom, EffectComposer, N8AO, SMAA, Vignette } from "@react-three/postprocessing";
import * as THREE from "three";
import { PARADISE_PROJECT_ID, formatArea, type Unit, type UnitStatus } from "@wedom/shared";
import { Button, Modal, STATUS_LABEL } from "@wedom/ui";
import { UnitDialog } from "@/features/sales/unit-dialog";
import { useDemo } from "@/lib/use-demo";
import { getScope, setScope, subscribeScope } from "@/lib/project-scope";

/**
 * Procedural 3D district map of Paradise Hall (prototype). Original stylized model: block sizes, layout and
 * surroundings are approximations from public renders, not drawings. Unit statuses come from the example data.
 */

const TINT: Record<UnitStatus, string> = { available: "#0F766E", reserved: "#CA8A04", installment: "#0369A1", sold: "#15803D" };
const RANK: UnitStatus[] = ["available", "reserved", "installment", "sold"];
const FLOOR_H = 3.2;
const PODIUM_H = 7;
const TOWER_W = 24;
const TOWER_D = 18;

type TimeOfDay = "day" | "evening" | "night";
type Weather = "clear" | "rain" | "snow";

type Preset = { top: string; horizon: string; bottom: string; fog: string; sun: string; sunI: number; hemiSky: string; hemiGround: string; hemiI: number; sunPos: [number, number, number]; env: number; windows: number; lamps: number; stars: number; exposure: number };

const SKY: Record<TimeOfDay, Preset> = {
  day: { top: "#7fa7d4", horizon: "#dfe9f2", bottom: "#e9edf0", fog: "#dde6ee", sun: "#fff1dc", sunI: 2.5, hemiSky: "#d4e2f2", hemiGround: "#a89c86", hemiI: 0.55, sunPos: [170, 240, 130], env: 0.45, windows: 0, lamps: 0, stars: 0, exposure: 1 },
  evening: { top: "#4f5f8f", horizon: "#f2a66f", bottom: "#e8b48d", fog: "#d9a988", sun: "#ff9a5a", sunI: 2.1, hemiSky: "#f1c7a6", hemiGround: "#5e4f47", hemiI: 0.5, sunPos: [-280, 45, 110], env: 0.3, windows: 0.9, lamps: 1.4, stars: 0.15, exposure: 1 },
  night: { top: "#050a16", horizon: "#1b2a44", bottom: "#121a28", fog: "#141f31", sun: "#9db2e6", sunI: 0.3, hemiSky: "#2b3c5e", hemiGround: "#0c1016", hemiI: 0.2, sunPos: [-140, 210, -170], env: 0.1, windows: 2.4, lamps: 3.2, stars: 1, exposure: 1.05 },
};

/** Shared animated light levels, eased in Atmosphere and read by materials each frame. */
const LIGHT = { windows: 0, lamps: 0 };

type Quality = "high" | "medium" | "low";

/** Block id -> place on the podium ring. Front row А Б В faces the main street, back row Г Д Е the canal. */
const PLACES: Record<string, { x: number; z: number; letter: string }> = {
  "blk-ph-a": { x: -45, z: 38, letter: "А" },
  "blk-ph-b": { x: 0, z: 38, letter: "Б" },
  "blk-ph-v": { x: 45, z: 38, letter: "В" },
  "blk-ph-g": { x: -45, z: -38, letter: "Г" },
  "blk-ph-d": { x: 0, z: -38, letter: "Д" },
  "blk-ph-e": { x: 45, z: -38, letter: "Е" },
};

function rng(seed: number) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return value / 2147483647;
  };
}

function topStatus(units: Unit[]): UnitStatus | null {
  for (const status of RANK) if (units.some((unit) => unit.status === status)) return status;
  return null;
}

/* ---------- textures ---------- */

function noiseCanvas(size: number, base: string, spread: number, seed: number, specks = 0) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d")!;
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  const random = rng(seed);
  const image = g.getImageData(0, 0, size, size);
  for (let i = 0; i < image.data.length; i += 4) {
    const n = (random() - 0.5) * spread;
    image.data[i] += n;
    image.data[i + 1] += n;
    image.data[i + 2] += n;
  }
  g.putImageData(image, 0, 0);
  for (let i = 0; i < specks; i += 1) {
    g.fillStyle = random() < 0.5 ? "rgba(0,0,0,0.08)" : "rgba(255,255,255,0.08)";
    g.fillRect(random() * size, random() * size, 1 + random() * 3, 1 + random() * 3);
  }
  return canvas;
}

function noiseTexture(base: string, spread: number, seed: number, repeat: number, specks = 0) {
  const texture = new THREE.CanvasTexture(noiseCanvas(256, base, spread, seed, specks));
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat, repeat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Tile = 4 bays (12 m) x 1 floor. Draws colour, and a matching roughness/metalness map so glass reflects. */
function drawFacade(g: CanvasRenderingContext2D, mode: "color" | "pbr") {
  const W = 512;
  const H = 128;
  const c = mode === "color";
  g.fillStyle = c ? "#efe9df" : "rgb(0,235,0)";
  g.fillRect(0, 0, W, H);
  if (c) {
    const random = rng(3);
    for (let i = 0; i < 900; i += 1) {
      g.fillStyle = random() < 0.5 ? "rgba(90,70,50,0.05)" : "rgba(255,255,255,0.06)";
      g.fillRect(random() * W, random() * H, 2, 2);
    }
  }
  for (let bay = 0; bay < 4; bay += 1) {
    const x = bay * 128;
    // frame
    g.fillStyle = c ? "#4a4f55" : "rgb(0,120,140)";
    g.fillRect(x + 16, 18, 96, 84);
    // glass panes
    const pane = (px: number, pw: number) => {
      if (c) {
        const grad = g.createLinearGradient(0, 22, 0, 98);
        grad.addColorStop(0, "#9fb4c6");
        grad.addColorStop(0.45, "#5d7488");
        grad.addColorStop(1, "#3e5163");
        g.fillStyle = grad;
      } else g.fillStyle = "rgb(0,25,200)";
      g.fillRect(px, 22, pw, 76);
    };
    pane(x + 20, 42);
    pane(x + 66, 42);
    // balcony slab and railing line
    g.fillStyle = c ? "#d9d2c6" : "rgb(0,220,0)";
    g.fillRect(x + 8, 102, 112, 10);
    g.fillStyle = c ? "rgba(60,66,72,0.55)" : "rgb(0,110,160)";
    g.fillRect(x + 8, 80, 112, 3);
    for (let r = 0; r < 12; r += 1) g.fillRect(x + 10 + r * 9.5, 80, 1.5, 22);
  }
  // bronze vertical accent and floor line
  g.fillStyle = c ? "#8b6a4c" : "rgb(0,90,180)";
  g.fillRect(252, 0, 8, H);
  g.fillStyle = c ? "#e2dbcf" : "rgb(0,230,0)";
  g.fillRect(0, 120, W, 8);
}

function facadeTextures() {
  const make = (mode: "color" | "pbr") => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 128;
    drawFacade(canvas.getContext("2d")!, mode);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    if (mode === "color") texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  };
  return { map: make("color"), pbr: make("pbr") };
}

/** 8 bays x 8 floors of randomly lit windows for evening and night (matches the 2-pane window layout). */
function windowGlowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 1024;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#000000";
  g.fillRect(0, 0, 1024, 1024);
  const random = rng(11);
  for (let row = 0; row < 8; row += 1) {
    for (let bay = 0; bay < 8; bay += 1) {
      if (random() < 0.45) continue;
      const warm = random();
      g.fillStyle = warm < 0.7 ? "#ffcf8a" : warm < 0.9 ? "#ffe6bd" : "#c9dcff";
      const dim = 0.55 + random() * 0.45;
      g.globalAlpha = dim;
      g.fillRect(bay * 128 + 20, row * 128 + 22, 88, 76);
    }
  }
  g.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.repeat.set(0.5, 0.125);
  return texture;
}

/** Tileable normal map of gentle ripples for the canal. */
function waterNormalTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d")!;
  const image = g.createImageData(size, size);
  const waves = [
    [3, 2, 0.9],
    [-5, 3, 0.6],
    [7, -4, 0.35],
    [2, 9, 0.25],
  ];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let dx = 0;
      let dy = 0;
      for (const [kx, ky, a] of waves) {
        const phase = ((kx * x + ky * y) / size) * Math.PI * 2;
        const d = Math.cos(phase) * a;
        dx += d * kx * 0.06;
        dy += d * ky * 0.06;
      }
      const i = (y * size + x) * 4;
      image.data[i] = 128 + dx * 60;
      image.data[i + 1] = 128 + dy * 60;
      image.data[i + 2] = 255;
      image.data[i + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(40, 2);
  return texture;
}

/** Box whose side UVs are in facade tiles (12 m x one floor), so every tower shares one material. */
function towerGeometry(w: number, h: number, d: number) {
  const geometry = new THREE.BoxGeometry(w, h, d);
  const uv = geometry.getAttribute("uv") as THREE.BufferAttribute;
  for (let face = 0; face < 6; face += 1) {
    const width = face < 2 ? d : face < 4 ? w : w;
    const height = face < 2 || face > 3 ? h : d;
    for (let i = 0; i < 4; i += 1) {
      const index = face * 4 + i;
      uv.setXY(index, uv.getX(index) * (width / 12), uv.getY(index) * (height / FLOOR_H));
    }
  }
  uv.needsUpdate = true;
  return geometry;
}

/* ---------- instancing helper ---------- */

function Instanced({ geometry, material, matrices, colors, cast = true, receive = false }: { geometry: THREE.BufferGeometry; material: THREE.Material; matrices: THREE.Matrix4[]; colors?: THREE.Color[]; cast?: boolean; receive?: boolean }) {
  // Decorative instances never take pointer events, so blocks and floors stay clickable through them.
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix));
    if (colors) colors.forEach((color, index) => mesh.setColorAt(index, color));
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [matrices, colors]);
  if (matrices.length === 0) return null;
  return <instancedMesh ref={ref} args={[geometry, material, matrices.length]} castShadow={cast} receiveShadow={receive} raycast={() => null} />;
}

const m4 = (x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ry = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz));

/* ---------- district ---------- */

function District({ quality }: { quality: Quality }) {
  const assets = useMemo(() => {
    const random = rng(42);
    const unit = new THREE.BoxGeometry(1, 1, 1);
    const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)];
    // Neighbour buildings around, away from the canal and the streets; some with a darker roof cap.
    const neighbours: THREE.Matrix4[] = [];
    const neighbourColors: THREE.Color[] = [];
    const caps: THREE.Matrix4[] = [];
    const palette = ["#ebe6dd", "#ddd6ca", "#e3e7ea", "#d5cec2", "#ece2d3", "#d9dcd6"];
    const zones: [number, number, number, number][] = [
      [-300, 300, 90, 280],
      [-300, -118, -95, 80],
      [140, 300, -95, 80],
    ];
    for (const [x0, x1, z0, z1] of zones) {
      for (let x = x0; x < x1; x += 34) {
        for (let z = z0; z < z1; z += 34) {
          if (random() < 0.25) continue;
          const w = 14 + random() * 14;
          const d = 14 + random() * 14;
          const h = 9 + random() * (random() < 0.2 ? 45 : 22);
          const cx = x + 17 + (random() - 0.5) * 6;
          const cz = z + 17 + (random() - 0.5) * 6;
          neighbours.push(m4(cx, h / 2, cz, w, h, d));
          neighbourColors.push(new THREE.Color(pick(palette)).offsetHSL(0, 0, (random() - 0.5) * 0.04));
          caps.push(m4(cx, h + 0.5, cz, w + 0.4, 1, d + 0.4));
          if (random() < 0.5) caps.push(m4(cx + (random() - 0.5) * w * 0.4, h + 1.6, cz + (random() - 0.5) * d * 0.4, 3 + random() * 3, 2, 3 + random() * 3));
        }
      }
    }
    // Lane markings on the main street (z = 68) and the side street (x = -100), plus zebra crossings.
    const dashes: THREE.Matrix4[] = [];
    for (let x = -300; x < 300; x += 9) dashes.push(m4(x, 0.06, 68, 4, 0.02, 0.25));
    for (let z = -100; z < 300; z += 9) dashes.push(m4(-100, 0.06, z, 0.25, 0.02, 4));
    for (let i = 0; i < 7; i += 1) dashes.push(m4(-6 + i * 2, 0.06, 68, 1, 0.02, 12));
    for (let i = 0; i < 6; i += 1) dashes.push(m4(-106 + i * 2.4, 0.06, 50, 1.2, 0.02, 9));
    // Kerbs along the main street.
    const kerbs: THREE.Matrix4[] = [m4(0, 0.15, 59.8, 620, 0.3, 0.4), m4(0, 0.15, 76.2, 620, 0.3, 0.4)];
    // Parking spots east of the complex and varied cars (sedan, SUV, van).
    const stripes: THREE.Matrix4[] = [];
    const cars: THREE.Matrix4[] = [];
    const cabins: THREE.Matrix4[] = [];
    const wheels: THREE.Matrix4[] = [];
    const carColors: THREE.Color[] = [];
    const carPalette = ["#f4f4f2", "#1f2933", "#9aa5b1", "#2b5ed3", "#7a1f1f", "#c8ccd0", "#3f5946", "#d9c9a8", "#0f172a"];
    const car = (x: number, z: number, ry: number) => {
      const kind = random();
      const [len, h, w, cab, cabH] = kind < 0.55 ? [4.4, 0.9, 1.85, 2.3, 0.65] : kind < 0.85 ? [4.7, 1.2, 1.95, 2.8, 0.75] : [5.2, 1.5, 2.0, 3.6, 0.9];
      cars.push(m4(x, 0.35 + h / 2, z, len, h, w, ry));
      const off = new THREE.Vector3(kind < 0.55 ? -0.2 : -0.4, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
      cabins.push(m4(x + off.x, 0.35 + h + cabH / 2, z + off.z, cab, cabH, w - 0.15, ry));
      for (const [ax, az] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const p = new THREE.Vector3(ax * len * 0.32, 0, az * w * 0.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
        wheels.push(m4(x + p.x, 0.36, z + p.z, 0.72, 0.3, 0.72, ry).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)));
      }
      carColors.push(new THREE.Color(pick(carPalette)));
    };
    for (let row = 0; row < 2; row += 1) {
      for (let slot = 0; slot < 14; slot += 1) {
        const x = 94 + row * 22;
        const z = -40 + slot * 6;
        stripes.push(m4(x, 0.06, z - 3, 10, 0.02, 0.18));
        if (random() < 0.65) car(x, z, 0);
      }
    }
    for (let i = 0; i < 12; i += 1) car(-280 + i * 48 + random() * 10, i % 2 ? 64.5 : 71.5, 0);
    for (let i = 0; i < 6; i += 1) car(i % 2 ? -102.5 : -97.5, -60 + i * 55 + random() * 10, Math.PI / 2);
    // Vegetation: round deciduous and conical trees, bushes; colour varies per instance.
    const trunks: THREE.Matrix4[] = [];
    const crowns: THREE.Matrix4[] = [];
    const crownColors: THREE.Color[] = [];
    const cones: THREE.Matrix4[] = [];
    const coneColors: THREE.Color[] = [];
    const bushes: THREE.Matrix4[] = [];
    const bushColors: THREE.Color[] = [];
    const greens = ["#6f9a5b", "#5e8a4f", "#7fa865", "#6a9157", "#86a76a", "#9bab5f"];
    const darks = ["#3f6b4a", "#47734f", "#365f43"];
    const tree = (x: number, z: number, s: number, conifer = random() < 0.22) => {
      trunks.push(m4(x, 1.4 * s, z, 0.45 * s, 2.8 * s, 0.45 * s));
      if (conifer) {
        cones.push(m4(x, 5 * s, z, 2.2 * s, 6 * s, 2.2 * s, random() * 3));
        coneColors.push(new THREE.Color(pick(darks)).offsetHSL(0, 0, (random() - 0.5) * 0.05));
      } else {
        crowns.push(m4(x, 4.4 * s, z, (2.4 + random() * 0.6) * s, (2.6 + random() * 0.6) * s, (2.4 + random() * 0.6) * s, random() * 3));
        crownColors.push(new THREE.Color(pick(greens)).offsetHSL((random() - 0.5) * 0.02, 0, (random() - 0.5) * 0.06));
        if (random() < 0.5) {
          crowns.push(m4(x + (random() - 0.5) * 1.6 * s, 5.6 * s, z + (random() - 0.5) * 1.6 * s, 1.6 * s, 1.7 * s, 1.6 * s, random() * 3));
          crownColors.push(new THREE.Color(pick(greens)).offsetHSL(0, 0, 0.03));
        }
      }
    };
    const bush = (x: number, z: number, s = 1) => {
      bushes.push(m4(x, 0.5 * s, z, 1.4 * s, 1 * s, 1.4 * s, random() * 3));
      bushColors.push(new THREE.Color(pick(greens)).offsetHSL(0, 0, -0.06 + random() * 0.05));
    };
    const high = quality !== "low";
    const courtyardTrees = high ? 40 : 18;
    for (let i = 0; i < courtyardTrees; i += 1) {
      const x = -46 + random() * 92;
      const z = -21 + random() * 42;
      if (Math.abs(x + 25) < 11 && Math.abs(z - 6) < 9) continue;
      if (Math.abs(x - 25) < 11 && Math.abs(z + 6) < 9) continue;
      if (Math.abs(x) < 3 || Math.abs(z) < 3) continue;
      tree(x, z, 0.75 + random() * 0.55, random() < 0.15);
    }
    if (high) for (let i = 0; i < 70; i += 1) {
      const x = -48 + random() * 96;
      const z = random() < 0.5 ? -23 + random() * 3 : 20 + random() * 3;
      bush(x, z, 0.7 + random() * 0.5);
    }
    for (let x = -290; x < 290; x += high ? 14 : 24) {
      tree(x, 57, 0.85 + random() * 0.2, false);
      tree(x + 7, 79, 0.85 + random() * 0.2, false);
    }
    for (let z = -95; z < 290; z += high ? 14 : 24) tree(-110, z, 0.9, false);
    for (let x = -280; x < 280; x += high ? 9 : 18) tree(x + random() * 4, -112 + random() * 2, 0.8 + random() * 0.3);
    // Street lights (main, side street, embankment).
    const poles: THREE.Matrix4[] = [];
    const heads: THREE.Matrix4[] = [];
    for (let x = -290; x < 290; x += 26) {
      poles.push(m4(x, 3.5, 61, 0.22, 7, 0.22));
      poles.push(m4(x, 7, 61.6, 0.15, 0.15, 1.4));
      heads.push(m4(x, 6.9, 62.2, 0.7, 0.25, 1.2));
    }
    for (let z = -90; z < 290; z += 26) {
      poles.push(m4(-92, 3.5, z, 0.22, 7, 0.22));
      heads.push(m4(-92.8, 6.9, z, 1.2, 0.25, 0.7));
    }
    for (let x = -280; x < 280; x += 22) {
      poles.push(m4(x, 2, -113.5, 0.15, 4, 0.15));
      heads.push(m4(x, 4.15, -113.5, 0.5, 0.35, 0.5));
    }
    const trunkGeometry = new THREE.CylinderGeometry(0.4, 0.55, 1, 6);
    const crownGeometry = new THREE.IcosahedronGeometry(1, 1);
    const coneGeometry = new THREE.ConeGeometry(1, 1, 7);
    const bushGeometry = new THREE.IcosahedronGeometry(1, 0);
    const wheelGeometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 10);
    return { unit, neighbours, neighbourColors, caps, dashes, kerbs, stripes, cars, cabins, wheels, carColors, trunks, crowns, crownColors, cones, coneColors, bushes, bushColors, poles, heads, trunkGeometry, crownGeometry, coneGeometry, bushGeometry, wheelGeometry };
  }, [quality]);

  const materials = useMemo(
    () => ({
      neighbour: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.92, map: noiseTexture("#f2f2f2", 14, 7, 1) }),
      cap: new THREE.MeshStandardMaterial({ color: "#bdb6aa", roughness: 1 }),
      paint: new THREE.MeshStandardMaterial({ color: "#f2f0ea", roughness: 0.8 }),
      kerb: new THREE.MeshStandardMaterial({ color: "#c9c4ba", roughness: 0.95 }),
      car: new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: 0.35, metalness: 0.5, clearcoat: 0.8, clearcoatRoughness: 0.2 }),
      cabin: new THREE.MeshStandardMaterial({ color: "#1d2733", roughness: 0.08, metalness: 0.6 }),
      wheel: new THREE.MeshStandardMaterial({ color: "#1b1d20", roughness: 0.8 }),
      trunk: new THREE.MeshStandardMaterial({ color: "#6e533e", roughness: 1 }),
      crown: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.9, flatShading: true }),
      pole: new THREE.MeshStandardMaterial({ color: "#4d5560", roughness: 0.5, metalness: 0.6 }),
      head: new THREE.MeshStandardMaterial({ color: "#dfe2e6", emissive: "#ffd39a", emissiveIntensity: 0, toneMapped: true }),
    }),
    [],
  );
  const ground = useMemo(
    () => ({
      grass: noiseTexture("#c8c8c0", 18, 1, 60, 3000),
      asphalt: noiseTexture("#55595f", 26, 2, 40, 4000),
      paving: noiseTexture("#e9e5dc", 16, 3, 30, 2000),
      lot: noiseTexture("#5d6168", 24, 4, 8, 2000),
    }),
    [],
  );
  const water = useMemo(() => {
    const normalMap = waterNormalTexture();
    return new THREE.MeshPhysicalMaterial({ color: "#4f7f9c", roughness: 0.06, metalness: 0, transmission: 0, reflectivity: 0.6, normalMap, normalScale: new THREE.Vector2(0.35, 0.35), envMapIntensity: 1.4 });
  }, []);

  useFrame((_, delta) => {
    materials.head.emissiveIntensity = LIGHT.lamps * 2.2;
    const map = water.normalMap!;
    map.offset.x += delta * 0.006;
    map.offset.y += delta * 0.02;
  });

  return (
    <group>
      {/* ground, streets, sidewalks, canal */}
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[1400, 1400]} />
        <meshStandardMaterial map={ground.grass} roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, 68]} receiveShadow>
        <planeGeometry args={[620, 16]} />
        <meshStandardMaterial map={ground.asphalt} roughness={0.85} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[-100, 0.03, 100]} receiveShadow>
        <planeGeometry args={[14, 400]} />
        <meshStandardMaterial map={ground.asphalt} roughness={0.85} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 57]} receiveShadow>
        <planeGeometry args={[620, 6]} />
        <meshStandardMaterial map={ground.paving} roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 79]} receiveShadow>
        <planeGeometry args={[620, 6]} />
        <meshStandardMaterial map={ground.paving} roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]} receiveShadow>
        <planeGeometry args={[164, 114]} />
        <meshStandardMaterial map={ground.paving} roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[105, 0.025, 0]} receiveShadow>
        <planeGeometry args={[42, 92]} />
        <meshStandardMaterial map={ground.lot} roughness={0.9} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.04, -132]} material={water}>
        <planeGeometry args={[1400, 38]} />
      </mesh>
      {/* embankment walls and promenade */}
      <mesh position={[0, 0.3, -112.8]} receiveShadow>
        <boxGeometry args={[1400, 1, 0.8]} />
        <meshStandardMaterial color="#bfb6a6" roughness={1} />
      </mesh>
      <mesh position={[0, 0.3, -151.2]} receiveShadow>
        <boxGeometry args={[1400, 1, 0.8]} />
        <meshStandardMaterial color="#bfb6a6" roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, -108]} receiveShadow>
        <planeGeometry args={[1400, 8]} />
        <meshStandardMaterial map={ground.paving} color="#efe7da" roughness={1} />
      </mesh>
      <Instanced geometry={assets.unit} material={materials.neighbour} matrices={assets.neighbours} colors={assets.neighbourColors} receive />
      <Instanced geometry={assets.unit} material={materials.cap} matrices={assets.caps} receive />
      <Instanced geometry={assets.unit} material={materials.paint} matrices={assets.dashes} cast={false} receive />
      <Instanced geometry={assets.unit} material={materials.kerb} matrices={assets.kerbs} cast={false} receive />
      <Instanced geometry={assets.unit} material={materials.paint} matrices={assets.stripes} cast={false} receive />
      <Instanced geometry={assets.unit} material={materials.car} matrices={assets.cars} colors={assets.carColors} />
      <Instanced geometry={assets.unit} material={materials.cabin} matrices={assets.cabins} />
      {quality !== "low" ? <Instanced geometry={assets.wheelGeometry} material={materials.wheel} matrices={assets.wheels} cast={false} /> : null}
      <Instanced geometry={assets.trunkGeometry} material={materials.trunk} matrices={assets.trunks} />
      <Instanced geometry={assets.crownGeometry} material={materials.crown} matrices={assets.crowns} colors={assets.crownColors} />
      <Instanced geometry={assets.coneGeometry} material={materials.crown} matrices={assets.cones} colors={assets.coneColors} />
      <Instanced geometry={assets.bushGeometry} material={materials.crown} matrices={assets.bushes} colors={assets.bushColors} cast={false} receive />
      <Instanced geometry={assets.unit} material={materials.pole} matrices={assets.poles} />
      <Instanced geometry={assets.unit} material={materials.head} matrices={assets.heads} cast={false} />
    </group>
  );
}

/* ---------- courtyard: paths, playground, rest zone ---------- */

function Courtyard({ quality }: { quality: Quality }) {
  const lamp = useRef<THREE.MeshStandardMaterial>(null);
  const items = useMemo(() => {
    const random = rng(77);
    const flowers: THREE.Matrix4[] = [];
    const flowerColors: THREE.Color[] = [];
    const petals = ["#d9677a", "#e8b04a", "#f2e4d4", "#a77dc2", "#e58a5c"];
    for (const [cx, cz] of [[-12, 12], [12, -12], [-40, -14], [40, 14], [-12, -14], [12, 14]]) {
      for (let i = 0; i < 26; i += 1) {
        flowers.push(m4(cx + (random() - 0.5) * 7, 0.35, cz + (random() - 0.5) * 3.2, 0.5, 0.5, 0.5, random() * 3));
        flowerColors.push(new THREE.Color(petals[Math.floor(random() * petals.length)]));
      }
    }
    const beds: THREE.Matrix4[] = [[-12, 12], [12, -12], [-40, -14], [40, 14], [-12, -14], [12, 14]].map(([x, z]) => m4(x, 0.2, z, 8, 0.4, 4));
    const benches: THREE.Matrix4[] = [];
    for (const [x, z, ry] of [[-6, 4, 0], [6, -4, 0], [-30, -3.5, 0], [30, 3.5, 0], [-45, 4, Math.PI / 2], [45, -4, Math.PI / 2], [-3.5, 16, Math.PI / 2], [3.5, -16, Math.PI / 2]]) {
      benches.push(m4(x, 0.45, z, 2.4, 0.12, 0.7, ry));
      benches.push(m4(x, 0.22, z, 2.2, 0.44, 0.1, ry));
    }
    const lamps: THREE.Matrix4[] = [];
    const lampHeads: THREE.Matrix4[] = [];
    for (const [x, z] of [[-30, -15], [30, 15], [-30, 15], [30, -15], [0, 20], [0, -20], [-14, 3], [14, -3], [-46, 0], [46, 0]]) {
      lamps.push(m4(x, 1.8, z, 0.12, 3.6, 0.12));
      lampHeads.push(m4(x, 3.75, z, 0.45, 0.45, 0.45));
    }
    const people: THREE.Matrix4[] = [];
    const peopleColors: THREE.Color[] = [];
    if (quality === "high") {
      const clothes = ["#2b3a55", "#8a3b3b", "#e2d6c3", "#3f5946", "#5b6470", "#c48a3a"];
      for (let i = 0; i < 26; i += 1) {
        const onX = random() < 0.5;
        const x = onX ? -48 + random() * 96 : (random() - 0.5) * 3;
        const z = onX ? (random() - 0.5) * 3 : -24 + random() * 48;
        const s = 0.85 + random() * 0.25;
        people.push(m4(x, 0.85 * s, z, 0.45 * s, 1.7 * s, 0.45 * s));
        peopleColors.push(new THREE.Color(clothes[Math.floor(random() * clothes.length)]));
      }
      for (let i = 0; i < 18; i += 1) {
        const s = 0.85 + random() * 0.25;
        people.push(m4(-250 + random() * 500, 0.85 * s, 56 + random() * 2, 0.45 * s, 1.7 * s, 0.45 * s));
        peopleColors.push(new THREE.Color(clothes[Math.floor(random() * clothes.length)]));
      }
    }
    return { flowers, flowerColors, beds, benches, lamps, lampHeads, people, peopleColors, unit: new THREE.BoxGeometry(1, 1, 1), sphere: new THREE.IcosahedronGeometry(1, 1), capsule: new THREE.CapsuleGeometry(0.5, 0.6, 2, 6) };
  }, [quality]);
  const mats = useMemo(
    () => ({
      flower: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.8, flatShading: true }),
      bed: new THREE.MeshStandardMaterial({ color: "#6b5444", roughness: 1 }),
      wood: new THREE.MeshStandardMaterial({ color: "#9a7556", roughness: 0.8 }),
      metal: new THREE.MeshStandardMaterial({ color: "#4d5560", roughness: 0.5, metalness: 0.6 }),
      lamp: new THREE.MeshStandardMaterial({ color: "#f1efe9", emissive: "#ffd7a1", emissiveIntensity: 0 }),
      person: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.9 }),
      lawn: noiseTexture("#a3bc86", 26, 21, 14, 2500),
      path: noiseTexture("#ebe5d9", 14, 22, 10, 1200),
    }),
    [],
  );
  useFrame(() => {
    mats.lamp.emissiveIntensity = LIGHT.lamps * 2;
    if (lamp.current) lamp.current.emissiveIntensity = LIGHT.windows * 0.4;
  });
  return (
    <group position={[0, 0, 0]}>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.05, 0]} receiveShadow>
        <planeGeometry args={[102, 52]} />
        <meshStandardMaterial map={mats.lawn} roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.07, 0]} receiveShadow>
        <planeGeometry args={[102, 4]} />
        <meshStandardMaterial map={mats.path} roughness={0.95} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.07, 0]} receiveShadow>
        <planeGeometry args={[4, 52]} />
        <meshStandardMaterial map={mats.path} roughness={0.95} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.075, 0]} receiveShadow>
        <ringGeometry args={[5, 8, 40]} />
        <meshStandardMaterial map={mats.path} roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.3, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[2.2, 2.4, 0.6, 24]} />
        <meshStandardMaterial color="#d8d0c2" roughness={0.9} />
      </mesh>
      <Instanced geometry={items.unit} material={mats.bed} matrices={items.beds} cast={false} receive />
      <Instanced geometry={items.sphere} material={mats.flower} matrices={items.flowers} colors={items.flowerColors} cast={false} />
      <Instanced geometry={items.unit} material={mats.wood} matrices={items.benches} />
      <Instanced geometry={items.unit} material={mats.metal} matrices={items.lamps} />
      <Instanced geometry={items.sphere} material={mats.lamp} matrices={items.lampHeads} cast={false} />
      <Instanced geometry={items.capsule} material={mats.person} matrices={items.people} colors={items.peopleColors} />
      {/* playground */}
      <group position={[-25, 0, 6]}>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.08, 0]} receiveShadow>
          <planeGeometry args={[18, 14]} />
          <meshStandardMaterial color="#c98f6a" roughness={1} />
        </mesh>
        <mesh position={[-4, 1.5, -2]} castShadow>
          <boxGeometry args={[3, 3, 3]} />
          <meshStandardMaterial color="#2b5ed3" roughness={0.6} />
        </mesh>
        <mesh position={[-4, 3.4, -2]} castShadow>
          <coneGeometry args={[2.3, 1.6, 4]} />
          <meshStandardMaterial color="#e3b341" roughness={0.6} />
        </mesh>
        <mesh position={[-1.2, 1.2, -2]} rotation-z={-0.6} castShadow>
          <boxGeometry args={[4.5, 0.25, 1.2]} />
          <meshStandardMaterial color="#e3b341" roughness={0.5} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[4 + side * 2.2, 1.4, 3]} castShadow>
            <cylinderGeometry args={[0.12, 0.12, 2.8, 6]} />
            <meshStandardMaterial color="#5b6470" metalness={0.5} roughness={0.5} />
          </mesh>
        ))}
        <mesh position={[4, 2.8, 3]} rotation-z={Math.PI / 2} castShadow>
          <cylinderGeometry args={[0.12, 0.12, 4.6, 6]} />
          <meshStandardMaterial color="#5b6470" metalness={0.5} roughness={0.5} />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={`s${side}`} position={[4 + side * 0.9, 1, 3]} castShadow>
            <boxGeometry args={[0.6, 0.08, 0.3]} />
            <meshStandardMaterial color="#c0392b" />
          </mesh>
        ))}
        <mesh position={[4, 0.15, -3]} receiveShadow>
          <boxGeometry args={[4, 0.3, 4]} />
          <meshStandardMaterial color="#e8d5a8" roughness={1} />
        </mesh>
      </group>
      {/* rest zone: pergola, benches, pond */}
      <group position={[25, 0, -6]}>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.08, 0]} receiveShadow>
          <planeGeometry args={[18, 14]} />
          <meshStandardMaterial map={mats.path} roughness={0.95} />
        </mesh>
        {[-3, 3].flatMap((x) => [-2.5, 2.5].map((z) => [x, z] as const)).map(([x, z]) => (
          <mesh key={`${x}${z}`} position={[x, 1.4, z]} castShadow>
            <boxGeometry args={[0.3, 2.8, 0.3]} />
            <meshStandardMaterial color="#8a6a4f" roughness={0.8} />
          </mesh>
        ))}
        {Array.from({ length: 9 }, (_, i) => (
          <mesh key={`r${i}`} position={[-3.6 + i * 0.9, 2.9, 0]} castShadow>
            <boxGeometry args={[0.18, 0.2, 6.4]} />
            <meshStandardMaterial color="#8a6a4f" roughness={0.8} />
          </mesh>
        ))}
        {[-5, 5].map((z) => (
          <mesh key={z} position={[0, 0.45, z]} castShadow>
            <boxGeometry args={[4, 0.3, 0.8]} />
            <meshStandardMaterial color="#b08a66" roughness={0.8} />
          </mesh>
        ))}
        <mesh rotation-x={-Math.PI / 2} position={[6, 0.1, 0]}>
          <circleGeometry args={[2.6, 32]} />
          <meshPhysicalMaterial ref={lamp} color="#5f8eab" roughness={0.05} emissive="#ffd7a1" emissiveIntensity={0} />
        </mesh>
      </group>
    </group>
  );
}

/* ---------- complex: podium + towers + floors ---------- */

type BlockInfo = { id: string; name: string; floors: number; x: number; z: number; letter: string };

/** Facade relief shared by all towers: balcony slabs with glass rails, bronze fins, parapets, rooftop plant, canopies. */
function Details({ blocks, quality }: { blocks: BlockInfo[]; quality: Quality }) {
  const data = useMemo(() => {
    const slabs: THREE.Matrix4[] = [];
    const rails: THREE.Matrix4[] = [];
    const fins: THREE.Matrix4[] = [];
    const parapets: THREE.Matrix4[] = [];
    const plant: THREE.Matrix4[] = [];
    const random = rng(5);
    for (const block of blocks) {
      const floors = block.floors - 2;
      const height = floors * FLOOR_H;
      const base = PODIUM_H;
      for (let f = 1; f < floors; f += 1) {
        const y = base + f * FLOOR_H - 0.12;
        for (const side of [1, -1]) {
          const z = block.z + side * (TOWER_D / 2 + 0.7);
          for (const bx of [-7.5, 7.5]) {
            slabs.push(m4(block.x + bx, y, z, 7, 0.22, 1.4));
            if (quality !== "low") rails.push(m4(block.x + bx, y + 0.55, block.z + side * (TOWER_D / 2 + 1.38), 7, 1, 0.05));
          }
        }
      }
      for (const side of [1, -1]) {
        for (const fx of [-11.6, -0.2, 11.6]) fins.push(m4(block.x + fx, base + height / 2 + 1, block.z + side * (TOWER_D / 2 + 0.35), 0.5, height + 2, 0.7));
        for (const fz of [-8.6, 0, 8.6]) fins.push(m4(block.x + side * (TOWER_W / 2 + 0.3), base + height / 2 + 1, block.z + fz, 0.6, height + 2, 0.45));
      }
      const top = base + height;
      parapets.push(m4(block.x, top + 0.55, block.z + TOWER_D / 2 - 0.15, TOWER_W, 1.1, 0.3));
      parapets.push(m4(block.x, top + 0.55, block.z - TOWER_D / 2 + 0.15, TOWER_W, 1.1, 0.3));
      parapets.push(m4(block.x + TOWER_W / 2 - 0.15, top + 0.55, block.z, 0.3, 1.1, TOWER_D));
      parapets.push(m4(block.x - TOWER_W / 2 + 0.15, top + 0.55, block.z, 0.3, 1.1, TOWER_D));
      for (let i = 0; i < 4; i += 1) plant.push(m4(block.x - 8 + random() * 16, top + 3.6, block.z - 5 + random() * 10, 1.6 + random(), 1.2, 1.6 + random()));
    }
    // Podium: roof parapet line and entrance canopies on the street and courtyard sides.
    const canopies: THREE.Matrix4[] = [];
    for (const x of [-60, -30, 0, 30, 60]) canopies.push(m4(x, 4.7, 50.8, x === 0 ? 14 : 6, 0.3, 2.6));
    for (const x of [-30, 30]) canopies.push(m4(x, 4.7, -50.8, 6, 0.3, 2.6));
    canopies.push(m4(0, 7.2, 50.6, 16, 0.4, 3));
    const posts: THREE.Matrix4[] = [m4(-7.5, 3.6, 51.9, 0.3, 7.2, 0.3), m4(7.5, 3.6, 51.9, 0.3, 7.2, 0.3)];
    return { slabs, rails, fins, parapets, plant, canopies, posts, unit: new THREE.BoxGeometry(1, 1, 1) };
  }, [blocks, quality]);
  const mats = useMemo(
    () => ({
      slab: new THREE.MeshStandardMaterial({ color: "#e7e1d6", roughness: 0.85 }),
      rail: new THREE.MeshPhysicalMaterial({ color: "#9fb6c6", roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.45, depthWrite: false }),
      fin: new THREE.MeshStandardMaterial({ color: "#8b6a4c", roughness: 0.45, metalness: 0.55 }),
      parapet: new THREE.MeshStandardMaterial({ color: "#d9d3c8", roughness: 0.9 }),
      plant: new THREE.MeshStandardMaterial({ color: "#9aa2aa", roughness: 0.6, metalness: 0.4 }),
      canopy: new THREE.MeshStandardMaterial({ color: "#3b4148", roughness: 0.4, metalness: 0.6 }),
    }),
    [],
  );
  return (
    <group>
      <Instanced geometry={data.unit} material={mats.slab} matrices={data.slabs} receive />
      <Instanced geometry={data.unit} material={mats.rail} matrices={data.rails} cast={false} />
      <Instanced geometry={data.unit} material={mats.fin} matrices={data.fins} receive />
      <Instanced geometry={data.unit} material={mats.parapet} matrices={data.parapets} receive />
      <Instanced geometry={data.unit} material={mats.plant} matrices={data.plant} receive />
      <Instanced geometry={data.unit} material={mats.canopy} matrices={data.canopies} receive />
      <Instanced geometry={data.unit} material={mats.canopy} matrices={data.posts} />
    </group>
  );
}


function Complex({
  blocks,
  hovered,
  selected,
  availability,
  floorStatus,
  onHover,
  onSelect,
  onFloor,
  labels,
}: {
  blocks: BlockInfo[];
  hovered: string | null;
  selected: string | null;
  availability: boolean;
  floorStatus: (blockId: string, floor: number) => UnitStatus | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
  onFloor: (blockId: string, floor: number) => void;
  labels: boolean;
}) {
  const [hoverFloor, setHoverFloor] = useState<string | null>(null);
  const shared = useMemo(() => {
    const { map, pbr } = facadeTextures();
    const wall = new THREE.MeshStandardMaterial({ map, roughnessMap: pbr, metalnessMap: pbr, roughness: 1, metalness: 1, envMapIntensity: 1.2, emissive: new THREE.Color("#ffffff"), emissiveMap: windowGlowTexture(), emissiveIntensity: 0 });
    const roof = new THREE.MeshStandardMaterial({ map: noiseTexture("#c9c3b8", 18, 31, 4, 600), roughness: 1 });
    return { wall, roof, materials: [wall, wall, roof, roof, wall, wall] };
  }, []);
  const glass = useMemo(() => new THREE.MeshPhysicalMaterial({ color: "#3d5568", roughness: 0.06, metalness: 0.35, envMapIntensity: 1.5, clearcoat: 0.6, emissive: new THREE.Color("#ffcf8f"), emissiveIntensity: 0 }), []);
  const stone = useMemo(() => new THREE.MeshStandardMaterial({ map: noiseTexture("#ece6dc", 12, 33, 6, 800), roughness: 0.9 }), []);

  useFrame(() => {
    shared.wall.emissiveIntensity = LIGHT.windows;
    glass.emissiveIntensity = LIGHT.windows * 0.55;
  });

  const geometries = useMemo(() => {
    const map = new Map<number, THREE.BoxGeometry>();
    for (const block of blocks) {
      const floors = block.floors - 2;
      if (!map.has(floors)) map.set(floors, towerGeometry(TOWER_W, floors * FLOOR_H, TOWER_D));
    }
    return map;
  }, [blocks]);

  // Podium ring: four strips, glass shop fronts below, light stone above.
  const strips: [number, number, number, number][] = [
    [0, 38, 150, 24],
    [0, -38, 150, 24],
    [-63, 0, 24, 52],
    [63, 0, 24, 52],
  ];

  return (
    <group>
      {strips.map(([x, z, w, d], index) => (
        <group key={index} position={[x, 0, z]}>
          <mesh position={[0, 2.2, 0]} castShadow receiveShadow material={glass}>
            <boxGeometry args={[w - 0.6, 4.4, d - 0.6]} />
          </mesh>
          <mesh position={[0, 5.7, 0]} castShadow receiveShadow material={stone}>
            <boxGeometry args={[w, 2.6, d]} />
          </mesh>
          <mesh position={[0, 7.25, 0]} castShadow receiveShadow material={stone}>
            <boxGeometry args={[w + 0.3, 0.5, d + 0.3]} />
          </mesh>
          {Array.from({ length: Math.floor(Math.max(w, d) / 4) }, (_, i) => {
            const along = w > d;
            const t = -Math.max(w, d) / 2 + 2 + i * 4;
            return (
              <mesh key={i} position={along ? [t, 2.2, 0] : [0, 2.2, t]}>
                <boxGeometry args={along ? [0.18, 4.4, d - 0.2] : [w - 0.2, 4.4, 0.18]} />
                <meshStandardMaterial color="#2f343a" roughness={0.4} metalness={0.6} />
              </mesh>
            );
          })}
          <mesh position={[0, 4.5, 0]}>
            <boxGeometry args={[w + 0.4, 0.25, d + 0.4]} />
            <meshStandardMaterial color="#8a6a4f" />
          </mesh>
        </group>
      ))}
      {blocks.map((block) => {
        const floors = block.floors - 2;
        const height = floors * FLOOR_H;
        const geometry = geometries.get(floors)!;
        const isHover = hovered === block.id;
        const isSelected = selected === block.id;
        const showFloors = isSelected || availability;
        return (
          <group key={block.id} position={[block.x, PODIUM_H, block.z]}>
            <mesh
              geometry={geometry}
              material={shared.materials}
              position={[0, height / 2, 0]}
              castShadow
              receiveShadow
              onPointerOver={(event: ThreeEvent<PointerEvent>) => {
                event.stopPropagation();
                onHover(block.id);
              }}
              onPointerOut={() => onHover(null)}
              onClick={(event: ThreeEvent<MouseEvent>) => {
                event.stopPropagation();
                if (event.delta > 6) return;
                onSelect(block.id);
              }}
            />
            <mesh position={[0, height + 1.5, 0]} castShadow receiveShadow material={stone}>
              <boxGeometry args={[TOWER_W - 8, 3, TOWER_D - 6]} />
            </mesh>
            {isHover && !isSelected ? (
              <mesh position={[0, height / 2, 0]}>
                <boxGeometry args={[TOWER_W + 0.8, height + 0.8, TOWER_D + 0.8]} />
                <meshBasicMaterial color="#2b5ed3" transparent opacity={0.16} depthWrite={false} />
              </mesh>
            ) : null}
            {showFloors
              ? Array.from({ length: floors }, (_, index) => {
                  const floor = index + 3;
                  const status = floorStatus(block.id, floor);
                  const key = `${block.id}:${floor}`;
                  const hot = hoverFloor === key && isSelected;
                  return (
                    <mesh
                      key={floor}
                      position={[0, index * FLOOR_H + FLOOR_H / 2, 0]}
                      onPointerOver={(event: ThreeEvent<PointerEvent>) => {
                        if (!isSelected) return;
                        event.stopPropagation();
                        setHoverFloor(key);
                      }}
                      onPointerOut={() => setHoverFloor((value) => (value === key ? null : value))}
                      onClick={(event: ThreeEvent<MouseEvent>) => {
                        event.stopPropagation();
                        if (event.delta > 6) return;
                        if (isSelected) onFloor(block.id, floor);
                        else onSelect(block.id);
                      }}
                    >
                      <boxGeometry args={[TOWER_W + 0.6, FLOOR_H * 0.86, TOWER_D + 0.6]} />
                      <meshBasicMaterial color={hot ? "#2b5ed3" : status ? TINT[status] : "#94a3b8"} transparent opacity={hot ? 0.85 : isSelected ? 0.55 : 0.38} depthWrite={false} />
                    </mesh>
                  );
                })
              : null}
            {labels ? (
              <Html position={[0, height + 6, 0]} center zIndexRange={[20, 0]}>
                <button
                  type="button"
                  onClick={() => onSelect(block.id)}
                  className={`whitespace-nowrap border px-2 py-1 text-[12px] font-medium shadow-sm ${isSelected ? "border-navy bg-navy text-white" : "border-line bg-surface text-ink"}`}
                  style={{ borderRadius: 6 }}
                >
                  Блок {block.letter}
                </button>
              </Html>
            ) : null}
          </group>
        );
      })}
    </group>
  );
}

/* ---------- weather, lights, sky ---------- */

function Particles({ kind, count, reduced }: { kind: "rain" | "snow"; count: number; reduced: boolean }) {
  const ref = useRef<THREE.Points>(null);
  const geometry = useMemo(() => {
    const random = rng(kind === "rain" ? 5 : 9);
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (random() - 0.5) * 360;
      positions[i * 3 + 1] = random() * 140;
      positions[i * 3 + 2] = (random() - 0.5) * 300;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    return geo;
  }, [kind, count]);
  useFrame((stateFrame, delta) => {
    const points = ref.current;
    if (!points) return;
    const array = (points.geometry.getAttribute("position") as THREE.BufferAttribute).array as Float32Array;
    const speed = (kind === "rain" ? 70 : 6) * (reduced ? 0.5 : 1) * Math.min(delta, 0.05);
    const time = stateFrame.clock.elapsedTime;
    for (let i = 0; i < count; i += 1) {
      array[i * 3 + 1] -= speed;
      if (kind === "snow") array[i * 3] += Math.sin(time + i) * 0.02;
      if (array[i * 3 + 1] < 0) array[i * 3 + 1] = 140;
    }
    points.geometry.getAttribute("position").needsUpdate = true;
  });
  return (
    <points ref={ref} geometry={geometry} frustumCulled={false}>
      <pointsMaterial color={kind === "rain" ? "#b8c9db" : "#ffffff"} size={kind === "rain" ? 0.35 : 0.9} transparent opacity={kind === "rain" ? 0.55 : 0.9} depthWrite={false} />
    </points>
  );
}

const SKY_VERTEX = `varying vec3 vDir; void main() { vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; }`;
const SKY_FRAGMENT = `uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunColor; uniform float sunAmt;
varying vec3 vDir;
void main() {
  float h = vDir.y;
  vec3 col = h > 0.0 ? mix(horizon, top, pow(clamp(h, 0.0, 1.0), 0.55)) : mix(horizon, bottom, clamp(-h * 4.0, 0.0, 1.0));
  float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
  col += sunColor * (pow(s, 900.0) * 1.4 + pow(s, 12.0) * 0.22) * sunAmt;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

type Live = { top: THREE.Color; horizon: THREE.Color; bottom: THREE.Color; fog: THREE.Color; sun: THREE.Color; hemiSky: THREE.Color; hemiGround: THREE.Color; sunPos: THREE.Vector3; sunI: number; hemiI: number; env: number; windows: number; lamps: number; stars: number; near: number; far: number };

function presetTarget(time: TimeOfDay, weather: Weather): Live {
  const p = SKY[time];
  const wet = weather !== "clear";
  const grey = new THREE.Color(time === "night" ? "#1b2230" : time === "evening" ? "#9c8f88" : "#bcc3ca");
  const mix = (hex: string, amount: number) => new THREE.Color(hex).lerp(grey, wet ? amount : 0);
  const dim = wet ? 0.5 : 1;
  return {
    top: mix(p.top, 0.6),
    horizon: mix(p.horizon, 0.55),
    bottom: mix(p.bottom, 0.5),
    fog: mix(p.fog, 0.6),
    sun: new THREE.Color(p.sun),
    hemiSky: new THREE.Color(p.hemiSky),
    hemiGround: new THREE.Color(p.hemiGround),
    sunPos: new THREE.Vector3(...p.sunPos),
    sunI: p.sunI * dim,
    hemiI: p.hemiI * (wet ? 1.15 : 1),
    env: p.env * (wet ? 0.8 : 1),
    windows: p.windows,
    lamps: p.lamps,
    stars: wet ? 0 : p.stars,
    near: wet ? 120 : 360,
    far: wet ? 620 : 1350,
  };
}

function Atmosphere({ time, weather, quality, reduced }: { time: TimeOfDay; weather: Weather; quality: Quality; reduced: boolean }) {
  const { scene } = useThree();
  const hemi = useRef<THREE.HemisphereLight>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  const live = useRef<Live>(presetTarget(time, weather));
  const skyMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3() }, sunColor: { value: new THREE.Color() }, sunAmt: { value: 1 } },
        vertexShader: SKY_VERTEX,
        fragmentShader: SKY_FRAGMENT,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    [],
  );
  const stars = useMemo(() => {
    const random = rng(99);
    const count = 1400;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const theta = random() * Math.PI * 2;
      const y = 0.08 + random() * 0.92;
      const r = Math.sqrt(1 - y * y);
      positions.set([Math.cos(theta) * r * 1400, y * 1400, Math.sin(theta) * r * 1400], i * 3);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({ color: "#e8eeff", size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false });
    return { geometry, material };
  }, []);
  const moon = useMemo(() => new THREE.MeshBasicMaterial({ color: "#f3efe2", transparent: true, opacity: 0, fog: false }), []);
  const fog = useMemo(() => new THREE.Fog("#dde6ee", 360, 1350), []);

  useEffect(() => {
    scene.fog = fog;
    scene.background = null;
    return () => {
      scene.fog = null;
    };
  }, [scene, fog]);

  useFrame((_, delta) => {
    const target = presetTarget(time, weather);
    const cur = live.current;
    // ~600 ms ease between presets; instant with reduced motion.
    const k = reduced ? 1 : 1 - Math.exp(-Math.min(delta, 0.1) * 7);
    for (const key of ["top", "horizon", "bottom", "fog", "sun", "hemiSky", "hemiGround"] as const) cur[key].lerp(target[key], k);
    cur.sunPos.lerp(target.sunPos, k);
    for (const key of ["sunI", "hemiI", "env", "windows", "lamps", "stars", "near", "far"] as const) cur[key] += (target[key] - cur[key]) * k;
    LIGHT.windows = cur.windows;
    LIGHT.lamps = cur.lamps;
    const u = skyMaterial.uniforms;
    (u.top.value as THREE.Color).copy(cur.top);
    (u.horizon.value as THREE.Color).copy(cur.horizon);
    (u.bottom.value as THREE.Color).copy(cur.bottom);
    (u.sunDir.value as THREE.Vector3).copy(cur.sunPos).normalize();
    (u.sunColor.value as THREE.Color).copy(cur.sun);
    u.sunAmt.value = Math.max(0, 1 - cur.stars) * (weather === "clear" ? 1 : 0.15);
    fog.color.copy(cur.fog);
    fog.near = cur.near;
    fog.far = cur.far;
    stars.material.opacity = cur.stars * 0.9;
    moon.opacity = cur.stars;
    scene.environmentIntensity = cur.env;
    if (hemi.current) {
      hemi.current.color.copy(cur.hemiSky);
      hemi.current.groundColor.copy(cur.hemiGround);
      hemi.current.intensity = cur.hemiI;
    }
    if (sun.current) {
      sun.current.color.copy(cur.sun);
      sun.current.intensity = cur.sunI;
      sun.current.position.copy(cur.sunPos);
    }
  });

  const size = quality === "high" ? 2048 : 1024;
  return (
    <>
      <mesh material={skyMaterial} scale={1500} raycast={() => null} frustumCulled={false}>
        <sphereGeometry args={[1, 32, 16]} />
      </mesh>
      <points geometry={stars.geometry} material={stars.material} raycast={() => null} frustumCulled={false} />
      <mesh position={[-620, 700, -900]} material={moon} raycast={() => null}>
        <sphereGeometry args={[22, 24, 12]} />
      </mesh>
      {/* Procedural studio-like environment for reflections in glass, cars and water; no downloads. Off on low quality. */}
      {quality === "low" ? null : (
      <Environment resolution={64} frames={1}>
        <Lightformer form="rect" intensity={2.2} color="#ffffff" position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[14, 14, 1]} />
        <Lightformer form="rect" intensity={0.9} color="#cfe0f5" position={[0, 1.5, -9]} scale={[22, 3, 1]} />
        <Lightformer form="rect" intensity={0.7} color="#f3dcc4" position={[0, 1.5, 9]} rotation-y={Math.PI} scale={[22, 3, 1]} />
        <Lightformer form="rect" intensity={0.5} color="#dfe7ef" position={[9, 1.5, 0]} rotation-y={-Math.PI / 2} scale={[22, 3, 1]} />
        <Lightformer form="rect" intensity={0.5} color="#dfe7ef" position={[-9, 1.5, 0]} rotation-y={Math.PI / 2} scale={[22, 3, 1]} />
      </Environment>
      )}
      <hemisphereLight ref={hemi} />
      <directionalLight
        ref={sun}
        castShadow
        shadow-mapSize-width={size}
        shadow-mapSize-height={size}
        shadow-camera-left={-150}
        shadow-camera-right={150}
        shadow-camera-top={150}
        shadow-camera-bottom={-150}
        shadow-camera-near={20}
        shadow-camera-far={800}
        shadow-bias={-0.00025}
        shadow-normalBias={0.35}
        shadow-radius={quality === "high" ? 4 : 2}
      />
    </>
  );
}

/** Measures frame rate for the status line and for automated checks (window.__twinFps). */
function FpsMeter({ onFps }: { onFps: (fps: number) => void }) {
  const frames = useRef(0);
  const last = useRef(performance.now());
  useFrame(() => {
    frames.current += 1;
    const now = performance.now();
    if (now - last.current >= 1000) {
      const fps = Math.round((frames.current * 1000) / (now - last.current));
      (window as unknown as { __twinFps?: number }).__twinFps = fps;
      onFps(fps);
      frames.current = 0;
      last.current = now;
    }
  });
  return null;
}

/** Gentle post: ambient occlusion (high), bloom only for lit windows/lamps after dusk, vignette, SMAA. */
function Post({ ao, bloom }: { ao: boolean; bloom: number }) {
  const vignette = <Vignette offset={0.32} darkness={0.42} />;
  const glow = <Bloom mipmapBlur luminanceThreshold={0.95} luminanceSmoothing={0.2} intensity={bloom} radius={0.6} />;
  const occlusion = <N8AO aoRadius={5} distanceFalloff={1.2} intensity={1.6} halfRes quality="performance" />;
  if (ao && bloom > 0)
    return (
      <EffectComposer multisampling={0} frameBufferType={THREE.HalfFloatType}>
        {occlusion}
        {glow}
        {vignette}
        <SMAA />
      </EffectComposer>
    );
  if (ao)
    return (
      <EffectComposer multisampling={0} frameBufferType={THREE.HalfFloatType}>
        {occlusion}
        {vignette}
        <SMAA />
      </EffectComposer>
    );
  if (bloom > 0)
    return (
      <EffectComposer multisampling={0} frameBufferType={THREE.HalfFloatType}>
        {glow}
        {vignette}
        <SMAA />
      </EffectComposer>
    );
  return (
    <EffectComposer multisampling={0} frameBufferType={THREE.HalfFloatType}>
      {vignette}
      <SMAA />
    </EffectComposer>
  );
}

/* ---------- page ---------- */

const HOME = { position: [210, 150, 250] as const, target: [0, 22, 0] as const };

export default function Twin3D() {
  const state = useDemo();
  const [time, setTime] = useState<TimeOfDay>("day");
  const [weather, setWeather] = useState<Weather>("clear");
  const [availability, setAvailability] = useState(true);
  const [labels, setLabels] = useState(true);
  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [pick, setPick] = useState<{ blockId: string; floor: number } | null>(null);
  const [unitId, setUnitId] = useState<string | null>(null);
  const [visible, setVisible] = useState(true);
  const [fps, setFps] = useState(0);
  const [quality, setQualityState] = useState<Quality>("high");
  const manualQuality = useRef(false);
  const slowSeconds = useRef(0);
  const [reduced, setReduced] = useState(false);
  const controls = useRef<ComponentRef<typeof CameraControls>>(null);

  useEffect(() => {
    const small = window.matchMedia("(max-width: 768px), (pointer: coarse)");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    setQualityState(small.matches ? "low" : "high");
    setReduced(motion.matches);
    const onVisibility = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  function setQuality(value: Quality) {
    manualQuality.current = true;
    setQualityState(value);
  }

  // Auto-lower quality when the frame rate stays under 30 fps for 4 s (unless the user picked a level).
  function onFps(value: number) {
    setFps(value);
    if (manualQuality.current) return;
    slowSeconds.current = value < 30 ? slowSeconds.current + 1 : 0;
    if (slowSeconds.current >= 4) {
      slowSeconds.current = 0;
      setQualityState((current) => (current === "high" ? "medium" : "low"));
    }
  }

  useEffect(() => {
    document.body.style.cursor = hovered ? "pointer" : "";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hovered]);

  const scope = useSyncExternalStore(subscribeScope, getScope, () => "");
  // The scene never depends on data being present: without Paradise Hall rows it shows the standard massing
  // (А-В 17 floors, Г-Е 18) with no availability colours.
  const dataBlocks = useMemo<BlockInfo[]>(
    () =>
      state.blocks
        .filter((block) => block.projectId === PARADISE_PROJECT_ID && PLACES[block.id])
        .map((block) => ({ id: block.id, name: block.name, floors: block.floors, ...PLACES[block.id] })),
    [state.blocks],
  );
  const hasData = dataBlocks.length > 0;
  const blocks = useMemo<BlockInfo[]>(
    () => (hasData ? dataBlocks : Object.entries(PLACES).map(([id, place]) => ({ id, name: `Блок ${place.letter}`, floors: "АБВ".includes(place.letter) ? 17 : 18, ...place }))),
    [hasData, dataBlocks],
  );
  const otherScope = Boolean(scope) && scope !== PARADISE_PROJECT_ID;
  const units = useMemo(() => state.units.filter((unit) => unit.projectId === PARADISE_PROJECT_ID), [state.units]);
  const byFloor = useMemo(() => {
    const map = new Map<string, Unit[]>();
    for (const unit of units) {
      const key = `${unit.blockId}:${unit.floor}`;
      const list = map.get(key) ?? [];
      list.push(unit);
      map.set(key, list);
    }
    for (const list of map.values()) list.sort((a, b) => a.entrance - b.entrance || a.unitNumber.localeCompare(b.unitNumber, "ru", { numeric: true }));
    return map;
  }, [units]);
  const floorStatus = (blockId: string, floor: number) => topStatus(byFloor.get(`${blockId}:${floor}`) ?? []);
  const selectedBlock = blocks.find((block) => block.id === selected) ?? null;
  const freeIn = (blockId: string) => units.filter((unit) => unit.blockId === blockId && unit.status === "available").length;

  function fly(position: readonly [number, number, number], target: readonly [number, number, number]) {
    void controls.current?.setLookAt(position[0], position[1], position[2], target[0], target[1], target[2], !reduced);
  }

  function selectBlock(id: string) {
    const block = blocks.find((item) => item.id === id);
    if (!block) return;
    setSelected(id);
    const height = PODIUM_H + (block.floors - 2) * FLOOR_H;
    const side = block.z > 0 ? 1 : -1;
    fly([block.x + 55, height * 0.75, block.z + side * 95], [block.x, height * 0.55, block.z]);
  }

  function reset() {
    setSelected(null);
    fly(HOME.position, HOME.target);
  }

  const pickUnits = pick ? (byFloor.get(`${pick.blockId}:${pick.floor}`) ?? []) : [];
  const segment = (active: boolean) => `h-11 border px-3 text-[13px] md:h-8 ${active ? "border-navy bg-navy text-white" : "border-line bg-surface text-ink hover:bg-canvas"}`;
  const hoveredBlock = blocks.find((block) => block.id === hovered);

  return (
    <div>
      <div className="relative overflow-hidden border border-line bg-canvas" style={{ borderRadius: 6, height: "min(76vh, 760px)", minHeight: 420 }}>
        {!hasData ? (
          <div className="absolute bottom-12 right-2 z-30 max-w-[min(340px,calc(100%-16px))] border border-line bg-surface p-2 text-[12px] text-secondary shadow-sm" style={{ borderRadius: 6 }} role="status">
            {otherScope ? (
              <>
                <div className="text-ink">В меню выбран другой ЖК - показана модель без статусов квартир.</div>
                <button type="button" className={`${segment(false)} mt-1.5 w-full`} style={{ borderRadius: 4 }} onClick={() => setScope(PARADISE_PROJECT_ID)}>
                  Показать Paradise Hall
                </button>
              </>
            ) : (
              <div>Данных Paradise Hall нет в этой базе - модель показана без статусов квартир.</div>
            )}
          </div>
        ) : null}
        {(
          <Canvas
            shadows="soft"
            dpr={[1, quality === "high" ? 1.75 : quality === "medium" ? 1.5 : 1]}
            frameloop={visible && !pick && !unitId ? "always" : "never"}
            camera={{ position: [...HOME.position], fov: 40, near: 1, far: 4000 }}
            gl={{ antialias: quality === "low", powerPreference: "high-performance", toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.95, outputColorSpace: THREE.SRGBColorSpace }}
          >
            <Atmosphere time={time} weather={weather} quality={quality} reduced={reduced} />
            <District quality={quality} />
            <Courtyard quality={quality} />
            <Details blocks={blocks} quality={quality} />
            <Complex
              blocks={blocks}
              hovered={hovered}
              selected={selected}
              availability={availability}
              floorStatus={floorStatus}
              onHover={setHovered}
              onSelect={selectBlock}
              onFloor={(blockId, floor) => setPick({ blockId, floor })}
              labels={labels}
            />
            {weather !== "clear" ? <Particles kind={weather} count={quality === "high" ? (weather === "rain" ? 5000 : 3000) : quality === "medium" ? 2500 : 1200} reduced={reduced} /> : null}
            {labels ? (
              <>
                {[
                  { at: [-25, 6, 6] as const, text: "Детская площадка" },
                  { at: [25, 6, -6] as const, text: "Зона отдыха" },
                  { at: [105, 6, 0] as const, text: "Парковка" },
                  { at: [0, 9, 52] as const, text: "Главный вход" },
                  { at: [0, 4, -132] as const, text: "Канал" },
                ].map((poi) => (
                  <Html key={poi.text} position={[...poi.at]} center zIndexRange={[10, 0]}>
                    <span className="pointer-events-none whitespace-nowrap border border-line bg-surface/95 px-1.5 py-0.5 text-[11px] text-secondary" style={{ borderRadius: 4 }}>
                      {poi.text}
                    </span>
                  </Html>
                ))}
              </>
            ) : null}
            <CameraControls ref={controls} minDistance={30} maxDistance={560} maxPolarAngle={Math.PI * 0.47} dollyToCursor smoothTime={reduced ? 0 : 0.35} />
            <FpsMeter onFps={onFps} />
            {quality !== "low" ? <Post ao={quality === "high"} bloom={time === "day" ? 0 : time === "night" ? 0.55 : 0.3} /> : null}
          </Canvas>
        )}

        {/* controls panel */}
        <div className="absolute left-2 top-2 z-30 grid max-w-[calc(100%-16px)] gap-2 border border-line bg-surface p-2 text-[12px] shadow-sm" style={{ borderRadius: 6 }} aria-label="Управление сценой">
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Время суток">
            {(["day", "evening", "night"] as const).map((item) => (
              <button key={item} type="button" className={segment(time === item)} style={{ borderRadius: 4 }} aria-pressed={time === item} onClick={() => setTime(item)}>
                {item === "day" ? "День" : item === "evening" ? "Вечер" : "Ночь"}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Погода">
            {(["clear", "rain", "snow"] as const).map((item) => (
              <button key={item} type="button" className={segment(weather === item)} style={{ borderRadius: 4 }} aria-pressed={weather === item} onClick={() => setWeather(item)}>
                {item === "clear" ? "Ясно" : item === "rain" ? "Дождь" : "Снег"}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <label className="flex min-h-11 items-center gap-1.5 md:min-h-7">
              <input type="checkbox" className="h-4 w-4 accent-[#2B5ED3]" checked={availability} onChange={(event) => setAvailability(event.target.checked)} />
              Наличие
            </label>
            <label className="flex min-h-11 items-center gap-1.5 md:min-h-7">
              <input type="checkbox" className="h-4 w-4 accent-[#2B5ED3]" checked={labels} onChange={(event) => setLabels(event.target.checked)} />
              Подписи
            </label>
            <button type="button" className={segment(false)} style={{ borderRadius: 4 }} onClick={reset}>
              Сбросить камеру
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Качество">
            <span className="pr-1 text-secondary">Качество:</span>
            {(["high", "medium", "low"] as const).map((item) => (
              <button key={item} type="button" className={segment(quality === item)} style={{ borderRadius: 4 }} aria-pressed={quality === item} onClick={() => setQuality(item)}>
                {item === "high" ? "высокое" : item === "medium" ? "среднее" : "низкое"}
              </button>
            ))}
          </div>
        </div>

        {/* solid dim over the scene while a floor or unit dialog is open */}
        {pick || unitId ? <div className="absolute inset-0 z-40 bg-[#0b0e13]/80" aria-hidden /> : null}

        {/* legend + status */}
        <div className="absolute bottom-2 left-2 z-30 flex max-w-[calc(100%-16px)] flex-wrap items-center gap-x-3 gap-y-1 border border-line bg-surface px-2 py-1.5 text-[11px] text-secondary" style={{ borderRadius: 6 }} aria-label="Легенда">
          {RANK.map((item) => (
            <span key={item} className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5" style={{ background: TINT[item], borderRadius: 2 }} aria-hidden />
              {STATUS_LABEL[item]}
            </span>
          ))}
          <span className="num text-muted">{fps ? `${fps} fps` : ""}</span>
        </div>

        {selectedBlock || hoveredBlock ? (
          <div className="absolute right-2 top-2 z-30 max-w-[260px] border border-line bg-surface p-2 text-[12px] shadow-sm" style={{ borderRadius: 6 }} role="status">
            {selectedBlock ? (
              <>
                <div className="text-[13px] font-semibold text-ink">{selectedBlock.name}</div>
                <div className="text-secondary">
                  {selectedBlock.floors} этажей · свободно {freeIn(selectedBlock.id)} кв. Нажмите на этаж.
                </div>
                <button type="button" className={`${segment(false)} mt-1.5 w-full`} style={{ borderRadius: 4 }} onClick={reset}>
                  Весь комплекс
                </button>
              </>
            ) : hoveredBlock ? (
              <>
                <div className="text-[13px] font-semibold text-ink">{hoveredBlock.name}</div>
                <div className="text-secondary">
                  {hoveredBlock.floors} этажей · свободно {freeIn(hoveredBlock.id)} кв.
                </div>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
      <p className="mt-2 text-[12px] text-muted">
        Процедурная модель: размеры, расстановка блоков и окружение примерные, не по чертежам. Статусы квартир - пример. Мышь: вращение, правая кнопка - сдвиг, колесо - масштаб; на телефоне - пальцами.
      </p>

      <Modal open={Boolean(pick)} title={pick ? `${blocks.find((block) => block.id === pick.blockId)?.name ?? ""} · этаж ${pick.floor}` : ""} onClose={() => setPick(null)} footer={<Button onClick={() => setPick(null)}>Закрыть</Button>}>
        <p className="mb-2 text-[12px] text-muted">{pickUnits.length ? "Статусы и номера - пример для прототипа. Цена договорная." : "Квартиры этого этажа не загружены."}</p>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {pickUnits.map((unit) => (
            <button
              key={unit.id}
              type="button"
              onClick={() => {
                setPick(null);
                setUnitId(unit.id);
              }}
              className="min-h-11 border px-2 py-1.5 text-left hover:bg-canvas"
              style={{ borderRadius: 4, borderColor: TINT[unit.status], boxShadow: `inset 3px 0 0 ${TINT[unit.status]}` }}
            >
              <div className="num text-[13px] font-medium text-ink">кв. {unit.unitNumber}</div>
              <div className="text-[11px] text-secondary">
                {unit.rooms} комн. · {formatArea(unit.areaSqm)}
              </div>
              <div className="text-[11px]" style={{ color: TINT[unit.status] }}>
                {STATUS_LABEL[unit.status]}
              </div>
            </button>
          ))}
        </div>
      </Modal>
      <UnitDialog unitId={unitId} present={false} onClose={() => setUnitId(null)} />
    </div>
  );
}
