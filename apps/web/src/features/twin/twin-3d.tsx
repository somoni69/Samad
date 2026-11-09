"use client";

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentRef, type CSSProperties } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Billboard, CameraControls, Environment, Lightformer } from "@react-three/drei";
import { Bloom, EffectComposer, N8AO, SMAA, Vignette } from "@react-three/postprocessing";
import * as THREE from "three";
import { PARADISE_PROJECT_ID, formatArea, formatMoney, unitTotal, type Unit, type UnitStatus } from "@wedom/shared";
import { Badge, Button, Checkbox, STATUS_LABEL } from "@wedom/ui";
import { RESERVED_HATCH, UNIT_PAINT } from "@/features/sales/labels";
import { UnitDialog } from "@/features/sales/unit-dialog";
import { useDemo } from "@/lib/use-demo";
import { getScope, setScope, subscribeScope } from "@/lib/project-scope";

/**
 * Procedural 3D district map of Paradise Hall (prototype). The facade follows the developer's renders
 * (amar.tj / paradisehall.tj): crisp white vertical pilasters, warm bronze/terracotta spandrel bands,
 * graphite panoramic glazing, corner architectural portal crowns, and rooftop solar arrays.
 * Clicking a block or floor opens the floating 3D floor plate with schematic apartment layouts.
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
  day: { top: "#6e9cd0", horizon: "#e2ebf4", bottom: "#eceff2", fog: "#e0e8f0", sun: "#fff5e4", sunI: 2.65, hemiSky: "#d8e6f6", hemiGround: "#b0a48e", hemiI: 0.6, sunPos: [175, 250, 140], env: 0.5, windows: 0, lamps: 0, stars: 0, exposure: 1 },
  evening: { top: "#3d5082", horizon: "#f29b60", bottom: "#e5b18a", fog: "#d69e82", sun: "#ff8846", sunI: 2.25, hemiSky: "#f0c5a4", hemiGround: "#5c4d45", hemiI: 0.5, sunPos: [-310, 36, 125], env: 0.34, windows: 0.95, lamps: 1.45, stars: 0.18, exposure: 1.02 },
  night: { top: "#050a16", horizon: "#1a2942", bottom: "#101826", fog: "#131e30", sun: "#9db2e6", sunI: 0.34, hemiSky: "#2d3f63", hemiGround: "#0d1118", hemiI: 0.24, sunPos: [-140, 210, -170], env: 0.14, windows: 2.45, lamps: 3.2, stars: 1, exposure: 1.06 },
};

/** Shared animated light levels, eased in Atmosphere and read by materials each frame. */
const LIGHT = { windows: 0, lamps: 0 };

type Quality = "high" | "medium" | "low";

/** Block id -> place on the podium ring. Matches the developer's aerial render: viewed from the street
 *  the front row reads А, Б, В (left to right) and the back row Г, Д, Е faces the canal. */
const PLACES: Record<string, { x: number; z: number; letter: string }> = {
  "blk-ph-a": { x: -45, z: 38, letter: "А" },
  "blk-ph-b": { x: 0, z: 38, letter: "Б" },
  "blk-ph-v": { x: 45, z: 38, letter: "В" },
  "blk-ph-g": { x: -45, z: -38, letter: "Г" },
  "blk-ph-d": { x: 0, z: -38, letter: "Д" },
  "blk-ph-e": { x: 45, z: -38, letter: "Е" },
};

/** Чертежи застройщика с amar.tj (twin-private/plans, вне git). Ключ - площадь квартиры. */
const PLAN_IMG: Record<number, string> = {
  48.73: "plan-48.73-a.png",
  51.18: "plan-51.18.png",
  56.34: "plan-56.34.png",
  56.4: "plan-56.4.png",
  56.95: "plan-56.95.png",
  57.89: "plan-57.89.png",
  60.86: "plan-60.86-a.png",
  70.71: "plan-70.71-a.png",
  73.8: "plan-73.8-a.png",
  88.85: "plan-88.85.png",
  94.59: "plan-94.59.png",
  96.81: "plan-96.81-a.png",
  115.64: "plan-115.64-a.png",
  117.91: "plan-117.91.png",
  130.91: "plan-130.91.png",
  142.54: "plan-142.54.png",
};

function rng(seed: number) {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return value / 2147483647;
  };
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

/** Tile = 4 bays (12 m) x 1 floor at 1024x256 resolution. Follows the Paradise Hall renders (dusk/night/side):
 *  crisp white vertical pilasters with subtle architectural grooves, warm bronze/terracotta spandrel panels,
 *  deep graphite aluminum frames, and floor-to-ceiling multi-pane panoramic glazing. */
function drawFacade(g: CanvasRenderingContext2D, mode: "color" | "pbr") {
  const W = 1024;
  const H = 256;
  const c = mode === "color";
  const pilaster = c ? "#f5f2eb" : "rgb(0,220,0)";
  const pilasterShadow = c ? "#dfd9cd" : "rgb(0,235,0)";
  const bronze = c ? "#92573d" : "rgb(0,175,90)";
  const graphite = c ? "#242b35" : "rgb(0,110,160)";

  // Base warm limestone wall
  g.fillStyle = pilaster;
  g.fillRect(0, 0, W, H);

  for (let bay = 0; bay < 4; bay += 1) {
    const x = bay * 256;
    const isCornerGlass = bay === 0 || bay === 3;

    // White vertical pilaster columns on left and right of each bay
    const colW = isCornerGlass ? 22 : 34;
    g.fillStyle = pilaster;
    g.fillRect(x, 0, colW, H);
    g.fillRect(x + 256 - colW, 0, colW, H);

    if (c) {
      // Crisp vertical relief groove inside each white pilaster
      g.fillStyle = pilasterShadow;
      g.fillRect(x + 6, 0, 3, H);
      g.fillRect(x + 256 - colW + 6, 0, 3, H);
      g.fillStyle = "rgba(255,255,255,0.65)";
      g.fillRect(x + 9, 0, 2, H);
    }

    const winX = x + colW;
    const winW = 256 - colW * 2;

    // Warm bronze / terracotta spandrel header & sill band (as seen on the renders)
    g.fillStyle = bronze;
    g.fillRect(winX, 0, winW, 28);
    g.fillRect(winX, H - 30, winW, 20);
    if (c) {
      g.fillStyle = "rgba(32,16,10,0.28)";
      g.fillRect(winX, 26, winW, 2);
      g.fillRect(winX, H - 30, winW, 2);
    }

    // Deep graphite aluminum outer window frame
    const frameY = 28;
    const frameH = H - 58;
    g.fillStyle = graphite;
    g.fillRect(winX, frameY, winW, frameH);

    // Panoramic glass panes
    const pad = 6;
    const gx = winX + pad;
    const gy = frameY + pad;
    const gw = winW - pad * 2;
    const gh = frameH - pad * 2;

    if (c) {
      const grad = g.createLinearGradient(0, gy, 0, gy + gh);
      grad.addColorStop(0, "#7c9ab6");
      grad.addColorStop(0.42, "#49657f");
      grad.addColorStop(1, "#2a3c4f");
      g.fillStyle = grad;
    } else {
      // Smooth reflective glass in PBR (low roughness = G:18, moderate metalness = B:190)
      g.fillStyle = "rgb(0,18,190)";
    }
    g.fillRect(gx, gy, gw, gh);

    if (c) {
      // Subtle diagonal sky sheen on glass
      const sheen = g.createLinearGradient(gx, gy, gx + gw * 0.7, gy + gh);
      sheen.addColorStop(0, "rgba(255,255,255,0.16)");
      sheen.addColorStop(0.45, "rgba(255,255,255,0.03)");
      sheen.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = sheen;
      g.fillRect(gx, gy, gw, gh);
    }

    // Crisp graphite vertical mullions & horizontal transom (3 panes on corner bays, 2 panes on central bays)
    g.fillStyle = graphite;
    const panes = isCornerGlass ? 3 : 2;
    for (let p = 1; p < panes; p += 1) {
      const mx = Math.round(gx + (gw * p) / panes);
      g.fillRect(mx - 3, gy, 6, gh);
    }
    // Lower safety transom bar at 68% height
    const ty = Math.round(gy + gh * 0.68);
    g.fillRect(gx, ty - 2, gw, 5);
  }

  // Crisp white floor slab edge at bottom of tile
  g.fillStyle = c ? "#faf8f3" : "rgb(0,210,0)";
  g.fillRect(0, H - 10, W, 10);
  if (c) {
    g.fillStyle = "rgba(40,34,28,0.22)";
    g.fillRect(0, H - 2, W, 2);
  }
}

function facadeTextures() {
  const make = (mode: "color" | "pbr") => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 256;
    drawFacade(canvas.getContext("2d")!, mode);
    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 16;
    if (mode === "color") texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  };
  return { map: make("color"), pbr: make("pbr") };
}

/** 8 bays x 8 floors of lit windows for evening and night (matches the 4-bay facade tile layout). */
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
      if (random() < 0.42) continue;
      const warm = random();
      g.fillStyle = warm < 0.72 ? "#ffd292" : warm < 0.92 ? "#ffe9c4" : "#d2e2ff";
      g.globalAlpha = 0.6 + random() * 0.4;
      const outer = bay % 4 === 0 || bay % 4 === 3;
      const pad = outer ? 14 : 20;
      g.fillRect(bay * 128 + pad, row * 128 + 18, 128 - pad * 2, 92);
    }
  }
  g.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.repeat.set(0.5, 0.125);
  return texture;
}

/** Тайловая нормал-карта лёгкой рябь для канала. */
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

/** Мягкое пятно тени (радиальный градиент) под парящей плитой этажа. */
function softShadowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const g = canvas.getContext("2d")!;
  const grad = g.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, "rgba(16,20,28,0.5)");
  grad.addColorStop(0.7, "rgba(16,20,28,0.16)");
  grad.addColorStop(1, "rgba(16,20,28,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(canvas);
}

/** Пушистое облако из размытых пятен для далёких billboard-плоскостей. */
function cloudTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const g = canvas.getContext("2d")!;
  const random = rng(61);
  for (let i = 0; i < 14; i += 1) {
    const x = 30 + random() * 196;
    const y = 42 + random() * 44;
    const r = 18 + random() * 30;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, "rgba(255,255,255,0.85)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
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
    // боковая улица оставлена движению (см. Traffic)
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
        <ringGeometry args={[5, 8.2, 40]} />
        <meshStandardMaterial map={mats.path} roughness={0.95} />
      </mesh>
      {/* Central courtyard fountain with tiered stone rim & reflective water basin */}
      <mesh position={[0, 0.28, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[3.4, 3.6, 0.56, 32]} />
        <meshStandardMaterial color="#e4ddd0" roughness={0.85} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.58, 0]}>
        <circleGeometry args={[3.1, 32]} />
        <meshPhysicalMaterial color="#4a88a8" roughness={0.05} metalness={0.1} emissive="#a8d8f0" emissiveIntensity={0.18} />
      </mesh>
      <mesh position={[0, 0.95, 0]} castShadow>
        <cylinderGeometry args={[1.1, 1.35, 0.75, 24]} />
        <meshStandardMaterial color="#efeae0" roughness={0.8} />
      </mesh>
      <mesh position={[0, 1.65, 0]}>
        <cylinderGeometry args={[0.18, 0.45, 0.9, 16]} />
        <meshPhysicalMaterial color="#d8f0ff" transparent opacity={0.75} roughness={0.1} emissive="#ffffff" emissiveIntensity={0.25} />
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

/** Facade relief shared by all towers: white vertical pilasters, bronze accent columns, corner portal crowns,
 *  crenellated roof parapets, rooftop solar panel arrays (as on aerial.jpg), and podium entrance colonnades.
 *  When a floor is opened (`activeFloor`), that tower is cleanly sliced at the selected floor level. */
function Details({ blocks, quality, activeFloor }: { blocks: BlockInfo[]; quality: Quality; activeFloor: { blockId: string; floor: number } | null }) {
  const data = useMemo(() => {
    const slabs: THREE.Matrix4[] = [];
    const rails: THREE.Matrix4[] = [];
    const pilasters: THREE.Matrix4[] = [];
    const bronzeFins: THREE.Matrix4[] = [];
    const parapets: THREE.Matrix4[] = [];
    const cornices: THREE.Matrix4[] = [];
    const solarPanels: THREE.Matrix4[] = [];
    const plant: THREE.Matrix4[] = [];
    const random = rng(5);
    for (const block of blocks) {
      const sliced = activeFloor?.blockId === block.id;
      const floors = sliced ? Math.max(0, activeFloor.floor - 3) : block.floors - 2;
      const height = floors * FLOOR_H;
      const base = PODIUM_H;
      for (let f = 1; f < floors; f += 1) {
        const y = base + f * FLOOR_H - 0.12;
        for (const side of [1, -1]) {
          const z = block.z + side * (TOWER_D / 2 + 0.52);
          for (const bx of [-7.4, 7.4]) {
            slabs.push(m4(block.x + bx, y, z, 6.6, 0.2, 1.05));
            if (quality !== "low") rails.push(m4(block.x + bx, y + 0.52, block.z + side * (TOWER_D / 2 + 1.02), 6.6, 0.92, 0.05));
          }
        }
      }
      if (floors > 0) {
        // Crisp white vertical pilasters & warm bronze accent ribs along tower faces
        const ext = sliced ? 0 : 1.8;
        const finExt = sliced ? 0 : 0.8;
        for (const side of [1, -1]) {
          for (const fx of [-11.75, -5.8, 0, 5.8, 11.75]) {
            pilasters.push(m4(block.x + fx, base + height / 2 + ext / 2, block.z + side * (TOWER_D / 2 + 0.22), 0.52, height + ext, 0.44));
          }
          for (const bx of [-8.8, 8.8]) {
            bronzeFins.push(m4(block.x + bx, base + height / 2 + finExt / 2, block.z + side * (TOWER_D / 2 + 0.14), 0.34, height + finExt, 0.28));
          }
          for (const fz of [-8.75, -2.9, 2.9, 8.75]) {
            pilasters.push(m4(block.x + side * (TOWER_W / 2 + 0.22), base + height / 2 + ext / 2, block.z + fz, 0.44, height + ext, 0.52));
          }
        }
      }
      if (!sliced) {
        const top = base + height;
        // Parapet walls + rhythmic crenellated white parapet teeth (as on dusk/night renders)
        parapets.push(m4(block.x, top + 0.55, block.z + TOWER_D / 2 - 0.15, TOWER_W, 1.1, 0.3));
        parapets.push(m4(block.x, top + 0.55, block.z - TOWER_D / 2 + 0.15, TOWER_W, 1.1, 0.3));
        parapets.push(m4(block.x + TOWER_W / 2 - 0.15, top + 0.55, block.z, 0.3, 1.1, TOWER_D));
        parapets.push(m4(block.x - TOWER_W / 2 + 0.15, top + 0.55, block.z, 0.3, 1.1, TOWER_D));
        for (let tx = -10; tx <= 10; tx += 2.5) {
          parapets.push(m4(block.x + tx, top + 1.45, block.z + TOWER_D / 2 - 0.12, 0.55, 0.9, 0.36));
          parapets.push(m4(block.x + tx, top + 1.45, block.z - TOWER_D / 2 + 0.12, 0.55, 0.9, 0.36));
        }

        // Signature white architectural corner portal crown (rising on the street-facing corner of each tower)
        const crownSideX = block.x <= 0 ? -1 : 1;
        const crownSideZ = block.z >= 0 ? 1 : -1;
        const cx = block.x + crownSideX * (TOWER_W / 2 - 3.6);
        const cz = block.z + crownSideZ * (TOWER_D / 2 - 2.8);
        const crownH = 4.6;
        parapets.push(m4(cx - crownSideX * 3.2, top + crownH / 2, cz + crownSideZ * 2.5, 0.65, crownH, 0.65));
        parapets.push(m4(cx + crownSideX * 3.2, top + crownH / 2, cz + crownSideZ * 2.5, 0.65, crownH, 0.65));
        parapets.push(m4(cx + crownSideX * 3.2, top + crownH / 2, cz - crownSideZ * 2.5, 0.65, crownH, 0.65));
        parapets.push(m4(cx, top + crownH + 0.25, cz, 7.4, 0.5, 6.0));

        // White cornice band under the parapet
        cornices.push(m4(block.x, top + 0.06, block.z, TOWER_W + 0.75, 0.42, TOWER_D + 0.75));
        // Intermediate architectural belt course 3 floors below roof
        cornices.push(m4(block.x, top - FLOOR_H * 3, block.z, TOWER_W + 0.65, 0.32, TOWER_D + 0.65));

        // Rooftop photovoltaic solar panel arrays (clearly visible on aerial.jpg)
        for (let row = -1; row <= 1; row += 1) {
          for (let col = -1; col <= 1; col += 1) {
            if (col * crownSideX > 0 && row * crownSideZ > 0) continue;
            solarPanels.push(m4(block.x + col * 5.6, top + 3.25, block.z + row * 4.2, 4.4, 0.14, 2.8));
          }
        }
        for (let i = 0; i < 3; i += 1) {
          plant.push(m4(block.x - 6 + random() * 12, top + 3.5, block.z - 4 + random() * 8, 1.5 + random() * 0.8, 1.1, 1.5 + random() * 0.8));
        }
      }
    }
    // Podium: entrance canopies & grand commercial portal on Block B («МАРКАЗИ САВДО»)
    const canopies: THREE.Matrix4[] = [];
    const doors: THREE.Matrix4[] = [];
    for (const block of blocks) {
      for (const side of [1, -1]) {
        canopies.push(m4(block.x, 4.7, side * 50.8, block.x === 0 && side === 1 ? 11 : 5.4, 0.32, 2.6));
        doors.push(m4(block.x, 2.2, side * 49.85, 3.4, 4.4, 0.55));
      }
    }
    canopies.push(m4(0, 7.15, 50.6, 14, 0.45, 3.2));
    const posts: THREE.Matrix4[] = [m4(-6.2, 3.6, 51.8, 0.38, 7.2, 0.38), m4(6.2, 3.6, 51.8, 0.38, 7.2, 0.38)];
    return { slabs, rails, pilasters, bronzeFins, parapets, cornices, solarPanels, plant, canopies, doors, posts, unit: new THREE.BoxGeometry(1, 1, 1) };
  }, [blocks, quality, activeFloor]);
  const mats = useMemo(
    () => ({
      slab: new THREE.MeshStandardMaterial({ color: "#f5f2eb", roughness: 0.82 }),
      rail: new THREE.MeshPhysicalMaterial({ color: "#9fb6c6", roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.45, depthWrite: false }),
      pilaster: new THREE.MeshStandardMaterial({ color: "#f7f5ef", roughness: 0.78 }),
      bronzeFin: new THREE.MeshStandardMaterial({ color: "#92573d", roughness: 0.72, metalness: 0.15 }),
      parapet: new THREE.MeshStandardMaterial({ color: "#f7f4ed", roughness: 0.82 }),
      solar: new THREE.MeshStandardMaterial({ color: "#263a68", roughness: 0.22, metalness: 0.65 }),
      plant: new THREE.MeshStandardMaterial({ color: "#9aa2aa", roughness: 0.6, metalness: 0.4 }),
      canopy: new THREE.MeshStandardMaterial({ color: "#2b3138", roughness: 0.38, metalness: 0.65 }),
    }),
    [],
  );
  return (
    <group>
      <Instanced geometry={data.unit} material={mats.slab} matrices={data.slabs} receive />
      <Instanced geometry={data.unit} material={mats.rail} matrices={data.rails} cast={false} />
      <Instanced geometry={data.unit} material={mats.pilaster} matrices={data.pilasters} receive />
      <Instanced geometry={data.unit} material={mats.bronzeFin} matrices={data.bronzeFins} receive />
      <Instanced geometry={data.unit} material={mats.parapet} matrices={data.parapets} receive />
      <Instanced geometry={data.unit} material={mats.parapet} matrices={data.cornices} receive />
      <Instanced geometry={data.unit} material={mats.solar} matrices={data.solarPanels} receive />
      <Instanced geometry={data.unit} material={mats.plant} matrices={data.plant} receive />
      <Instanced geometry={data.unit} material={mats.canopy} matrices={data.canopies} receive />
      <Instanced geometry={data.unit} material={mats.canopy} matrices={data.doors} receive />
      <Instanced geometry={data.unit} material={mats.canopy} matrices={data.posts} />
    </group>
  );
}


function Complex({
  blocks,
  hovered,
  selected,
  activeFloor,
  availability,
  byFloor,
  matchesUnit,
  freeIn,
  onHover,
  onSelect,
  onFloor,
  labels,
  shopHovered,
  onShop,
  onShopHover,
  shopFree,
}: {
  blocks: BlockInfo[];
  hovered: string | null;
  selected: string | null;
  activeFloor: { blockId: string; floor: number } | null;
  availability: boolean;
  byFloor: Map<string, Unit[]>;
  matchesUnit: (unit: Unit) => boolean;
  freeIn: (blockId: string) => number;
  onHover: (id: string | null) => void;
  onSelect: (id: string) => void;
  onFloor: (blockId: string, floor: number) => void;
  labels: boolean;
  shopHovered: string | null;
  onShop: (blockId: string) => void;
  onShopHover: (id: string | null) => void;
  shopFree: (blockId: string) => number;
}) {
  const [hoverFloor, setHoverFloor] = useState<string | null>(null);
  const shared = useMemo(() => {
    const { map, pbr } = facadeTextures();
    const wall = new THREE.MeshStandardMaterial({ map, roughnessMap: pbr, metalnessMap: pbr, roughness: 1, metalness: 1, envMapIntensity: 1.35, emissive: new THREE.Color("#ffffff"), emissiveMap: windowGlowTexture(), emissiveIntensity: 0 });
    const roof = new THREE.MeshStandardMaterial({ map: noiseTexture("#d4cfc4", 14, 31, 4, 600), roughness: 0.92 });
    return { wall, roof, materials: [wall, wall, roof, roof, wall, wall] };
  }, []);
  const glass = useMemo(() => new THREE.MeshPhysicalMaterial({ color: "#364e62", roughness: 0.05, metalness: 0.38, envMapIntensity: 1.6, clearcoat: 0.65, emissive: new THREE.Color("#ffcf8f"), emissiveIntensity: 0 }), []);
  const stone = useMemo(() => new THREE.MeshStandardMaterial({ map: noiseTexture("#f5f1e8", 10, 33, 6, 800), roughness: 0.85 }), []);
  const showcase = useMemo(() => new THREE.MeshStandardMaterial({ color: "#f6dfb2", roughness: 0.25, metalness: 0.1, emissive: new THREE.Color("#ffcf82"), emissiveIntensity: 0.35 }), []);

  // Instanced apartment window status badges along street and courtyard facades (keeps pilasters & textures 100% sharp!)
  const unitBadges = useMemo(() => {
    if (!availability) return null;
    const geom = new THREE.BoxGeometry(4.2, FLOOR_H * 0.62, 0.18);
    const byStatus: Record<UnitStatus, { match: THREE.Matrix4[]; dim: THREE.Matrix4[] }> = {
      available: { match: [], dim: [] },
      reserved: { match: [], dim: [] },
      installment: { match: [], dim: [] },
      sold: { match: [], dim: [] },
    };
    const slotX = [-8.6, -2.9, 2.9, 8.6];
    for (const block of blocks) {
      const sliced = activeFloor?.blockId === block.id;
      const floors = sliced ? Math.max(0, activeFloor.floor - 3) : block.floors - 2;
      for (let index = 0; index < floors; index += 1) {
        const floor = index + 3;
        const floorUnits = byFloor.get(`${block.id}:${floor}`) ?? [];
        if (!floorUnits.length) continue;
        const y = PODIUM_H + index * FLOOR_H + FLOOR_H * 0.5;
        // First 4 units on street face (+Z), next 4 on courtyard face (-Z)
        floorUnits.slice(0, 8).forEach((unit, uIdx) => {
          const face = uIdx < 4 ? 1 : -1;
          const col = uIdx % 4;
          const x = block.x + slotX[col];
          const z = block.z + face * (TOWER_D / 2 + 0.12);
          const bucket = byStatus[unit.status];
          if (!bucket) return;
          if (matchesUnit(unit)) bucket.match.push(m4(x, y, z));
          else bucket.dim.push(m4(x, y, z));
        });
      }
    }
    const mats = {} as Record<UnitStatus, { match: THREE.MeshBasicMaterial; dim: THREE.MeshBasicMaterial }>;
    for (const st of RANK) {
      mats[st] = {
        match: new THREE.MeshBasicMaterial({ color: TINT[st], transparent: true, opacity: 0.72 }),
        dim: new THREE.MeshBasicMaterial({ color: TINT[st], transparent: true, opacity: 0.12, depthWrite: false }),
      };
    }
    return { geom, byStatus, mats };
  }, [availability, blocks, byFloor, matchesUnit, activeFloor]);

  useFrame(() => {
    shared.wall.emissiveIntensity = LIGHT.windows;
    glass.emissiveIntensity = LIGHT.windows * 0.55;
    showcase.emissiveIntensity = 0.35 + LIGHT.lamps * 0.65;
  });

  const geometries = useMemo(() => {
    const map = new Map<number, THREE.BoxGeometry>();
    for (let floors = 1; floors <= 18; floors += 1) {
      map.set(floors, towerGeometry(TOWER_W, floors * FLOOR_H, TOWER_D));
    }
    return map;
  }, []);

  // Podium ring: four strips, glass shop fronts below, crisp white colonnade above.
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
                <boxGeometry args={along ? [0.22, 4.4, d - 0.2] : [w - 0.2, 4.4, 0.22]} />
                <meshStandardMaterial color="#8c563c" roughness={0.65} metalness={0.2} />
              </mesh>
            );
          })}
          <mesh position={[0, 4.5, 0]}>
            <boxGeometry args={[w + 0.4, 0.25, d + 0.4]} />
            <meshStandardMaterial color="#92573d" />
          </mesh>
        </group>
      ))}
      {/* Glowing golden mezzanine gallery above main commercial entrance (as on dusk.jpg & night.jpg) */}
      <mesh position={[0, 8.6, 44]} castShadow material={showcase}>
        <boxGeometry args={[28, 2.4, 11]} />
      </mesh>
      {unitBadges
        ? RANK.map((st) => (
            <group key={`ub-${st}`}>
              <Instanced geometry={unitBadges.geom} material={unitBadges.mats[st].match} matrices={unitBadges.byStatus[st].match} cast={false} />
              <Instanced geometry={unitBadges.geom} material={unitBadges.mats[st].dim} matrices={unitBadges.byStatus[st].dim} cast={false} />
            </group>
          ))
        : null}
      {blocks.map((block) => {
        const sliced = activeFloor?.blockId === block.id;
        const floors = sliced ? Math.max(0, activeFloor.floor - 3) : block.floors - 2;
        const height = floors * FLOOR_H;
        const geometry = floors > 0 ? geometries.get(floors) : null;
        const isHover = hovered === block.id;
        const isSelected = selected === block.id;
        return (
          <group key={block.id} position={[block.x, PODIUM_H, block.z]}>
            {geometry ? (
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
            ) : null}
            {!sliced ? (
              <mesh position={[0, height + 1.5, 0]} castShadow receiveShadow material={stone}>
                <boxGeometry args={[TOWER_W - 8, 3, TOWER_D - 6]} />
              </mesh>
            ) : null}
            {isHover && !isSelected ? (
              <mesh position={[0, height / 2, 0]} raycast={() => null}>
                <boxGeometry args={[TOWER_W + 0.9, height + 0.9, TOWER_D + 0.9]} />
                <meshBasicMaterial color="#2b5ed3" transparent opacity={0.14} depthWrite={false} />
              </mesh>
            ) : null}
            {Array.from({ length: floors }, (_, index) => {
              const floor = index + 3;
              const key = `${block.id}:${floor}`;
              const hot = hoverFloor === key;
              const isActive = activeFloor?.blockId === block.id && activeFloor?.floor === floor;
              const floorList = byFloor.get(key) ?? [];
              const freeCount = floorList.filter((u) => u.status === "available").length;
              return (
                <group key={floor} position={[0, index * FLOOR_H + FLOOR_H / 2, 0]}>
                  <mesh
                    onPointerOver={(event: ThreeEvent<PointerEvent>) => {
                      event.stopPropagation();
                      setHoverFloor(key);
                      onHover(block.id);
                    }}
                    onPointerOut={() => {
                      setHoverFloor((value) => (value === key ? null : value));
                    }}
                    onClick={(event: ThreeEvent<MouseEvent>) => {
                      event.stopPropagation();
                      if (event.delta > 6) return;
                      if (isSelected) onFloor(block.id, floor);
                      else onSelect(block.id);
                    }}
                  >
                    <boxGeometry args={[TOWER_W + 0.75, FLOOR_H * 0.92, TOWER_D + 0.75]} />
                    <meshBasicMaterial
                      color={isActive ? "#c6923a" : "#2b5ed3"}
                      transparent
                      opacity={isActive ? 0.45 : hot ? 0.36 : 0}
                      depthWrite={false}
                    />
                  </mesh>
                  {hot ? (
                    <TwinHtml
                      kind="span"
                      position={[0, 0, TOWER_D / 2 + 2.2]}
                      z={28}
                      interactive={false}
                      text={`Блок ${block.letter} · ${floor} эт. · своб. ${freeCount}`}
                      className="num pointer-events-none whitespace-nowrap border border-strong bg-surface px-2 py-0.5 text-[11px] font-medium text-ink shadow-sm"
                      style={{ borderRadius: "var(--r-ctl)" }}
                    />
                  ) : null}
                </group>
              );
            })}
            {labels && !activeFloor ? (
              <TwinHtml
                kind="button"
                position={[0, height + 6.4, 0]}
                z={20}
                text={`Блок ${block.letter} · своб. ${freeIn(block.id)}`}
                onClick={() => onSelect(block.id)}
                className={`num whitespace-nowrap border px-2.5 py-1 text-[12px] font-medium transition-colors ${isSelected ? "border-ink bg-ink text-canvas" : "border-strong bg-surface text-ink hover:border-ink"}`}
                style={{ borderRadius: "var(--r-ctl)" }}
              />
            ) : null}
          </group>
        );
      })}
      {/* Торговые витрины подиума: прозрачные зоны-ловушки над уличной/дворовой гранью каждого блока */}
      {blocks.map((block) => {
        const faceZ = block.z > 0 ? 50.6 : -50.6;
        const isShopHover = shopHovered === block.id;
        return (
          <group key={`shop-${block.id}`}>
            <mesh
              position={[block.x, 2.2, faceZ]}
              onPointerOver={(event: ThreeEvent<PointerEvent>) => {
                event.stopPropagation();
                onShopHover(block.id);
              }}
              onPointerOut={() => onShopHover(null)}
              onClick={(event: ThreeEvent<MouseEvent>) => {
                event.stopPropagation();
                if (event.delta > 6) return;
                onShop(block.id);
              }}
            >
              <boxGeometry args={[36, 4.4, 1.8]} />
              <meshBasicMaterial color="#2b5ed3" transparent opacity={isShopHover ? 0.18 : 0} depthWrite={false} />
            </mesh>
            {isShopHover ? (
              <TwinHtml
                kind="span"
                position={[block.x, 6.6, faceZ]}
                z={25}
                interactive={false}
                text={`Коммерция · свободно ${shopFree(block.id)}`}
                className="num pointer-events-none whitespace-nowrap border border-strong bg-surface px-2 py-0.5 text-[11px] font-medium text-ink shadow-sm"
                style={{ borderRadius: "var(--r-ctl)" }}
              />
            ) : null}
          </group>
        );
      })}
    </group>
  );
}

/* ---------- floor interior: a floating plate with a schematic apartment plan ---------- */

const CORE_W = 6.6;

type FlatCell = { unit: Unit; x0: number; x1: number; z0: number; z1: number; east?: boolean };

/** Schematic plan of one floor: entrance 1 on the west half, entrance 2 on the east half, core between them.
 *  Cell width follows the flat area, so the plate reads like a plan although it is not an architectural drawing. */
function floorCells(units: Unit[]): FlatCell[] {
  const cells: FlatCell[] = [];
  for (let entrance = 1; entrance <= 2; entrance += 1) {
    const list = units.filter((unit) => unit.entrance === entrance).sort((a, b) => b.areaSqm - a.areaSqm);
    if (!list.length) continue;
    const x0 = entrance === 1 ? -TOWER_W / 2 + 0.25 : CORE_W / 2 + 0.25;
    const x1 = entrance === 1 ? -CORE_W / 2 - 0.25 : TOWER_W / 2 - 0.25;
    const span = x1 - x0;
    const row = (flats: Unit[], z0: number, z1: number) => {
      const total = flats.reduce((sum, unit) => sum + unit.areaSqm, 0) || 1;
      let cursor = x0;
      const strip: FlatCell[] = flats.map((unit) => {
        const width = (unit.areaSqm / total) * span;
        const cell = { unit, x0: cursor, x1: cursor + width, z0, z1 };
        cursor += width;
        return cell;
      });
      if (strip.length) strip[strip.length - 1].east = true;
      cells.push(...strip);
    };
    const half = Math.ceil(list.length / 2);
    row(list.slice(0, half), 0.25, TOWER_D / 2 - 0.25); // the bigger flats face the street
    if (list.length > half) row(list.slice(half), -TOWER_D / 2 + 0.25, -0.25);
  }
  return cells;
}

/** Схема торгового помещения в чертёжном стиле. Чертежей коммерции на amar.tj нет, поэтому пропорции
 *  считаем сами: глубина витрины 6,8 м, ширина = площадь / глубина, с/у и подсобка у входной стены. */
function ShopPlan({ unit }: { unit: Unit }) {
  const depth = 6.8;
  const width = Math.max(unit.areaSqm / depth, 5);
  const scale = 260 / Math.max(width, 12);
  const W = Math.round(width * scale);
  const D = Math.round(depth * scale);
  const wcW = Math.round(1.9 * scale);
  const wcH = Math.round(2.4 * scale);
  const stW = Math.round(2.5 * scale);
  const door = Math.round(1.3 * scale);
  const label = Math.min(9, Math.max(6.5, scale));
  return (
    <svg viewBox={`-3 -12 ${W + 6} ${D + 20}`} className="w-full bg-white" style={{ borderRadius: 4 }} role="img" aria-label={`Схема ${unit.unitNumber}`}>
      <rect x={0} y={0} width={W} height={D} fill="#ffffff" stroke="#2c3138" strokeWidth={2.4} />
      <rect x={0} y={0} width={wcW} height={wcH} fill="#eef1f4" stroke="#5b6470" strokeWidth={1.2} />
      <rect x={wcW} y={0} width={stW} height={wcH} fill="#f4f1ea" stroke="#5b6470" strokeWidth={1.2} />
      <text x={wcW / 2} y={wcH / 2 + 2} fontSize={label} textAnchor="middle" fill="#5b6470">с/у</text>
      <text x={wcW + stW / 2} y={wcH / 2 + 2} fontSize={label} textAnchor="middle" fill="#5b6470">подсоб.</text>
      {/* витрина вдоль улицы (нижняя грань) с разрывом под вход */}
      <rect x={wcW + stW + 4} y={D - 5} width={Math.max(W - wcW - stW - 4 - door - 6, 6)} height={5} fill="#8fa5b8" opacity={0.85} />
      <line x1={0} y1={D} x2={W} y2={D} stroke="#2b5ed3" strokeWidth={2} />
      <line x1={W - door} y1={D} x2={W} y2={D} stroke="#ffffff" strokeWidth={3.6} />
      <path d={`M ${W - door} ${D} A ${door} ${door} 0 0 1 ${W - door} ${D - door}`} fill="none" stroke="#9aa2ad" strokeWidth={0.9} strokeDasharray="3 2" />
      <text x={W / 2} y={D / 2} fontSize={Math.max(9, label + 1)} textAnchor="middle" fill="#2c3138">
        торговый зал ≈ {formatArea(Math.max(unit.areaSqm - 10.5, 5))}
      </text>
      <text x={W / 2} y={D + 12} fontSize={9} textAnchor="middle" fill="#5b6470">
        ≈ {width.toFixed(1).replace(".", ",")} × 6,8 м · витрина на улицу
      </text>
      <text x={W / 2} y={-4} fontSize={10} textAnchor="middle" fill="#2c3138" fontWeight="600">
        {unit.unitNumber} · {formatArea(unit.areaSqm)}
      </text>
    </svg>
  );
}

function ShopPlanPreview({ unit }: { unit: Unit | null }) {
  if (!unit) {
    return (
      <div className="mt-2 border border-line bg-canvas px-2 py-4 text-center text-[11px] text-muted" style={{ borderRadius: "var(--r-ctl)" }}>
        Наведите на помещение — покажем его схему
      </div>
    );
  }
  return (
    <div className="mt-2 border border-line bg-canvas p-1.5" style={{ borderRadius: "var(--r-ctl)" }}>
      <ShopPlan unit={unit} />
      <div className="mt-1 text-[11px] text-secondary">Схема {unit.unitNumber} · витрина · 1 этаж · пропорции по площади</div>
    </div>
  );
}

/** Показывает чертёж выбранной квартиры (наведение на плите или в списке). Файлы лежат в twin-private/plans. */
function PlanPreview({ unit }: { unit: Unit | null }) {
  const [failed, setFailed] = useState<Record<string, boolean>>({});
  const file = unit ? PLAN_IMG[unit.areaSqm] : undefined;
  const src = file ? `/twin-private/plans/${file}` : null;
  if (!unit || !src || failed[src]) {
    return (
      <div className="mt-2 border border-line bg-canvas px-2 py-3 text-center text-[11px] text-muted" style={{ borderRadius: "var(--r-ctl)" }}>
        Наведите на квартиру — покажем архитектурный чертёж и экспликацию
      </div>
    );
  }
  const total = unitTotal(unit);
  return (
    <div className="mt-2 border border-line bg-canvas p-1.5" style={{ borderRadius: "var(--r-ctl)" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={`Чертёж кв. ${unit.unitNumber}`} className="max-h-44 w-full bg-white object-contain" style={{ borderRadius: "var(--r-ctl)" }} onError={() => setFailed((list) => ({ ...list, [src]: true }))} />
      <div className="mt-1.5 flex items-center justify-between text-[11px]">
        <span className="text-secondary">
          кв. <span className="num font-medium text-ink">{unit.unitNumber}</span> · <span className="num">{unit.rooms}К</span> · <span className="num">{formatArea(unit.areaSqm)}</span>
        </span>
        <span className="num font-medium text-ink">{total > 0 ? formatMoney(total, unit.currency) : `Подъезд ${unit.entrance}`}</span>
      </div>
    </div>
  );
}

function parquetTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext("2d")!;
  const random = rng(17);
  for (let row = 0; row < 8; row += 1) {
    const offset = (row % 2) * 22;
    for (let x = -44; x < 128; x += 44) {
      g.fillStyle = ["#c9a06a", "#bd9260", "#d2a874"][Math.floor(random() * 3)];
      g.fillRect(x + offset, row * 16, 42, 15);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(7, 5);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Керамическая плитка для прихожих, мокрых зон и лоджий. */
function tileTexture(base: string, seed: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const g = canvas.getContext("2d")!;
  g.fillStyle = base;
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = "rgba(120,115,105,0.35)";
  g.lineWidth = 2;
  for (let i = 0; i <= 128; i += 32) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i, 128);
    g.stroke();
    g.beginPath();
    g.moveTo(0, i);
    g.lineTo(128, i);
    g.stroke();
  }
  const random = rng(seed);
  for (let i = 0; i < 240; i += 1) {
    g.fillStyle = random() < 0.5 ? "rgba(255,255,255,0.05)" : "rgba(105,100,92,0.05)";
    g.fillRect(random() * 128, random() * 128, 3, 3);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

type RoomKind = "hall" | "bath" | "wc" | "store" | "living" | "bed" | "loggia";
type FlatRoom = { kind: RoomKind; x0: number; x1: number; z0: number; z1: number };

/** Зонирование квартиры по чертежам застройщика (amar.tj): прихожая у входа, рядом мокрая группа
 *  (ванная, с/у, кладовая/постирочная), дальше кухня-гостиная-столовая, у фасада спальни
 *  (по числу комнат), за фасадной стеной лоджия. Ориентация: v=0 у подъездного коридора, v=1 у фасада. */
function flatLayout(cell: FlatCell) {
  const front = cell.z0 >= 0;
  const w = cell.x1 - cell.x0;
  const corridorZ = front ? cell.z0 : cell.z1;
  const facadeZ = front ? cell.z1 - 0.68 : cell.z0 + 0.68;
  const at = (share: number) => corridorZ + (facadeZ - corridorZ) * share;
  const side = cell.x0 < 0 ? 1 : -1; // мокрая группа со стороны ядра
  const wetW = Math.min(w * 0.44, 2.35);
  const wetX0 = side > 0 ? cell.x0 : cell.x1 - wetW;
  const wetX1 = side > 0 ? cell.x0 + wetW : cell.x1;
  const rooms: FlatRoom[] = [];
  const rect = (kind: RoomKind, xa: number, xb: number, za: number, zb: number) =>
    rooms.push({ kind, x0: Math.min(xa, xb), x1: Math.max(xa, xb), z0: Math.min(za, zb), z1: Math.max(za, zb) });
  rect("hall", cell.x0, cell.x1, at(0), at(0.13));
  rect("hall", wetX1, side > 0 ? cell.x1 : cell.x0, at(0.13), at(0.46)); // коридор к гостиной
  const wetMidX = wetX0 + (wetX1 - wetX0) * 0.55;
  rect("bath", wetX0, wetMidX, at(0.13), at(0.46));
  rect("wc", wetMidX, wetX1, at(0.13), at(0.28));
  rect("store", wetMidX, wetX1, at(0.28), at(0.46));
  rect("living", cell.x0, cell.x1, at(0.46), at(0.67));
  const beds: { x0: number; x1: number }[] = [];
  for (let i = 0; i < cell.unit.rooms; i += 1) {
    const bx0 = cell.x0 + (w * i) / cell.unit.rooms;
    const bx1 = cell.x0 + (w * (i + 1)) / cell.unit.rooms;
    beds.push({ x0: bx0, x1: bx1 });
    rect(i === 0 ? "bed" : "bed", bx0, bx1, at(0.67), at(1));
  }
  rect("loggia", cell.x0 + 0.08, cell.x1 - 0.08, facadeZ, front ? cell.z1 : cell.z0);
  return { rooms, front, facadeZ, corridorZ, at, side, wetX0, wetX1, beds, hallX: (wetX0 + cell.x1) / 2 };
}

/** Стена вдоль оси X с дверными проёмами (gaps - координаты [от, до] по X). */
function WallX({ z, a, b, h, t, mat, gaps = [] }: { z: number; a: number; b: number; h: number; t: number; mat: THREE.Material; gaps?: [number, number][] }) {
  const start0 = Math.min(a, b);
  const end = Math.max(a, b);
  const segs: [number, number][] = [];
  let cursor = start0;
  for (const [gs, ge] of [...gaps].sort((g1, g2) => g1[0] - g2[0])) {
    if (gs > cursor) segs.push([cursor, Math.min(gs, end)]);
    cursor = Math.max(cursor, ge);
  }
  if (cursor < end) segs.push([cursor, end]);
  return (
    <>
      {segs.map(([s, e], index) => (
        <mesh key={index} position={[(s + e) / 2, 0.015 + h / 2, z]} material={mat} castShadow receiveShadow>
          <boxGeometry args={[e - s, h, t]} />
        </mesh>
      ))}
    </>
  );
}

/** Стена вдоль оси Z с проёмами (gaps - координаты [от, до] по Z). */
function WallZ({ x, a, b, h, t, mat, gaps = [] }: { x: number; a: number; b: number; h: number; t: number; mat: THREE.Material; gaps?: [number, number][] }) {
  const start0 = Math.min(a, b);
  const end = Math.max(a, b);
  const segs: [number, number][] = [];
  let cursor = start0;
  for (const [gs, ge] of [...gaps].sort((g1, g2) => g1[0] - g2[0])) {
    if (gs > cursor) segs.push([cursor, Math.min(gs, end)]);
    cursor = Math.max(cursor, ge);
  }
  if (cursor < end) segs.push([cursor, end]);
  return (
    <>
      {segs.map(([s, e], index) => (
        <mesh key={index} position={[x, 0.015 + h / 2, (s + e) / 2]} material={mat} castShadow receiveShadow>
          <boxGeometry args={[t, h, e - s]} />
        </mesh>
      ))}
    </>
  );
}

/** Низкий бокс мебели на полу квартиры (пол - уровень 0.04). */
function Box({ x, z, w, h, d, mat, ry = 0 }: { x: number; z: number; w: number; h: number; d: number; mat: THREE.Material; ry?: number }) {
  return (
    <mesh position={[x, 0.04 + h / 2, z]} rotation-y={ry} material={mat} castShadow>
      <boxGeometry args={[w, h, d]} />
    </mesh>
  );
}

/** Квартира целиком: стены по контуру и внутри, полы по зонам, мебель и сантехника по чертежам. */
function FlatPlan({
  cell,
  east,
  wallMat,
  mats,
  detailed,
  hovered,
  onHover,
  onUnit,
}: {
  cell: FlatCell;
  east: boolean;
  wallMat: THREE.Material;
  mats: FloorMats;
  detailed: boolean;
  hovered: boolean;
  onHover: (id: string | null) => void;
  onUnit: (id: string) => void;
}) {
  const layout = useMemo(() => flatLayout(cell), [cell]);
  const { rooms, front, facadeZ, corridorZ, at, side, wetX0, wetX1, beds, hallX } = layout;
  const unit = cell.unit;
  const w = cell.x1 - cell.x0;
  const t = 0.14;
  const hWall = 1.05;
  const hPart = 0.55;
  const centerZ = (cell.z0 + cell.z1) / 2;
  // Пульсация подсветки при наведении - живой отклик, как на премиум-витринах.
  const pulse = useRef<THREE.MeshBasicMaterial>(null);
  useFrame((state) => {
    if (pulse.current && hovered) pulse.current.opacity = 0.13 + Math.sin(state.clock.elapsedTime * 3) * 0.07;
  });
  const roomMat: Record<RoomKind, THREE.Material> = { hall: mats.tile, bath: mats.tileWet, wc: mats.tileWet, store: mats.tile, living: mats.parquet, bed: mats.parquet, loggia: mats.tile };
  const bedGaps: [number, number][] = beds.map((bed) => [bed.x0 + (bed.x1 - bed.x0) * 0.3, bed.x0 + (bed.x1 - bed.x0) * 0.8]);
  return (
    <group>
      {/* полы по зонам */}
      {rooms.map((room, index) => (
        <mesh key={`f${index}`} position={[(room.x0 + room.x1) / 2, 0.031, (room.z0 + room.z1) / 2]} rotation-x={-Math.PI / 2} receiveShadow material={roomMat[room.kind]}>
          <planeGeometry args={[room.x1 - room.x0 - 0.06, room.z1 - room.z0 - 0.06]} />
        </mesh>
      ))}
      {/* контур: статусные стены; со стороны коридора - проём входной двери */}
      <WallZ x={cell.x0 + t / 2} a={cell.z0} b={cell.z1} h={hWall} t={t} mat={wallMat} />
      {east ? <WallZ x={cell.x1 - t / 2} a={cell.z0} b={cell.z1} h={hWall} t={t} mat={wallMat} /> : null}
      <WallX z={corridorZ + (front ? t / 2 : -t / 2)} a={cell.x0} b={cell.x1} h={hWall} t={t} mat={wallMat} gaps={[[hallX - 0.5, hallX + 0.5]]} />
      <WallX z={facadeZ} a={cell.x0} b={cell.x1} h={hWall} t={t} mat={wallMat} gaps={bedGaps} />
      {/* французские остеклённые двери в лоджию */}
      {beds.map((bed, index) => {
        const cx = (bed.x0 + bed.x1) / 2;
        return (
          <mesh key={`g${index}`} position={[cx, 0.6, facadeZ]} material={mats.glass}>
            <boxGeometry args={[Math.min(bed.x1 - bed.x0 - 0.5, 1.35), 0.9, 0.05]} />
          </mesh>
        );
      })}
      {/* межкомнатные: коридор/гостиная, мокрая колонна, спальни */}
      <WallX z={at(0.46)} a={cell.x0} b={cell.x1} h={hPart} t={0.09} mat={mats.partition} gaps={[[side > 0 ? wetX1 : cell.x0, (side > 0 ? wetX1 : cell.x0) + 0.9]]} />
      <WallZ x={side > 0 ? wetX1 : wetX0} a={at(0.13)} b={at(0.46)} h={hPart} t={0.09} mat={mats.partition} gaps={[[at(0.16), at(0.16) + 0.75]]} />
      <WallZ x={wetX0 + (wetX1 - wetX0) * 0.55} a={at(0.13)} b={at(0.46)} h={hPart} t={0.09} mat={mats.partition} />
      <WallX z={at(0.28)} a={wetX0 + (wetX1 - wetX0) * 0.55} b={wetX1} h={hPart} t={0.09} mat={mats.partition} />
      <WallX z={at(0.67)} a={cell.x0} b={cell.x1} h={hPart} t={0.09} mat={mats.partition} gaps={bedGaps.map(([a, b]) => [a + 0.1, b - 0.1])} />
      {beds.slice(1).map((bed, index) => (
        <WallZ key={`bw${index}`} x={bed.x0} a={at(0.67)} b={at(1)} h={hPart} t={0.09} mat={mats.partition} />
      ))}
      {/* входная дверь (бронзовая створка) */}
      <mesh position={[side > 0 ? hallX - 0.45 : hallX + 0.45, 0.42, corridorZ + (front ? 0.06 : -0.06)]} rotation-y={front ? -0.7 : 0.7} material={mats.door} castShadow>
        <boxGeometry args={[0.05, 0.8, 0.9]} />
      </mesh>
      {detailed
        ? rooms.map((room, index) => {
            const rw = room.x1 - room.x0;
            const rd = room.z1 - room.z0;
            const cx = (room.x0 + room.x1) / 2;
            const cz = (room.z0 + room.z1) / 2;
            const facadeEdge = front ? room.z1 : room.z0;
            const corridorEdge = front ? room.z0 : room.z1;
            const dirSign = front ? 1 : -1;
            if (room.kind === "bed") {
              const bw = Math.min(rw - 0.7, 1.65);
              return (
                <group key={`u${index}`}>
                  <Box x={cx} z={facadeEdge - dirSign * 1.15} w={bw} h={0.42} d={2.0} mat={mats.wood} />
                  <Box x={cx - bw * 0.22} z={facadeEdge - dirSign * 0.22} w={bw * 0.36} h={0.14} d={0.34} mat={mats.sheet} />
                  <Box x={cx + bw * 0.22} z={facadeEdge - dirSign * 0.22} w={bw * 0.36} h={0.14} d={0.34} mat={mats.sheet} />
                  <Box x={side > 0 ? room.x1 - 0.32 : room.x0 + 0.32} z={corridorEdge + dirSign * 0.85} w={0.58} h={0.95} d={Math.min(rw - 0.4, 1.7)} mat={mats.wood} />
                  {unit.rooms === 1 ? <Box x={cx} z={corridorEdge + dirSign * 1.6} w={1.5} h={0.4} d={0.75} mat={mats.fabric} /> : null}
                </group>
              );
            }
            if (room.kind === "living") {
              const counterLen = Math.min(rd - 1.4, 2.6);
              return (
                <group key={`u${index}`}>
                  <Box x={side > 0 ? room.x0 + 0.33 : room.x1 - 0.33} z={corridorEdge + dirSign * (0.7 + counterLen / 2)} w={0.62} h={0.92} d={counterLen} mat={mats.wood} />
                  <Box x={side > 0 ? room.x0 + 0.33 : room.x1 - 0.33} z={corridorEdge + dirSign * 0.95} w={0.4} h={0.05} d={0.5} mat={mats.dark} />
                  <Box x={side > 0 ? room.x0 + 0.33 : room.x1 - 0.33} z={corridorEdge + dirSign * 1.6} w={0.4} h={0.05} d={0.5} mat={mats.dark} />
                  <Box x={side > 0 ? room.x0 + 0.36 : room.x1 - 0.36} z={corridorEdge + dirSign * (0.7 + counterLen - 0.35)} w={0.68} h={1.3} d={0.7} mat={mats.metal} />
                  <Box x={cx} z={cz + dirSign * 0.3} w={Math.min(rw - 0.8, 1.15)} h={0.74} d={0.75} mat={mats.wood} />
                  {[-0.75, 0.75].map((off) => (
                    <Box key={off} x={cx + off} z={cz + dirSign * 0.3 + dirSign * 0.62} w={0.42} h={0.46} d={0.42} mat={mats.fabric} />
                  ))}
                  <Box x={cx + (side > 0 ? -0.9 : 0.9)} z={facadeEdge - dirSign * 0.65} w={Math.min(rw - 1.2, 1.9)} h={0.45} d={0.85} mat={mats.fabric} />
                  <Box x={cx + (side > 0 ? -0.9 : 0.9)} z={facadeEdge - dirSign * 0.65} w={Math.min(rw - 1.2, 1.9)} h={0.5} d={0.22} mat={mats.fabric} />
                  <mesh position={[cx, 0.045, facadeEdge - dirSign * 1.35]} rotation-x={-Math.PI / 2} material={mats.rug}>
                    <planeGeometry args={[Math.min(rw - 0.6, 2.2), 1.1]} />
                  </mesh>
                </group>
              );
            }
            if (room.kind === "bath") {
              return (
                <group key={`u${index}`}>
                  <Box x={cx} z={corridorEdge + dirSign * (rd / 2)} w={0.78} h={0.55} d={Math.min(rd - 0.5, 1.7)} mat={mats.white} />
                  <Box x={side > 0 ? room.x1 - 0.35 : room.x0 + 0.35} z={facadeEdge - dirSign * 0.35} w={0.55} h={0.82} d={0.42} mat={mats.white} />
                  {unit.rooms >= 2 ? <Box x={side > 0 ? room.x1 - 0.36 : room.x0 + 0.36} z={facadeEdge - dirSign * 1.05} w={0.6} h={0.62} d={0.6} mat={mats.metal} /> : null}
                </group>
              );
            }
            if (room.kind === "wc") {
              return (
                <group key={`u${index}`}>
                  <Box x={cx} z={corridorEdge + dirSign * 0.45} w={0.4} h={0.42} d={0.62} mat={mats.white} />
                  <Box x={cx} z={corridorEdge + dirSign * 0.18} w={0.42} h={0.5} d={0.2} mat={mats.white} />
                  <Box x={side > 0 ? room.x1 - 0.3 : room.x0 + 0.3} z={facadeEdge - dirSign * 0.32} w={0.45} h={0.78} d={0.38} mat={mats.white} />
                </group>
              );
            }
            if (room.kind === "store") {
              return (
                <group key={`u${index}`}>
                  <Box x={cx} z={corridorEdge + dirSign * 0.4} w={rw - 0.35} h={0.5} d={0.55} mat={mats.wood} />
                  <Box x={cx} z={facadeEdge - dirSign * 0.4} w={rw - 0.35} h={1.1} d={0.55} mat={mats.wood} />
                </group>
              );
            }
            if (room.kind === "hall" && rd > 0.5) {
              return (
                <group key={`u${index}`}>
                  <Box x={side > 0 ? room.x1 - 0.32 : room.x0 + 0.32} z={cz} w={0.58} h={1.0} d={Math.min(rd - 0.5, 1.6)} mat={mats.wood} />
                </group>
              );
            }
            if (room.kind === "loggia") {
              return (
                <group key={`u${index}`}>
                  <Box x={room.x0 + 0.45} z={cz} w={0.45} h={0.45} d={0.45} mat={mats.plant} />
                  <Box x={room.x1 - 0.45} z={cz} w={0.45} h={0.45} d={0.45} mat={mats.plant} />
                  {unit.rooms >= 2 ? <Box x={cx} z={cz} w={1.2} h={0.4} d={0.55} mat={mats.fabric} /> : null}
                </group>
              );
            }
            return null;
          })
        : null}
      {/* подсветка квартиры и невидимая плоскость-ловушка наведения */}
      {hovered ? (
        <mesh position={[(cell.x0 + cell.x1) / 2, 0.62, centerZ]}>
          <boxGeometry args={[w + 0.12, 1.25, cell.z1 - cell.z0 + 0.12]} />
          <meshBasicMaterial ref={pulse} color={TINT[unit.status]} transparent opacity={0.2} depthWrite={false} />
        </mesh>
      ) : null}
      <mesh
        position={[(cell.x0 + cell.x1) / 2, 1.35, centerZ]}
        onPointerOver={(event: ThreeEvent<PointerEvent>) => {
          event.stopPropagation();
          onHover(unit.id);
        }}
        onPointerOut={() => onHover(null)}
        onClick={(event: ThreeEvent<MouseEvent>) => {
          event.stopPropagation();
          if (event.delta > 6) return;
          onUnit(unit.id);
        }}
      >
        <boxGeometry args={[w - 0.3, 0.04, cell.z1 - cell.z0 - 0.3]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <TwinHtml
        kind="button"
        position={[(cell.x0 + cell.x1) / 2, 1.55, centerZ + (front ? 0.6 : -0.6)]}
        z={hovered ? 38 : 35}
        text={hovered ? `кв. ${unit.unitNumber} · ${unit.rooms}К · ${formatArea(unit.areaSqm)}` : `кв. ${unit.unitNumber} · ${unit.rooms}К`}
        onClick={() => onUnit(unit.id)}
        onEnter={() => onHover(unit.id)}
        onLeave={() => onHover(null)}
        className="num whitespace-nowrap border px-1.5 py-0.5 text-[11px] font-medium shadow-sm transition-colors"
        style={{ borderRadius: "var(--r-ctl)", borderColor: TINT[unit.status], background: hovered ? TINT[unit.status] : "var(--c-paper-2)", color: hovered ? "#ffffff" : "var(--c-ink)" }}
      />
    </group>
  );
}

type FloorMats = {
  wall: Record<UnitStatus, THREE.MeshStandardMaterial>;
  partition: THREE.MeshStandardMaterial;
  parquet: THREE.MeshStandardMaterial;
  tile: THREE.MeshStandardMaterial;
  tileWet: THREE.MeshStandardMaterial;
  glass: THREE.MeshPhysicalMaterial;
  rail: THREE.MeshPhysicalMaterial;
  core: THREE.MeshStandardMaterial;
  door: THREE.MeshStandardMaterial;
  plate: THREE.MeshStandardMaterial;
  plateTop: THREE.MeshStandardMaterial;
  ao: THREE.MeshBasicMaterial;
  wood: THREE.MeshStandardMaterial;
  white: THREE.MeshStandardMaterial;
  fabric: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  plant: THREE.MeshStandardMaterial;
  sheet: THREE.MeshStandardMaterial;
  rug: THREE.MeshStandardMaterial;
};

function floorMats(): FloorMats {
  const wall = {} as Record<UnitStatus, THREE.MeshStandardMaterial>;
  for (const status of RANK) wall[status] = new THREE.MeshStandardMaterial({ color: TINT[status], roughness: 0.7, transparent: true, opacity: 0.92, emissive: TINT[status], emissiveIntensity: 0.06 });
  return {
    wall,
    partition: new THREE.MeshStandardMaterial({ color: "#efe9db", roughness: 0.95 }),
    parquet: new THREE.MeshStandardMaterial({ map: parquetTexture(), roughness: 0.85 }),
    tile: new THREE.MeshStandardMaterial({ map: tileTexture("#dcd8cf", 23), roughness: 0.6 }),
    tileWet: new THREE.MeshStandardMaterial({ map: tileTexture("#cfd8dd", 29), roughness: 0.45 }),
    glass: new THREE.MeshPhysicalMaterial({ color: "#8fa5b8", roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.55 }),
    rail: new THREE.MeshPhysicalMaterial({ color: "#eef2f5", roughness: 0.15, transparent: true, opacity: 0.45, depthWrite: false }),
    core: new THREE.MeshStandardMaterial({ color: "#e7e0d1", roughness: 0.95 }),
    door: new THREE.MeshStandardMaterial({ color: "#6b4a35", roughness: 0.5, metalness: 0.35 }),
    plate: new THREE.MeshStandardMaterial({ color: "#d9d2c3", roughness: 0.9 }),
    plateTop: new THREE.MeshStandardMaterial({ color: "#e8e2d6", roughness: 0.85 }),
    ao: new THREE.MeshBasicMaterial({ map: softShadowTexture(), transparent: true, depthWrite: false, opacity: 0.55 }),
    wood: new THREE.MeshStandardMaterial({ color: "#9a7556", roughness: 0.7 }),
    white: new THREE.MeshStandardMaterial({ color: "#f4f2ee", roughness: 0.3 }),
    fabric: new THREE.MeshStandardMaterial({ color: "#8a8578", roughness: 0.95 }),
    metal: new THREE.MeshStandardMaterial({ color: "#b8bcc2", roughness: 0.3, metalness: 0.7 }),
    dark: new THREE.MeshStandardMaterial({ color: "#3a3f46", roughness: 0.4 }),
    plant: new THREE.MeshStandardMaterial({ color: "#5e8a4f", roughness: 0.9 }),
    sheet: new THREE.MeshStandardMaterial({ color: "#e8e4da", roughness: 0.9 }),
    rug: new THREE.MeshStandardMaterial({ color: "#b9a58c", roughness: 1 }),
  };
}

/** Architectural cutaway floor plate: sits directly on top of the sliced tower at the true elevation of `floor`.
 *  Внутри - детализированный план этажа: зоны квартир по чертежам застройщика, мебель и сантехника,
 *  лестничные марши и лифт в ядре (на низком качестве мебель и марши упрощаются). */
function FloorExplorer({
  block,
  floor,
  units,
  hoverUnit,
  onHoverUnit,
  onUnit,
  detailed,
  reduced,
}: {
  block: BlockInfo;
  floor: number;
  units: Unit[];
  hoverUnit: string | null;
  onHoverUnit: (id: string | null) => void;
  onUnit: (id: string) => void;
  detailed: boolean;
  reduced: boolean;
}) {
  const cells = useMemo(() => floorCells(units), [units]);
  const mats = useMemo(() => floorMats(), []);
  const liftY = PODIUM_H + (floor - 3) * FLOOR_H + 0.18;
  const wallH = 1.05;
  // Плавное появление плиты: лёгкий спуск сверху + масштаб (easeOutCubic), повторяется при смене этажа/блока.
  const groupRef = useRef<THREE.Group>(null);
  const liftRef = useRef(liftY);
  liftRef.current = liftY;
  const appear = useRef(reduced ? 1 : 0);
  useEffect(() => {
    appear.current = reduced ? 1 : 0;
  }, [floor, block.id, reduced]);
  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;
    if (appear.current < 1) appear.current = Math.min(1, appear.current + 0.045);
    const ease = 1 - Math.pow(1 - appear.current, 3);
    group.position.y = liftRef.current + (1 - ease) * 2.2;
    group.scale.setScalar(0.94 + 0.06 * ease);
  });
  return (
    <group ref={groupRef} position={[block.x, liftY, block.z]}>
      {/* мягкая тень-подложка под плитой */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.35, 0]} raycast={() => null} material={mats.ao}>
        <planeGeometry args={[TOWER_W + 6, TOWER_D + 6]} />
      </mesh>
      {/* plate base */}
      <mesh position={[0, -0.19, 0]} castShadow receiveShadow material={mats.plate}>
        <boxGeometry args={[TOWER_W + 0.4, 0.36, TOWER_D + 0.4]} />
      </mesh>
      <mesh position={[0, 0.005, 0]} receiveShadow material={mats.plateTop}>
        <boxGeometry args={[TOWER_W, 0.02, TOWER_D]} />
      </mesh>
      {/* Orientation compass callouts on South (street) and North (canal/courtyard) sides of the floor plate */}
      <TwinHtml
        kind="span"
        position={[0, 0.35, TOWER_D / 2 + 2.1]}
        z={29}
        interactive={false}
        text="ЮГ · УЛ. КАХХОРОВА (СОЛНЕЧНАЯ СТОРОНА)"
        className="num pointer-events-none whitespace-nowrap border border-strong bg-surface px-2 py-0.5 text-[10px] font-medium tracking-wider text-secondary shadow-sm"
        style={{ borderRadius: "var(--r-ctl)" }}
      />
      <TwinHtml
        kind="span"
        position={[0, 0.35, -TOWER_D / 2 - 2.1]}
        z={29}
        interactive={false}
        text="СЕВЕР · ДВОР И НАБЕРЕЖНАЯ КАНАЛА"
        className="num pointer-events-none whitespace-nowrap border border-strong bg-surface px-2 py-0.5 text-[10px] font-medium tracking-wider text-secondary shadow-sm"
        style={{ borderRadius: "var(--r-ctl)" }}
      />
      {/* коридор этажа (плитка) по обе стороны от ядра */}
      {[-1, 1].map((dir) => (
        <mesh key={`cor${dir}`} position={[dir * (CORE_W / 2 + (TOWER_W / 2 - 0.25 - CORE_W / 2) / 2), 0.031, 0]} rotation-x={-Math.PI / 2} receiveShadow material={mats.tile}>
          <planeGeometry args={[TOWER_W / 2 - 0.25 - CORE_W / 2 - 0.02, 0.46]} />
        </mesh>
      ))}
      {/* ядро: лестничные марши с площадкой, лифт, стояк */}
      {[-1, 1].map((side) => (
        <group key={side}>
          {detailed ? (
            <>
              {Array.from({ length: 9 }, (_, step) => (
                <mesh key={step} position={[side * 2.45, 0.05 + step * 0.082, -3.9 + step * 0.42]} material={mats.core} castShadow>
                  <boxGeometry args={[1.0, 0.07, 0.4]} />
                </mesh>
              ))}
              <mesh position={[side * 1.9, 0.86, 0.25]} material={mats.core} castShadow receiveShadow>
                <boxGeometry args={[2.1, 0.12, 1.0]} />
              </mesh>
              {Array.from({ length: 7 }, (_, step) => (
                <mesh key={`b${step}`} position={[side * 1.35, 0.93 + step * 0.075, -0.1 + step * 0.4]} material={mats.core} castShadow>
                  <boxGeometry args={[1.0, 0.07, 0.38]} />
                </mesh>
              ))}
              <mesh position={[side * 1.9, 0.5, -3.6]} material={mats.core} castShadow receiveShadow>
                <boxGeometry args={[2.2, 1.0, 0.9]} />
              </mesh>
            </>
          ) : (
            <mesh position={[side * 1.9, wallH / 2, 0]} material={mats.core} castShadow receiveShadow>
              <boxGeometry args={[2.2, wallH, 8.6]} />
            </mesh>
          )}
          <TwinHtml kind="span" position={[side * 4.7, 1.5, 0]} z={30} interactive={false} text={`Подъезд ${side === -1 ? 1 : 2}`} className="pointer-events-none whitespace-nowrap border border-line bg-surface px-1.5 py-0.5 text-[11px] font-medium text-secondary shadow-sm" style={{ borderRadius: "var(--r-ctl)" }} />
        </group>
      ))}
      {/* лифт с дверным проёмом */}
      <mesh position={[0, 0.72, 0]} material={mats.metal} castShadow>
        <boxGeometry args={[1.7, 1.35, 1.6]} />
      </mesh>
      <mesh position={[0, 0.72, 0.83]} material={mats.dark}>
        <boxGeometry args={[1.3, 1.0, 0.04]} />
      </mesh>
      {cells.length === 0 ? (
        <TwinHtml kind="span" position={[0, 2.2, 0]} z={30} interactive={false} text="Квартиры этого этажа не загружены" className="pointer-events-none whitespace-nowrap border border-line bg-surface px-2 py-1 text-[12px] text-secondary" style={{ borderRadius: "var(--r-ctl)" }} />
      ) : null}
      {cells.map((cell) => (
        <FlatPlan
          key={cell.unit.id}
          cell={cell}
          east={Boolean(cell.east)}
          wallMat={mats.wall[cell.unit.status]}
          mats={mats}
          detailed={detailed}
          hovered={hoverUnit === cell.unit.id}
          onHover={onHoverUnit}
          onUnit={onUnit}
        />
      ))}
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

/** Далёкие дрейфующие облака-билборды: оживляют небо, как на презентационных витринах. */
function Clouds({ opacity }: { opacity: number }) {
  const ref = useRef<THREE.Group>(null);
  const texture = useMemo(() => cloudTexture(), []);
  const puffs = useMemo(() => {
    const random = rng(71);
    return Array.from({ length: 8 }, (_, index) => ({
      x: -520 + random() * 1040,
      y: 190 + random() * 170,
      z: -520 + random() * 1040,
      scale: 95 + random() * 140,
      speed: 2.5 + random() * 3,
      seed: index,
    }));
  }, []);
  useFrame((_, delta) => {
    const group = ref.current;
    if (!group) return;
    group.children.forEach((child, index) => {
      child.position.x += puffs[index].speed * Math.min(delta, 0.05);
      if (child.position.x > 660) child.position.x = -660;
    });
  });
  return (
    <group ref={ref}>
      {puffs.map((puff) => (
        <Billboard key={puff.seed} position={[puff.x, puff.y, puff.z]}>
          <mesh raycast={() => null}>
            <planeGeometry args={[puff.scale, puff.scale * 0.5]} />
            <meshBasicMaterial map={texture} transparent opacity={opacity} depthWrite={false} fog={false} />
          </mesh>
        </Billboard>
      ))}
    </group>
  );
}

/* ---------- живой район: трафик, прохожие, птицы ---------- */

const CAR_COLORS = ["#f4f4f2", "#1f2933", "#9aa5b1", "#2b5ed3", "#7a1f1f", "#c8ccd0", "#3f5946", "#d9c9a8", "#0f172a"];

function carShape(kind: number) {
  return kind < 0.55 ? { len: 4.4, h: 0.9, w: 1.85, cab: 2.3, cabH: 0.65 } : kind < 0.85 ? { len: 4.7, h: 1.2, w: 1.95, cab: 2.8, cabH: 0.75 } : { len: 5.2, h: 1.5, w: 2.0, cab: 3.6, cabH: 0.9 };
}

/** Машины ездят по главной и боковой улицам (между припаркованными у бордюра); фары включаются к вечеру. */
function Traffic() {
  const cars = useMemo(() => {
    const random = rng(151);
    const list: { axis: "x" | "z"; lane: number; dir: 1 | -1; pos: number; speed: number; kind: number; color: string }[] = [];
    const spawn = (axis: "x" | "z", lane: number, dir: 1 | -1, count: number) => {
      for (let i = 0; i < count; i += 1) {
        list.push({ axis, lane, dir, pos: -310 + ((i + random() * 0.5) * 620) / count, speed: 10 + random() * 7, kind: random(), color: CAR_COLORS[Math.floor(random() * CAR_COLORS.length)] });
      }
    };
    spawn("x", 66.3, 1, 3);
    spawn("x", 69.7, -1, 3);
    spawn("z", -98.8, 1, 2);
    spawn("z", -101.2, -1, 2);
    return list;
  }, []);
  const groups = useRef<(THREE.Group | null)[]>([]);
  const head = useMemo(() => new THREE.MeshStandardMaterial({ color: "#fff6d8", emissive: "#ffdf9e", emissiveIntensity: 0 }), []);
  const tail = useMemo(() => new THREE.MeshStandardMaterial({ color: "#5b1d1d", emissive: "#e0392e", emissiveIntensity: 0 }), []);
  const cabin = useMemo(() => new THREE.MeshStandardMaterial({ color: "#1d2733", roughness: 0.08, metalness: 0.6 }), []);
  useFrame((_, delta) => {
    const step = Math.min(delta, 0.05);
    for (let index = 0; index < cars.length; index += 1) {
      const car = cars[index];
      const group = groups.current[index];
      if (!group) continue;
      car.pos += car.speed * step * car.dir;
      if (car.pos > 320) car.pos = -320;
      if (car.pos < -320) car.pos = 320;
      if (car.axis === "x") {
        group.position.set(car.pos, 0, car.lane);
        group.rotation.y = car.dir > 0 ? 0 : Math.PI;
      } else {
        group.position.set(car.lane, 0, car.pos);
        group.rotation.y = car.dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      }
    }
    head.emissiveIntensity = LIGHT.lamps * 2.4;
    tail.emissiveIntensity = LIGHT.lamps * 1.4;
  });
  return (
    <group>
      {cars.map((car, index) => {
        const shape = carShape(car.kind);
        return (
          <group
            key={index}
            ref={(element) => {
              groups.current[index] = element;
            }}
          >
            <mesh position={[0, 0.35 + shape.h / 2, 0]} raycast={() => null}>
              <boxGeometry args={[shape.len, shape.h, shape.w]} />
              <meshPhysicalMaterial color={car.color} roughness={0.35} metalness={0.5} clearcoat={0.8} clearcoatRoughness={0.2} />
            </mesh>
            <mesh position={[-shape.len * 0.14, 0.35 + shape.h + shape.cabH / 2, 0]} material={cabin} raycast={() => null}>
              <boxGeometry args={[shape.cab, shape.cabH, shape.w - 0.15]} />
            </mesh>
            {[-1, 1].map((side) => (
              <mesh key={side} position={[shape.len / 2 + 0.03, 0.35 + shape.h * 0.62, side * (shape.w / 2 - 0.32)]} material={head} raycast={() => null}>
                <boxGeometry args={[0.07, 0.16, 0.3]} />
              </mesh>
            ))}
            {[-1, 1].map((side) => (
              <mesh key={`t${side}`} position={[-shape.len / 2 - 0.03, 0.35 + shape.h * 0.7, side * (shape.w / 2 - 0.32)]} material={tail} raycast={() => null}>
                <boxGeometry args={[0.07, 0.12, 0.26]} />
              </mesh>
            ))}
          </group>
        );
      })}
    </group>
  );
}

type Walker = { axis: "x" | "z"; fixed: number; from: number; to: number; pos: number; speed: number; scale: number; color: string; circle?: [number, number, number]; angle: number };

/** Прохожие гуляют по тротуарам, набережной и дворовым дорожкам. */
function Walkers() {
  const walkers = useMemo<Walker[]>(() => {
    const random = rng(191);
    const palette = ["#2b3a55", "#8a3b3b", "#e2d6c3", "#3f5946", "#5b6470", "#c48a3a", "#7d6650", "#46586e"];
    const pick = () => palette[Math.floor(random() * palette.length)];
    const line = (axis: "x" | "z", fixed: number, from: number, to: number): Walker => ({ axis, fixed, from, to, pos: from + random() * (to - from), speed: 1.1 + random() * 0.9, scale: 0.85 + random() * 0.25, color: pick(), angle: random() * Math.PI * 2 });
    return [
      line("x", 57.2, -250, 250),
      line("x", 78.8, 250, -250),
      line("x", -107.2, -240, 240),
      line("z", -93.8, 260, -70),
      line("x", 2.35, -44, 44),
      line("z", -2.35, -20, 20),
      line("x", 82.4, 40, -40),
      { ...line("x", 0, -6.8, 6.8), circle: [0, 0, 6.8] },
    ];
  }, []);
  const groups = useRef<(THREE.Group | null)[]>([]);
  useFrame((state, delta) => {
    const step = Math.min(delta, 0.05);
    walkers.forEach((walker, index) => {
      const group = groups.current[index];
      if (!group) return;
      if (walker.circle) {
        walker.angle += (walker.speed / walker.circle[2]) * step;
        group.position.set(walker.circle[0] + Math.cos(walker.angle) * walker.circle[2], 0, walker.circle[1] + Math.sin(walker.angle) * walker.circle[2]);
      } else {
        const sign = walker.to > walker.from ? 1 : -1;
        walker.pos += walker.speed * step * sign;
        if ((sign > 0 && walker.pos > walker.to) || (sign < 0 && walker.pos < walker.to)) {
          const swap = walker.from;
          walker.from = walker.to;
          walker.to = swap;
        }
        if (walker.axis === "x") group.position.set(walker.pos, 0, walker.fixed);
        else group.position.set(walker.fixed, 0, walker.pos);
      }
      group.position.y = Math.abs(Math.sin(state.clock.elapsedTime * 7 + index * 1.7)) * 0.05;
    });
  });
  return (
    <group>
      {walkers.map((walker, index) => (
        <group
          key={index}
          ref={(element) => {
            groups.current[index] = element;
          }}
        >
          <mesh castShadow raycast={() => null} scale={walker.scale}>
            <capsuleGeometry args={[0.24, 1.05, 3, 8]} />
            <meshStandardMaterial color={walker.color} roughness={0.9} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function birdTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 64;
  const g = canvas.getContext("2d")!;
  g.strokeStyle = "#2c3138";
  g.lineWidth = 9;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(12, 46);
  g.quadraticCurveTo(38, 8, 64, 40);
  g.quadraticCurveTo(90, 8, 116, 46);
  g.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Стайка птиц кружит над каналом и двором. */
function Birds() {
  const texture = useMemo(() => birdTexture(), []);
  const flocks = useMemo(() => {
    const random = rng(211);
    return Array.from({ length: 6 }, (_, index) => ({
      cx: -90 + random() * 180,
      cz: -125 + random() * 60,
      r: 25 + random() * 45,
      y: 42 + random() * 30,
      speed: (0.5 + random() * 0.5) * (random() < 0.5 ? -1 : 1),
      phase: random() * Math.PI * 2,
      size: 2.4 + random() * 1.6,
      seed: index,
    }));
  }, []);
  const meshes = useRef<(THREE.Mesh | null)[]>([]);
  useFrame((state, delta) => {
    const step = Math.min(delta, 0.05);
    flocks.forEach((bird, index) => {
      const mesh = meshes.current[index];
      if (!mesh) return;
      bird.phase += bird.speed * step;
      mesh.position.set(bird.cx + Math.cos(bird.phase) * bird.r, bird.y + Math.sin(bird.phase * 1.7) * 2, bird.cz + Math.sin(bird.phase) * bird.r * 0.5);
      const flap = 1 + Math.sin(state.clock.elapsedTime * 9 + index) * 0.22;
      mesh.scale.set(bird.size, bird.size * flap, 1);
    });
  });
  return (
    <group>
      {flocks.map((bird, index) => (
        <Billboard key={bird.seed}>
          <mesh
            ref={(element) => {
              meshes.current[index] = element;
            }}
            raycast={() => null}
          >
            <planeGeometry args={[1, 0.5]} />
            <meshBasicMaterial map={texture} transparent opacity={0.75} depthWrite={false} fog={false} color="#454b54" />
          </mesh>
        </Billboard>
      ))}
    </group>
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

function presetTarget(time: TimeOfDay, weather: Weather, solarHour: number): Live {
  const p = SKY[time];
  const wet = weather !== "clear";
  const grey = new THREE.Color(time === "night" ? "#1b2230" : time === "evening" ? "#9c8f88" : "#bcc3ca");
  const mix = (hex: string, amount: number) => new THREE.Color(hex).lerp(grey, wet ? amount : 0);
  const dim = wet ? 0.5 : 1;

  // Compute physical solar arc (East +X at 06:00 -> South +Z at 13:00 -> West -X at 19:30)
  let sunPos = new THREE.Vector3(...p.sunPos);
  if (time !== "night") {
    const clamped = Math.max(6, Math.min(19.5, solarHour));
    const t = (clamped - 6) / 13.5; // 0 = sunrise (East), 0.5 = solar noon (South), 1 = sunset (West)
    const angle = t * Math.PI;
    const x = Math.cos(angle) * 290;
    const y = Math.max(32, Math.sin(angle) * 265);
    const z = 85 + Math.sin(angle) * 105;
    sunPos = new THREE.Vector3(x, y, z);
  }

  return {
    top: mix(p.top, 0.6),
    horizon: mix(p.horizon, 0.55),
    bottom: mix(p.bottom, 0.5),
    fog: mix(p.fog, 0.6),
    sun: new THREE.Color(p.sun),
    hemiSky: new THREE.Color(p.hemiSky),
    hemiGround: new THREE.Color(p.hemiGround),
    sunPos,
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

function Atmosphere({ time, weather, solarHour, quality, reduced }: { time: TimeOfDay; weather: Weather; solarHour: number; quality: Quality; reduced: boolean }) {
  const { scene } = useThree();
  const hemi = useRef<THREE.HemisphereLight>(null);
  const sun = useRef<THREE.DirectionalLight>(null);
  const live = useRef<Live>(presetTarget(time, weather, solarHour));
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
    const target = presetTarget(time, weather, solarHour);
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

/** Медленный облёт камеры, пока включён режим тура. */
function OrbitTour({ active, controlsRef }: { active: boolean; controlsRef: React.RefObject<ComponentRef<typeof CameraControls> | null> }) {
  useFrame((_, delta) => {
    if (!active) return;
    controlsRef.current?.rotate(Math.min(delta, 0.05) * 0.12, 0, false);
  });
  return null;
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

/** Crisp post-processing: MSAA multisampling, subtle ambient occlusion (high), bloom after dusk, gentle vignette, SMAA. */
function Post({ ao, bloom, samples }: { ao: boolean; bloom: number; samples: number }) {
  const vignette = <Vignette offset={0.36} darkness={0.2} />;
  const glow = <Bloom mipmapBlur luminanceThreshold={0.95} luminanceSmoothing={0.2} intensity={bloom} radius={0.55} />;
  const occlusion = <N8AO aoRadius={3.5} distanceFalloff={1.1} intensity={1.3} halfRes quality="performance" />;
  if (ao && bloom > 0)
    return (
      <EffectComposer multisampling={samples} frameBufferType={THREE.HalfFloatType}>
        {occlusion}
        {glow}
        {vignette}
        <SMAA />
      </EffectComposer>
    );
  if (ao)
    return (
      <EffectComposer multisampling={samples} frameBufferType={THREE.HalfFloatType}>
        {occlusion}
        {vignette}
        <SMAA />
      </EffectComposer>
    );
  if (bloom > 0)
    return (
      <EffectComposer multisampling={samples} frameBufferType={THREE.HalfFloatType}>
        {glow}
        {vignette}
        <SMAA />
      </EffectComposer>
    );
  return (
    <EffectComposer multisampling={samples} frameBufferType={THREE.HalfFloatType}>
      {vignette}
      <SMAA />
    </EffectComposer>
  );
}

/* ---------- page ---------- */

/* ---------- HTML-оверлей подписей 3D-сцены без вложенных react-root (вместо drei/Html:
   подписи регистрируются как данные из r3f-дерева, а рендерит их обычный React снаружи Canvas) ---------- */

type LabelSpec = {
  id: string;
  anchor: THREE.Group | null;
  position: THREE.Vector3;
  z: number;
  interactive: boolean;
  kind: "button" | "span";
  text: string;
  className: string;
  style?: CSSProperties;
  onClick?: () => void;
  onEnter?: () => void;
  onLeave?: () => void;
};

const labelStore = {
  specs: new Map<string, LabelSpec>(),
  nodes: new Map<string, HTMLDivElement>(),
  version: 0,
  listeners: new Set<() => void>(),
  emit() {
    labelStore.version += 1;
    labelStore.listeners.forEach((listener) => listener());
  },
  subscribe(listener: () => void) {
    labelStore.listeners.add(listener);
    return () => {
      labelStore.listeners.delete(listener);
    };
  },
  snapshot: () => labelStore.version,
};

/** Подпись/чип в 3D-сцене: невидимая группа в иерархии сцены; OverlayProjector каждый кадр
 *  считывает её мировую позицию напрямую из `anchor` без потери DOM-ссылок при ререндере. */
function TwinHtml({ position, z = 5, interactive = true, kind, text, className, style, onClick, onEnter, onLeave }: Omit<LabelSpec, "id" | "anchor" | "interactive" | "position"> & { interactive?: boolean; position: readonly number[] }) {
  const id = useId();
  const anchor = useRef<THREE.Group>(null);
  const worldPos = useRef(new THREE.Vector3(position[0], position[1], position[2]));

  // Register on mount, clean up ONLY on unmount so `labelStore.nodes` never loses its DOM element ref!
  useEffect(() => {
    return () => {
      labelStore.specs.delete(id);
      labelStore.nodes.delete(id);
      labelStore.emit();
    };
  }, [id]);

  useEffect(() => {
    if (anchor.current) anchor.current.getWorldPosition(worldPos.current);
    const prev = labelStore.specs.get(id);
    const changed = !prev || prev.text !== text || prev.className !== className || prev.z !== z || prev.interactive !== interactive || prev.kind !== kind || prev.style?.background !== style?.background || prev.style?.color !== style?.color;
    labelStore.specs.set(id, {
      id,
      anchor: anchor.current,
      position: worldPos.current,
      z,
      interactive,
      kind,
      text,
      className,
      style,
      onClick,
      onEnter,
      onLeave,
    });
    if (changed) labelStore.emit();
  });

  return <group ref={anchor} position={[position[0], position[1], position[2]]} />;
}

/** Рисует все подписи сцены обычным React-деревом (подписка на стор). */
function OverlayView() {
  useSyncExternalStore(labelStore.subscribe, labelStore.snapshot, labelStore.snapshot);
  const specs = [...labelStore.specs.values()].sort((a, b) => a.z - b.z);
  return (
    <>
      {specs.map((spec) => (
        <div
          key={spec.id}
          ref={(element) => {
            if (element) labelStore.nodes.set(spec.id, element);
            else labelStore.nodes.delete(spec.id);
          }}
          className="absolute left-0 top-0 will-change-transform"
          style={{ zIndex: spec.z, pointerEvents: spec.interactive ? "auto" : "none" }}
        >
          {spec.kind === "button" ? (
            <button type="button" className={spec.className} style={spec.style} onClick={spec.onClick} onPointerEnter={spec.onEnter} onPointerLeave={spec.onLeave}>
              {spec.text}
            </button>
          ) : (
            <span className={spec.className} style={spec.style} onPointerEnter={spec.onEnter} onPointerLeave={spec.onLeave}>
              {spec.text}
            </span>
          )}
        </div>
      ))}
    </>
  );
}

/** Проецирует все подписи оверлея на экран (внутри Canvas). */
function OverlayProjector() {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const vector = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    for (const spec of labelStore.specs.values()) {
      const node = labelStore.nodes.get(spec.id);
      if (!node) continue;
      if (spec.anchor) spec.anchor.getWorldPosition(spec.position);
      vector.copy(spec.position).project(camera);
      node.style.display = vector.z < 1 ? "" : "none";
      node.style.transform = `translate(-50%,-50%) translate(${((vector.x * 0.5 + 0.5) * size.width).toFixed(1)}px,${((-vector.y * 0.5 + 0.5) * size.height).toFixed(1)}px)`;
    }
  });
  return null;
}

const HOME = { position: [195, 138, 232] as const, target: [0, 24, 0] as const };

type ViewpointKey = "overview" | "street" | "courtyard" | "canal" | "plan";

const VIEWPOINTS: { key: ViewpointKey; label: string; position: readonly [number, number, number]; target: readonly [number, number, number] }[] = [
  { key: "overview", label: "Парадный вид", position: HOME.position, target: HOME.target },
  { key: "street", label: "Улица и подиум", position: [0, 18, 128], target: [0, 14, 34] },
  { key: "courtyard", label: "Внутренний двор", position: [-42, 26, 20], target: [8, 4, -2] },
  { key: "canal", label: "Набережная", position: [-110, 68, -210], target: [0, 26, -32] },
  { key: "plan", label: "Генплан сверху", position: [0, 320, 42], target: [0, 0, 0] },
];

function formatHour(h: number) {
  const hours = Math.floor(h);
  const mins = Math.round((h - hours) * 60);
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

export default function Twin3D() {
  const state = useDemo();
  const [time, setTime] = useState<TimeOfDay>("day");
  const [solarHour, setSolarHour] = useState<number>(13.5);
  const [viewpoint, setViewpoint] = useState<ViewpointKey>("overview");
  const [weather, setWeather] = useState<Weather>("clear");
  const [availability, setAvailability] = useState(true);
  const [labels, setLabels] = useState(true);
  const [roomsFilter, setRoomsFilter] = useState<"" | "1" | "2" | "3">("");
  const [statusFilter, setStatusFilter] = useState<"" | UnitStatus>("");
  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [floorView, setFloorView] = useState<{ blockId: string; floor: number } | null>(null);
  const [hoverUnit, setHoverUnit] = useState<string | null>(null);
  const [shopView, setShopView] = useState<string | null>(null);
  const [shopHovered, setShopHovered] = useState<string | null>(null);
  const [hoverShop, setHoverShop] = useState<string | null>(null);
  const [tour, setTour] = useState(false);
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

  // Кинематографичный подлёт камеры к дому при загрузке страницы.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void controls.current?.setLookAt(HOME.position[0], HOME.position[1], HOME.position[2], HOME.target[0], HOME.target[1], HOME.target[2], !reduced);
    }, 150);
    return () => window.clearTimeout(timer);
  }, [reduced]);

  // Режим «Облёт»: камера медленно кружит над комплексом (OrbitTour внутри Canvas).
  function toggleTour() {
    setTour((current) => {
      if (!current) fly(HOME.position, HOME.target);
      return !current;
    });
  }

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
    document.body.style.cursor = hovered || hoverUnit || shopHovered ? "pointer" : "";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hovered, hoverUnit, shopHovered]);

  const scope = useSyncExternalStore(subscribeScope, getScope, () => "");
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
  const apartments = useMemo(() => units.filter((unit) => unit.category !== "commercial"), [units]);
  const shops = useMemo(() => units.filter((unit) => unit.category === "commercial"), [units]);

  const matchesUnit = useMemo(
    () => (unit: Unit) => (!roomsFilter || String(unit.rooms) === roomsFilter) && (!statusFilter || unit.status === statusFilter),
    [roomsFilter, statusFilter],
  );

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

  const selectedBlock = blocks.find((block) => block.id === selected) ?? null;
  const freeIn = (blockId: string) => apartments.filter((unit) => unit.blockId === blockId && unit.status === "available" && matchesUnit(unit)).length;
  const totalIn = (blockId: string) => apartments.filter((unit) => unit.blockId === blockId).length;
  const shopFree = (blockId: string) => shops.filter((unit) => unit.blockId === blockId && unit.status === "available").length;

  function fly(position: readonly [number, number, number], target: readonly [number, number, number]) {
    void controls.current?.setLookAt(position[0], position[1], position[2], target[0], target[1], target[2], !reduced);
  }

  function pickTime(next: TimeOfDay) {
    setTime(next);
    setSolarHour(next === "day" ? 13.5 : next === "evening" ? 18.5 : 21.5);
  }

  function onSolarChange(val: number) {
    setSolarHour(val);
    setTime(val >= 19.5 ? "night" : val >= 17.2 ? "evening" : "day");
  }

  function pickViewpoint(key: ViewpointKey) {
    const vp = VIEWPOINTS.find((item) => item.key === key);
    if (!vp) return;
    setViewpoint(key);
    setSelected(null);
    setFloorView(null);
    setShopView(null);
    setTour(false);
    fly(vp.position, vp.target);
  }

  function selectBlock(id: string) {
    const block = blocks.find((item) => item.id === id);
    if (!block) return;
    setSelected(id);
    setFloorView(null);
    setShopView(null);
    setTour(false);
    const height = PODIUM_H + (block.floors - 2) * FLOOR_H;
    const side = block.z > 0 ? 1 : -1;
    fly([block.x + 52, height * 0.72, block.z + side * 92], [block.x, height * 0.52, block.z]);
  }

  /** Slices the tower at `floor` and points the camera directly into the architectural cutaway plate. */
  function openFloor(blockId: string, floor: number) {
    const block = blocks.find((item) => item.id === blockId);
    if (!block) return;
    const clampedFloor = Math.max(3, Math.min(block.floors, floor));
    setSelected(blockId);
    setShopView(null);
    setHoverUnit(null);
    setFloorView({ blockId, floor: clampedFloor });
    setTour(false);
    const liftY = PODIUM_H + (clampedFloor - 3) * FLOOR_H + 0.18;
    fly([block.x + 14, liftY + 23, block.z + 27], [block.x, liftY + 0.5, block.z]);
  }

  /** Открывает панель торговых витрин блока; камера подлетает к грани подиума. */
  function openShop(blockId: string) {
    const block = blocks.find((item) => item.id === blockId);
    if (!block) return;
    setSelected(blockId);
    setFloorView(null);
    setShopView(blockId);
    setTour(false);
    const dir = block.z > 0 ? 1 : -1;
    fly([block.x + 24, 8, dir * 98], [block.x, 3.5, dir * 44]);
  }

  function reset() {
    setViewpoint("overview");
    setSelected(null);
    setFloorView(null);
    setShopView(null);
    setTour(false);
    fly(HOME.position, HOME.target);
  }

  // Keyboard shortcuts: ↑ / ↓ to step through floors when a floor or block is selected, Esc to step back.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (unitId) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "Escape") {
        if (floorView) {
          setFloorView(null);
          selectBlock(floorView.blockId);
        } else if (shopView) {
          setShopView(null);
          selectBlock(shopView);
        } else if (selected) {
          reset();
        }
      } else if (e.key === "ArrowUp" && floorView) {
        e.preventDefault();
        const blk = blocks.find((b) => b.id === floorView.blockId);
        if (blk && floorView.floor < blk.floors) openFloor(blk.id, floorView.floor + 1);
      } else if (e.key === "ArrowDown" && floorView) {
        e.preventDefault();
        if (floorView.floor > 3) openFloor(floorView.blockId, floorView.floor - 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const floorBlock = floorView ? (blocks.find((block) => block.id === floorView.blockId) ?? null) : null;
  const floorUnits = floorView ? (byFloor.get(`${floorView.blockId}:${floorView.floor}`) ?? []) : [];
  const floorCounts = RANK.map((status) => ({ status, count: floorUnits.filter((unit) => unit.status === status).length }));
  const shopBlock = shopView ? (blocks.find((block) => block.id === shopView) ?? null) : null;
  const shopUnits = shopView ? shops.filter((unit) => unit.blockId === shopView) : [];
  const shopCounts = RANK.map((status) => ({ status, count: shopUnits.filter((unit) => unit.status === status).length }));

  const chip = (active: boolean) =>
    `h-9 border px-2.5 text-[12px] font-medium transition-colors md:h-8 ${
      active ? "border-ink bg-ink text-canvas" : "border-field bg-surface text-ink hover:border-ink hover:bg-subtle"
    }`;

  const totalFree = apartments.filter((u) => u.status === "available").length;
  const totalReserved = apartments.filter((u) => u.status === "reserved").length;
  const totalInstallment = apartments.filter((u) => u.status === "installment").length;
  const totalSold = apartments.filter((u) => u.status === "sold").length;
  const totalShopsFree = shops.filter((u) => u.status === "available").length;

  const sunSideLabel =
    solarHour >= 19.5
      ? "Ночная подсветка фасадов"
      : solarHour < 10.5
        ? "Солнце с востока (парковка)"
        : solarHour < 15.5
          ? "Солнце с юга (ул. Каххорова)"
          : "Солнце с запада (закат)";

  return (
    <div className="space-y-3">
      {/* KPI Ledger Strip (Samad v2 «Проект») */}
      {hasData ? (
        <div className="grid grid-cols-2 gap-px overflow-hidden border border-line bg-line sm:grid-cols-5" style={{ borderRadius: "var(--r-ctl)" }}>
          <div className="bg-surface px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-secondary">Квартир в 6 блоках</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-display text-[22px] font-light leading-7 tracking-[-0.04em] text-ink">{apartments.length}</span>
              <span className="num text-[11px] text-muted">эт. 3–18</span>
            </div>
          </div>
          <div className="bg-surface px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-secondary">
              <span className="inline-block h-2 w-2" style={{ background: TINT.available, borderRadius: 1 }} aria-hidden />
              В продаже
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-display text-[22px] font-light leading-7 tracking-[-0.04em] text-ink">{totalFree}</span>
              <span className="num text-[11px] text-muted">{Math.round((totalFree / Math.max(apartments.length, 1)) * 100)}%</span>
            </div>
          </div>
          <div className="bg-surface px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-secondary">
              <span className="inline-block h-2 w-2" style={{ background: TINT.reserved, borderRadius: 1 }} aria-hidden />
              Бронь · рассрочка
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-display text-[22px] font-light leading-7 tracking-[-0.04em] text-ink">{totalReserved + totalInstallment}</span>
              <span className="num text-[11px] text-muted">
                {totalReserved} / {totalInstallment}
              </span>
            </div>
          </div>
          <div className="bg-surface px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-secondary">
              <span className="inline-block h-2 w-2" style={{ background: TINT.sold, borderRadius: 1 }} aria-hidden />
              Продано
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-display text-[22px] font-light leading-7 tracking-[-0.04em] text-ink">{totalSold}</span>
              <span className="num text-[11px] text-muted">{Math.round((totalSold / Math.max(apartments.length, 1)) * 100)}%</span>
            </div>
          </div>
          <div className="col-span-2 bg-surface px-3.5 py-2.5 sm:col-span-1">
            <div className="text-[11px] font-medium text-secondary">Коммерция · 1 этаж</div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-display text-[22px] font-light leading-7 tracking-[-0.04em] text-ink">{totalShopsFree}</span>
              <span className="num text-[11px] text-muted">своб. из {shops.length}</span>
            </div>
          </div>
        </div>
      ) : null}

      {/* Top Architectural Workbench Bar: Blocks + Filters + Camera Viewpoints + Insolation */}
      <div className="grid gap-2 border border-line bg-surface p-2.5" style={{ borderRadius: "var(--r-ctl)" }}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2">
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Быстрый выбор блока">
            <button type="button" className={chip(!selected)} style={{ borderRadius: "var(--r-ctl)" }} onClick={reset}>
              Весь комплекс
            </button>
            {blocks.map((block) => {
              const active = selected === block.id;
              return (
                <button
                  key={block.id}
                  type="button"
                  className={chip(active)}
                  style={{ borderRadius: "var(--r-ctl)" }}
                  onClick={() => selectBlock(block.id)}
                >
                  <span>Блок {block.letter}</span>
                  <span className={`num ml-1.5 text-[11px] ${active ? "text-canvas/80" : "text-muted"}`}>{freeIn(block.id)}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="flex items-center gap-1" role="group" aria-label="Фильтр по комнатам">
              <span className="mr-0.5 text-[12px] text-secondary">Комнаты:</span>
              {([
                ["", "Все"],
                ["1", "1К"],
                ["2", "2К"],
                ["3", "3К"],
              ] as const).map(([val, label]) => (
                <button
                  key={val || "all"}
                  type="button"
                  className={chip(roomsFilter === val)}
                  style={{ borderRadius: "var(--r-ctl)" }}
                  onClick={() => setRoomsFilter(val)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1" role="group" aria-label="Фильтр по статусу">
              <span className="ml-1 mr-0.5 text-[12px] text-secondary">Статус:</span>
              <button type="button" className={chip(statusFilter === "")} style={{ borderRadius: "var(--r-ctl)" }} onClick={() => setStatusFilter("")}>
                Все
              </button>
              {RANK.map((st) => (
                <button
                  key={st}
                  type="button"
                  className={chip(statusFilter === st)}
                  style={{ borderRadius: "var(--r-ctl)" }}
                  onClick={() => setStatusFilter(statusFilter === st ? "" : st)}
                >
                  <span className="mr-1.5 inline-block h-2 w-2" style={{ background: TINT[st], borderRadius: 1 }} aria-hidden />
                  {STATUS_LABEL[st]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1" role="group" aria-label="Ракурсы камеры">
              <span className="mr-0.5 text-secondary">Ракурс:</span>
              {VIEWPOINTS.map((vp) => (
                <button
                  key={vp.key}
                  type="button"
                  className={chip(!selected && viewpoint === vp.key)}
                  style={{ borderRadius: "var(--r-ctl)" }}
                  onClick={() => pickViewpoint(vp.key)}
                >
                  {vp.label}
                </button>
              ))}
            </div>
            <button type="button" className={chip(tour)} style={{ borderRadius: "var(--r-ctl)" }} aria-pressed={tour} onClick={toggleTour}>
              Облёт 360°
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1" role="group" aria-label="Время суток">
              {(["day", "evening", "night"] as const).map((item) => (
                <button key={item} type="button" className={chip(time === item)} style={{ borderRadius: "var(--r-ctl)" }} aria-pressed={time === item} onClick={() => pickTime(item)}>
                  {item === "day" ? "День" : item === "evening" ? "Вечер" : "Ночь"}
                </button>
              ))}
            </div>
            <label className="flex h-8 items-center gap-2 border border-field bg-canvas px-2.5" style={{ borderRadius: "var(--r-ctl)" }} title="Инсоляция: движение солнца с востока (06:00) через юг (13:00) на запад (19:30)">
              <span className="text-[11px] text-secondary">Инсоляция:</span>
              <input
                type="range"
                min={6}
                max={22}
                step={0.5}
                value={solarHour}
                onChange={(e) => onSolarChange(Number(e.target.value))}
                className="h-1.5 w-20 cursor-pointer accent-ink"
                aria-label="Время инсоляции"
              />
              <span className="num w-10 text-right text-[11px] font-medium text-ink">{formatHour(solarHour)}</span>
            </label>
            <div className="flex items-center gap-1" role="group" aria-label="Погода">
              {(["clear", "rain", "snow"] as const).map((item) => (
                <button key={item} type="button" className={chip(weather === item)} style={{ borderRadius: "var(--r-ctl)" }} aria-pressed={weather === item} onClick={() => setWeather(item)}>
                  {item === "clear" ? "Ясно" : item === "rain" ? "Дождь" : "Снег"}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2.5 px-1">
              <Checkbox checked={availability} onChange={setAvailability} label="Наличие на фасаде" />
              <Checkbox checked={labels} onChange={setLabels} label="Подписи" />
            </div>
            <div className="flex items-center gap-1" role="group" aria-label="Качество">
              <span className="text-secondary">Графика:</span>
              {(["high", "medium", "low"] as const).map((item) => (
                <button key={item} type="button" className={chip(quality === item)} style={{ borderRadius: "var(--r-ctl)" }} aria-pressed={quality === item} onClick={() => setQuality(item)}>
                  {item === "high" ? "Выс." : item === "medium" ? "Сред." : "Баз."}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Main 3D Viewport + Grounded Architectural Inspector */}
      <div className="relative overflow-hidden border border-strong bg-canvas" style={{ borderRadius: "var(--r-ctl)", height: "min(76vh, 780px)", minHeight: 480 }}>
        {/* Top-left Architectural Compass & Insolation HUD */}
        <div className="pointer-events-none absolute left-2.5 top-2.5 z-20 flex items-center gap-2.5 border border-strong bg-surface px-2.5 py-1.5 text-[11px] shadow-[var(--shadow-popover)]" style={{ borderRadius: "var(--r-ctl)" }}>
          <div className="relative flex h-10 w-10 items-center justify-center border border-line bg-canvas text-[11px] font-semibold text-ink" style={{ borderRadius: "var(--r-ctl)" }} aria-hidden>
            <span className="absolute top-0.5 text-[11px] leading-none text-secondary">С</span>
            <span className="absolute bottom-0.5 text-[11px] font-bold leading-none text-ink">Ю</span>
            <span className="absolute left-1 text-[11px] leading-none text-secondary">З</span>
            <span className="absolute right-1 text-[11px] leading-none text-secondary">В</span>
            <span className="h-1.5 w-1.5 bg-ink" style={{ borderRadius: 1 }} />
          </div>
          <div>
            <div className="font-medium text-ink">
              <span className="num">{formatHour(solarHour)}</span> · {sunSideLabel}
            </div>
            <div className="text-[10px] text-secondary">Юг: ул. Каххорова (А–Б–В) · Север: Канал (Г–Д–Е)</div>
          </div>
        </div>

        {!hasData ? (
          <div className="absolute bottom-12 right-3 z-30 max-w-[min(340px,calc(100%-24px))] border border-strong bg-surface p-3 text-[12px] text-secondary shadow-[var(--shadow-popover)]" style={{ borderRadius: "var(--r-ctl)" }} role="status">
            {otherScope ? (
              <>
                <div className="text-ink">В меню выбран другой ЖК — показана архитектурная модель без статусов квартир.</div>
                <Button variant="primary" className="mt-2 w-full" onClick={() => setScope(PARADISE_PROJECT_ID)}>
                  Показать Paradise Hall
                </Button>
              </>
            ) : (
              <div>Данных Paradise Hall нет в этой базе — модель показана без статусов квартир.</div>
            )}
          </div>
        ) : null}

        {/* оверлей подписей 3D-сцены (без вложенных react-root) */}
        <div className="pointer-events-none absolute inset-0 z-[15]">
          <OverlayView />
        </div>

        <Canvas
          shadows="soft"
          dpr={[1, quality === "high" ? 2 : quality === "medium" ? 1.5 : 1]}
          frameloop={visible && !unitId ? "always" : "never"}
          camera={{ position: [280, 195, 340], fov: 38, near: 1, far: 4000 }}
          gl={{ antialias: true, powerPreference: "high-performance", toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 0.98, outputColorSpace: THREE.SRGBColorSpace }}
        >
          <Atmosphere time={time} weather={weather} solarHour={solarHour} quality={quality} reduced={reduced} />
          {time !== "night" && quality !== "low" ? <Clouds opacity={time === "day" ? 0.78 : 0.48} /> : null}
          {quality !== "low" ? <Traffic /> : null}
          {quality === "high" ? <Walkers /> : null}
          {time !== "night" && quality !== "low" ? <Birds /> : null}
          <District quality={quality} />
          <Courtyard quality={quality} />
          <Details blocks={blocks} quality={quality} activeFloor={floorView} />
          <Complex
            blocks={blocks}
            hovered={hovered}
            selected={selected}
            activeFloor={floorView}
            availability={availability}
            byFloor={byFloor}
            matchesUnit={matchesUnit}
            freeIn={freeIn}
            onHover={setHovered}
            onSelect={selectBlock}
            onFloor={openFloor}
            labels={labels}
            shopHovered={shopHovered}
            onShop={openShop}
            onShopHover={setShopHovered}
            shopFree={shopFree}
          />
          {floorBlock && floorView ? (
            <FloorExplorer block={floorBlock} floor={floorView.floor} units={floorUnits} hoverUnit={hoverUnit} onHoverUnit={setHoverUnit} onUnit={(id) => setUnitId(id)} detailed={quality !== "low"} reduced={reduced} />
          ) : null}
          {weather !== "clear" ? <Particles kind={weather} count={quality === "high" ? (weather === "rain" ? 5000 : 3000) : quality === "medium" ? 2500 : 1200} reduced={reduced} /> : null}
          {labels && !floorView ? (
            <>
              {[
                { at: [-25, 6, 6] as const, text: "Детская площадка" },
                { at: [25, 6, -6] as const, text: "Зона отдыха" },
                { at: [105, 6, 0] as const, text: "Парковка" },
                { at: [0, 10.5, 52] as const, text: "Торговый подиум · Маркази Савдо" },
                { at: [0, 4, -132] as const, text: "Набережная и канал" },
              ].map((poi) => (
                <TwinHtml key={poi.text} kind="span" position={poi.at} z={10} interactive={false} text={poi.text} className="pointer-events-none whitespace-nowrap border border-line bg-surface px-2 py-0.5 text-[11px] text-secondary shadow-sm" style={{ borderRadius: "var(--r-ctl)" }} />
              ))}
            </>
          ) : null}
          <CameraControls ref={controls} minDistance={24} maxDistance={560} maxPolarAngle={Math.PI * 0.47} dollyToCursor smoothTime={reduced ? 0 : 0.35} />
          <OrbitTour active={tour} controlsRef={controls} />
          <OverlayProjector />
          <FpsMeter onFps={onFps} />
          {quality !== "low" ? <Post ao={quality === "high"} bloom={time === "day" ? 0 : time === "night" ? 0.52 : 0.28} samples={quality === "high" ? 4 : 2} /> : null}
        </Canvas>

        {/* solid dim over the scene while a unit dialog is open */}
        {unitId ? <div className="absolute inset-0 z-40 bg-scrim" aria-hidden /> : null}

        {/* Bottom-left Legend & Telemetry Strip */}
        <div className="absolute bottom-2.5 left-2.5 z-30 flex max-w-[calc(100%-20px)] flex-wrap items-center gap-x-3.5 gap-y-1 border border-strong bg-surface px-3 py-1.5 text-[11px] text-secondary shadow-[var(--shadow-popover)]" style={{ borderRadius: "var(--r-ctl)" }} aria-label="Легенда">
          {RANK.map((item) => (
            <span key={item} className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5" style={{ background: TINT[item], borderRadius: 1 }} aria-hidden />
              <span className="font-medium text-ink">{STATUS_LABEL[item]}</span>
            </span>
          ))}
          {hasData ? (
            <span className="inline-flex items-center gap-2 border-l border-line pl-3" title="Доля квартир по статусам во всём комплексе">
              <span className="inline-flex h-2.5 w-28 overflow-hidden border border-line" style={{ borderRadius: 1 }} aria-hidden>
                {RANK.map((item) => (
                  <span key={item} style={{ width: `${(apartments.filter((unit) => unit.status === item).length / Math.max(apartments.length, 1)) * 100}%`, background: TINT[item] }} />
                ))}
              </span>
              <span className="num text-muted">
                свободно {totalFree} из {apartments.length}
              </span>
            </span>
          ) : null}
          {fps ? <span className="num border-l border-line pl-2.5 text-muted">{fps} fps</span> : null}
        </div>

        {/* Right Inspector Panel: Commercial / Floor Plan / Block Floor Matrix */}
        {shopView && shopBlock ? (
          <aside className="absolute right-2.5 top-2.5 z-30 flex max-h-[calc(100%-20px)] w-[min(320px,calc(100%-20px))] flex-col overflow-y-auto border border-strong bg-surface p-3 text-[12px] shadow-[var(--shadow-popover)]" style={{ borderRadius: "var(--r-ctl)" }} aria-label="Коммерческие помещения">
            <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
              <div>
                <div className="font-display text-[15px] font-normal tracking-[-0.02em] text-ink">{shopBlock.name} · Коммерция</div>
                <div className="text-[11px] text-secondary">Торговый подиум · 1 этаж</div>
              </div>
              <button
                type="button"
                className={chip(false)}
                style={{ borderRadius: "var(--r-ctl)" }}
                onClick={() => {
                  setShopView(null);
                  selectBlock(shopView);
                }}
              >
                К этажам
              </button>
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              <Badge tone="neutral">
                всего <span className="num ml-1">{shopUnits.length}</span>
              </Badge>
              {shopCounts.map(({ status, count }) =>
                count > 0 ? (
                  <Badge key={status} tone={status}>
                    {STATUS_LABEL[status]} <span className="num ml-1">{count}</span>
                  </Badge>
                ) : null,
              )}
            </div>
            <ShopPlanPreview unit={shopUnits.find((unit) => unit.id === hoverShop) ?? null} />
            <div className="mt-2.5 grid grid-cols-1 gap-1.5">
              {shopUnits.map((unit) => {
                const paint = UNIT_PAINT[unit.status];
                return (
                  <button
                    key={unit.id}
                    type="button"
                    onClick={() => setUnitId(unit.id)}
                    onPointerEnter={() => setHoverShop(unit.id)}
                    onPointerLeave={() => setHoverShop(null)}
                    className="flex items-center justify-between border px-2.5 py-2 text-left transition-colors hover:border-ink"
                    style={{
                      borderRadius: "var(--r-ctl)",
                      backgroundColor: paint.background,
                      backgroundImage: unit.status === "reserved" ? RESERVED_HATCH : undefined,
                      borderColor: paint.border,
                      color: paint.color,
                    }}
                  >
                    <div>
                      <div className="num text-[13px] font-semibold text-ink">Витрина {unit.unitNumber}</div>
                      <div className="num text-[11px] text-secondary">
                        {formatArea(unit.areaSqm)} · {unitTotal(unit) > 0 ? formatMoney(unitTotal(unit), unit.currency) : "1 этаж"}
                      </div>
                    </div>
                    <Badge tone={unit.status}>{STATUS_LABEL[unit.status]}</Badge>
                  </button>
                );
              })}
            </div>
          </aside>
        ) : floorView && floorBlock ? (
          <aside className="absolute right-2.5 top-2.5 z-30 flex max-h-[calc(100%-20px)] w-[min(344px,calc(100%-20px))] flex-col overflow-y-auto border border-strong bg-surface p-3 text-[12px] shadow-[var(--shadow-popover)]" style={{ borderRadius: "var(--r-ctl)" }} aria-label="План этажа">
            <div className="flex items-center justify-between gap-2 border-b border-line pb-2">
              <div>
                <div className="font-display text-[15px] font-normal tracking-[-0.02em] text-ink">
                  {floorBlock.name} · Срез <span className="num">{floorView.floor}</span> эт.
                </div>
                <div className="text-[11px] text-secondary">Стрелки ↑↓ — смена этажа · Клик — карточка</div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  className={chip(false)}
                  style={{ borderRadius: "var(--r-ctl)" }}
                  disabled={floorView.floor <= 3}
                  onClick={() => openFloor(floorView.blockId, floorView.floor - 1)}
                  aria-label="Этаж ниже"
                  title="Этаж ниже (↓)"
                >
                  ↓
                </button>
                <button
                  type="button"
                  className={chip(false)}
                  style={{ borderRadius: "var(--r-ctl)" }}
                  disabled={floorView.floor >= floorBlock.floors}
                  onClick={() => openFloor(floorView.blockId, floorView.floor + 1)}
                  aria-label="Этаж выше"
                  title="Этаж выше (↑)"
                >
                  ↑
                </button>
                <button
                  type="button"
                  className={chip(false)}
                  style={{ borderRadius: "var(--r-ctl)" }}
                  onClick={() => {
                    setFloorView(null);
                    selectBlock(floorView.blockId);
                  }}
                >
                  Все этажи
                </button>
              </div>
            </div>

            {/* Quick horizontal floor switcher */}
            <div className="mt-2 flex flex-wrap gap-1 border-b border-line pb-2" role="group" aria-label="Этажи блока">
              {Array.from({ length: floorBlock.floors - 2 }, (_, idx) => {
                const fl = idx + 3;
                const active = fl === floorView.floor;
                return (
                  <button
                    key={fl}
                    type="button"
                    onClick={() => openFloor(floorBlock.id, fl)}
                    className={`num h-7 min-w-7 border px-1.5 text-[11px] font-medium transition-colors ${
                      active ? "border-ink bg-ink text-canvas" : "border-line bg-canvas text-ink hover:border-field"
                    }`}
                    style={{ borderRadius: "var(--r-ctl)" }}
                  >
                    {fl}
                  </button>
                );
              })}
            </div>

            <div className="mt-2 flex flex-wrap gap-1">
              <Badge tone="neutral">
                всего <span className="num ml-1">{floorUnits.length}</span>
              </Badge>
              {floorCounts.map(({ status, count }) =>
                count > 0 ? (
                  <Badge key={status} tone={status}>
                    {STATUS_LABEL[status]} <span className="num ml-1">{count}</span>
                  </Badge>
                ) : null,
              )}
            </div>

            <PlanPreview unit={floorUnits.find((unit) => unit.id === hoverUnit) ?? null} />

            {[1, 2].map((entrance) => {
              const list = floorUnits.filter((unit) => unit.entrance === entrance).sort((a, b) => a.unitNumber.localeCompare(b.unitNumber, "ru", { numeric: true }));
              if (!list.length) return null;
              return (
                <div key={entrance} className="mt-2.5">
                  <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-secondary">
                    <span>Подъезд {entrance}</span>
                    <span className="num text-muted">своб. {list.filter((u) => u.status === "available").length} из {list.length}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {list.map((unit) => {
                      const paint = UNIT_PAINT[unit.status];
                      const fit = matchesUnit(unit);
                      return (
                        <button
                          key={unit.id}
                          type="button"
                          onClick={() => setUnitId(unit.id)}
                          onPointerEnter={() => setHoverUnit(unit.id)}
                          onPointerLeave={() => setHoverUnit(null)}
                          className={`border px-2 py-1.5 text-left transition-opacity hover:border-ink ${fit ? "" : "opacity-40"}`}
                          style={{
                            borderRadius: "var(--r-ctl)",
                            backgroundColor: paint.background,
                            backgroundImage: unit.status === "reserved" ? RESERVED_HATCH : undefined,
                            borderColor: hoverUnit === unit.id ? "var(--c-ink)" : paint.border,
                            color: paint.color,
                          }}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="num text-[13px] font-semibold text-ink">кв. {unit.unitNumber}</span>
                            <span className="num text-[11px] font-medium">{unit.rooms}К</span>
                          </div>
                          <div className="num mt-0.5 flex items-center justify-between text-[11px] text-secondary">
                            <span>{formatArea(unit.areaSqm)}</span>
                            {unitTotal(unit) > 0 ? <span className="font-medium text-ink">{formatMoney(unitTotal(unit), unit.currency)}</span> : null}
                          </div>
                          <div className="mt-0.5 text-[10px] font-medium">{STATUS_LABEL[unit.status]}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </aside>
        ) : selectedBlock ? (
          <aside className="absolute right-2.5 top-2.5 z-30 flex max-h-[calc(100%-20px)] w-[min(320px,calc(100%-20px))] flex-col overflow-y-auto border border-strong bg-surface p-3 text-[12px] shadow-[var(--shadow-popover)]" style={{ borderRadius: "var(--r-ctl)" }} aria-label="Выбранный блок">
            <div className="flex items-start justify-between gap-2 border-b border-line pb-2">
              <div>
                <div className="font-display text-[16px] font-normal tracking-[-0.02em] text-ink">{selectedBlock.name}</div>
                <div className="num mt-0.5 text-[11px] text-secondary">
                  {selectedBlock.floors} этажей · 2 подъезда · свободно {freeIn(selectedBlock.id)} из {totalIn(selectedBlock.id)}
                </div>
              </div>
              <button type="button" className={chip(false)} style={{ borderRadius: "var(--r-ctl)" }} onClick={reset}>
                Закрыть
              </button>
            </div>

            <div className="mt-2 flex items-center justify-between border border-line bg-canvas px-2.5 py-2" style={{ borderRadius: "var(--r-ctl)" }}>
              <div>
                <div className="text-[12px] font-medium text-ink">Торговый подиум · 1 этаж</div>
                <div className="num text-[11px] text-secondary">Свободно витрин: {shopFree(selectedBlock.id)}</div>
              </div>
              <button type="button" className={chip(false)} style={{ borderRadius: "var(--r-ctl)" }} onClick={() => openShop(selectedBlock.id)}>
                Открыть
              </button>
            </div>

            <div className="mt-2.5 mb-1 flex items-center justify-between text-[11px] font-medium text-secondary">
              <span>Выберите этаж для 3D-среза (3–{selectedBlock.floors})</span>
              <span>Квартиры</span>
            </div>
            <div className="grid gap-1 overflow-y-auto pr-0.5">
              {Array.from({ length: selectedBlock.floors - 2 }, (_, idx) => {
                const floor = selectedBlock.floors - idx;
                const list = byFloor.get(`${selectedBlock.id}:${floor}`) ?? [];
                const free = list.filter((u) => u.status === "available" && matchesUnit(u)).length;
                return (
                  <button
                    key={floor}
                    type="button"
                    onClick={() => openFloor(selectedBlock.id, floor)}
                    className="flex h-8 items-center justify-between border border-line bg-canvas px-2.5 text-left transition-colors hover:border-ink hover:bg-subtle"
                    style={{ borderRadius: "var(--r-ctl)" }}
                  >
                    <span className="num text-[12px] font-medium text-ink">{floor} этаж</span>
                    <span className="flex items-center gap-2">
                      <span className="flex gap-0.5" aria-hidden>
                        {list.map((u) => (
                          <span
                            key={u.id}
                            className="inline-block h-3 w-2"
                            style={{
                              background: TINT[u.status],
                              opacity: matchesUnit(u) ? 0.9 : 0.2,
                              borderRadius: 1,
                            }}
                          />
                        ))}
                      </span>
                      <span className="num w-14 text-right text-[11px] text-secondary">своб. {free}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>
        ) : null}
      </div>

      <p className="text-[12px] text-muted">
        Архитектура комплекса по материалам застройщика (г. Душанбе, ул. Каххорова, 133): белые вертикальные пилоны, терракотовые пояса, угловые порталы кровли с солнечными панелями и двухэтажный торговый подиум «Маркази Савдо». Управление: левая кнопка мыши — вращение, правая — панорама, колесо — масштаб, клавиши ↑/↓ — поэтажный 3D-срез башни.
      </p>

      <UnitDialog unitId={unitId} present={false} onClose={() => setUnitId(null)} />
    </div>
  );
}
