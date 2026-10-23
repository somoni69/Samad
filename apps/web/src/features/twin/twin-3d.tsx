"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { CameraControls, Html } from "@react-three/drei";
import * as THREE from "three";
import { PARADISE_PROJECT_ID, formatArea, type Unit, type UnitStatus } from "@wedom/shared";
import { Button, Modal, STATUS_LABEL } from "@wedom/ui";
import { UnitDialog } from "@/features/sales/unit-dialog";
import { useDemo } from "@/lib/use-demo";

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

const SKY: Record<TimeOfDay, { bg: string; sun: string; sunI: number; hemiSky: string; hemiGround: string; hemiI: number; sunPos: [number, number, number]; windows: number; lamps: number }> = {
  day: { bg: "#dfe8f2", sun: "#ffffff", sunI: 2.6, hemiSky: "#eef4fb", hemiGround: "#b9b1a4", hemiI: 1.1, sunPos: [160, 260, 120], windows: 0, lamps: 0 },
  evening: { bg: "#e8c6a4", sun: "#ffb27a", sunI: 1.6, hemiSky: "#f3d7bd", hemiGround: "#6f6257", hemiI: 0.7, sunPos: [-260, 70, 120], windows: 0.55, lamps: 0.8 },
  night: { bg: "#0f1a2b", sun: "#8fa6d8", sunI: 0.35, hemiSky: "#2a3a5a", hemiGround: "#101418", hemiI: 0.35, sunPos: [-120, 220, -160], windows: 1.25, lamps: 1.6 },
};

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

/** One tile = 4 bays (12 m) x 1 floor: windows, balcony slab and a bronze fin. */
function facadeTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#f1ede6";
  g.fillRect(0, 0, 256, 64);
  for (let bay = 0; bay < 4; bay += 1) {
    const x = bay * 64;
    g.fillStyle = "#56697c";
    g.fillRect(x + 9, 10, 46, 40);
    g.fillStyle = "#7d90a3";
    g.fillRect(x + 9, 10, 46, 6);
    g.fillStyle = "#e2ddd3";
    g.fillRect(x + 31, 10, 2, 40);
    g.fillStyle = "#d6cfc3";
    g.fillRect(x + 4, 50, 56, 6);
    g.fillStyle = "#c9c2b6";
    g.fillRect(x + 4, 44, 56, 2);
  }
  g.fillStyle = "#8a6a4f";
  g.fillRect(126, 0, 6, 64);
  g.fillStyle = "#e6e0d6";
  g.fillRect(0, 60, 256, 4);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** 8 bays x 8 floors of randomly lit windows for evening and night. */
function windowGlowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#000000";
  g.fillRect(0, 0, 512, 512);
  const random = rng(11);
  for (let row = 0; row < 8; row += 1) {
    for (let bay = 0; bay < 8; bay += 1) {
      if (random() < 0.42) continue;
      const warm = random();
      g.fillStyle = warm < 0.7 ? "#ffd59a" : warm < 0.9 ? "#ffe9c4" : "#cfe2ff";
      g.fillRect(bay * 64 + 9, row * 64 + 10, 46, 40);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.repeat.set(0.5, 0.125);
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
  return <instancedMesh ref={ref} args={[geometry, material, matrices.length]} castShadow={cast} receiveShadow={receive} />;
}

const m4 = (x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, ry = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(sx, sy, sz));

/* ---------- district ---------- */

function District({ time, quality }: { time: TimeOfDay; quality: "high" | "low" }) {
  const assets = useMemo(() => {
    const random = rng(42);
    const unit = new THREE.BoxGeometry(1, 1, 1);
    // Neighbour buildings around, away from the canal and the streets.
    const neighbours: THREE.Matrix4[] = [];
    const neighbourColors: THREE.Color[] = [];
    const palette = ["#e9e5de", "#ddd8cf", "#e4e8ec", "#d7d2c9", "#eae2d6"];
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
          neighbours.push(m4(x + 17 + (random() - 0.5) * 6, h / 2, z + 17 + (random() - 0.5) * 6, w, h, d));
          neighbourColors.push(new THREE.Color(palette[Math.floor(random() * palette.length)]));
        }
      }
    }
    // Lane markings on the main street (z = 68) and the side street (x = -100).
    const dashes: THREE.Matrix4[] = [];
    for (let x = -300; x < 300; x += 9) dashes.push(m4(x, 0.06, 68, 4, 0.02, 0.25));
    for (let z = -100; z < 300; z += 9) dashes.push(m4(-100, 0.06, z, 0.25, 0.02, 4));
    // Parking spots east of the complex and cars on them.
    const stripes: THREE.Matrix4[] = [];
    const cars: THREE.Matrix4[] = [];
    const cabins: THREE.Matrix4[] = [];
    const carColors: THREE.Color[] = [];
    const carPalette = ["#f4f4f2", "#1f2933", "#9aa5b1", "#2b5ed3", "#7a1f1f", "#c8ccd0"];
    for (let row = 0; row < 2; row += 1) {
      for (let slot = 0; slot < 14; slot += 1) {
        const x = 94 + row * 22;
        const z = -40 + slot * 6;
        stripes.push(m4(x, 0.06, z - 3, 10, 0.02, 0.18));
        if (random() < 0.6) {
          cars.push(m4(x, 0.75, z, 4.4, 1.1, 1.9));
          cabins.push(m4(x + 0.3, 1.6, z, 2.4, 0.7, 1.7));
          carColors.push(new THREE.Color(carPalette[Math.floor(random() * carPalette.length)]));
        }
      }
    }
    for (let i = 0; i < 10; i += 1) {
      const x = -260 + i * 52 + random() * 10;
      const z = i % 2 ? 64.5 : 71.5;
      cars.push(m4(x, 0.75, z, 4.4, 1.1, 1.9));
      cabins.push(m4(x + 0.3, 1.6, z, 2.4, 0.7, 1.7));
      carColors.push(new THREE.Color(carPalette[Math.floor(random() * carPalette.length)]));
    }
    // Trees: courtyard and street rows.
    const trunks: THREE.Matrix4[] = [];
    const crowns: THREE.Matrix4[] = [];
    const crownColors: THREE.Color[] = [];
    const greens = ["#6f9a5b", "#5e8a4f", "#7fa865", "#6a9157"];
    const tree = (x: number, z: number, s: number) => {
      trunks.push(m4(x, 1.6 * s, z, 0.5 * s, 3.2 * s, 0.5 * s));
      crowns.push(m4(x, 4.6 * s, z, 2.6 * s, 2.8 * s, 2.6 * s, random() * 3));
      crownColors.push(new THREE.Color(greens[Math.floor(random() * greens.length)]));
    };
    const courtyardTrees = quality === "high" ? 34 : 18;
    for (let i = 0; i < courtyardTrees; i += 1) {
      const x = -46 + random() * 92;
      const z = -21 + random() * 42;
      if (Math.abs(x + 25) < 11 && Math.abs(z - 6) < 9) continue;
      if (Math.abs(x - 25) < 11 && Math.abs(z + 6) < 9) continue;
      if (Math.abs(x) < 3 || Math.abs(z) < 3) continue;
      tree(x, z, 0.8 + random() * 0.5);
    }
    for (let x = -290; x < 290; x += quality === "high" ? 14 : 24) {
      tree(x, 59, 0.9);
      tree(x + 7, 78, 0.9);
    }
    for (let z = -95; z < 290; z += quality === "high" ? 14 : 24) tree(-110, z, 0.9);
    // Street lights.
    const poles: THREE.Matrix4[] = [];
    const heads: THREE.Matrix4[] = [];
    for (let x = -290; x < 290; x += 26) {
      poles.push(m4(x, 3.5, 61, 0.25, 7, 0.25));
      heads.push(m4(x, 7.1, 61.8, 0.9, 0.3, 1.8));
    }
    for (let z = -90; z < 290; z += 26) {
      poles.push(m4(-92, 3.5, z, 0.25, 7, 0.25));
      heads.push(m4(-92.8, 7.1, z, 1.8, 0.3, 0.9));
    }
    for (const [x, z] of [[-30, -15], [30, 15], [-30, 15], [30, -15], [0, 20], [0, -20]]) {
      poles.push(m4(x, 2, z, 0.18, 4, 0.18));
      heads.push(m4(x, 4.1, z, 0.6, 0.3, 0.6));
    }
    const trunkGeometry = new THREE.CylinderGeometry(0.5, 0.5, 1, 6);
    const crownGeometry = new THREE.IcosahedronGeometry(1, 0);
    return { unit, neighbours, neighbourColors, dashes, stripes, cars, cabins, carColors, trunks, crowns, crownColors, poles, heads, trunkGeometry, crownGeometry };
  }, [quality]);

  const materials = useMemo(
    () => ({
      neighbour: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.9 }),
      paint: new THREE.MeshBasicMaterial({ color: "#f5f3ee" }),
      car: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.4, metalness: 0.3 }),
      cabin: new THREE.MeshStandardMaterial({ color: "#26313c", roughness: 0.2, metalness: 0.4 }),
      trunk: new THREE.MeshStandardMaterial({ color: "#7a5a42", roughness: 1 }),
      crown: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.95, flatShading: true }),
      pole: new THREE.MeshStandardMaterial({ color: "#5b6470", roughness: 0.6, metalness: 0.4 }),
      head: new THREE.MeshStandardMaterial({ color: "#d9dde2", emissive: "#ffd9a0", emissiveIntensity: 0 }),
    }),
    [],
  );

  useEffect(() => {
    materials.head.emissiveIntensity = SKY[time].lamps * 2;
  }, [time, materials]);

  return (
    <group>
      {/* ground, streets, sidewalks, canal */}
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[900, 900]} />
        <meshStandardMaterial color="#d9d6cc" roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, 68]} receiveShadow>
        <planeGeometry args={[620, 16]} />
        <meshStandardMaterial color="#4a4f57" roughness={0.9} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[-100, 0.03, 100]} receiveShadow>
        <planeGeometry args={[14, 400]} />
        <meshStandardMaterial color="#4a4f57" roughness={0.9} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 58]} receiveShadow>
        <planeGeometry args={[620, 4]} />
        <meshStandardMaterial color="#ebe7df" roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]} receiveShadow>
        <planeGeometry args={[164, 114]} />
        <meshStandardMaterial color="#e7e3da" roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[105, 0.025, 0]} receiveShadow>
        <planeGeometry args={[42, 92]} />
        <meshStandardMaterial color="#5a5f66" roughness={0.9} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.04, -132]}>
        <planeGeometry args={[900, 38]} />
        <meshStandardMaterial color={time === "night" ? "#22344a" : "#6d93b0"} roughness={0.15} metalness={0.2} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, -110]} receiveShadow>
        <planeGeometry args={[900, 6]} />
        <meshStandardMaterial color="#cfc8bb" roughness={1} />
      </mesh>
      <Instanced geometry={assets.unit} material={materials.neighbour} matrices={assets.neighbours} colors={assets.neighbourColors} receive />
      <Instanced geometry={assets.unit} material={materials.paint} matrices={assets.dashes} cast={false} />
      <Instanced geometry={assets.unit} material={materials.paint} matrices={assets.stripes} cast={false} />
      <Instanced geometry={assets.unit} material={materials.car} matrices={assets.cars} colors={assets.carColors} />
      <Instanced geometry={assets.unit} material={materials.cabin} matrices={assets.cabins} />
      <Instanced geometry={assets.trunkGeometry} material={materials.trunk} matrices={assets.trunks} />
      <Instanced geometry={assets.crownGeometry} material={materials.crown} matrices={assets.crowns} colors={assets.crownColors} />
      <Instanced geometry={assets.unit} material={materials.pole} matrices={assets.poles} />
      <Instanced geometry={assets.unit} material={materials.head} matrices={assets.heads} cast={false} />
    </group>
  );
}

/* ---------- courtyard: paths, playground, rest zone ---------- */

function Courtyard() {
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.05, 0]} receiveShadow>
        <planeGeometry args={[102, 52]} />
        <meshStandardMaterial color="#a9bf8f" roughness={1} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.07, 0]} receiveShadow>
        <planeGeometry args={[102, 4]} />
        <meshStandardMaterial color="#e9e4da" />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.07, 0]} receiveShadow>
        <planeGeometry args={[4, 52]} />
        <meshStandardMaterial color="#e9e4da" />
      </mesh>
      {/* playground */}
      <group position={[-25, 0, 6]}>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.08, 0]} receiveShadow>
          <planeGeometry args={[18, 14]} />
          <meshStandardMaterial color="#c98f6a" roughness={1} />
        </mesh>
        <mesh position={[-4, 1.5, -2]} castShadow>
          <boxGeometry args={[3, 3, 3]} />
          <meshStandardMaterial color="#2b5ed3" />
        </mesh>
        <mesh position={[-1.2, 1.2, -2]} rotation-z={-0.6} castShadow>
          <boxGeometry args={[4.5, 0.25, 1.2]} />
          <meshStandardMaterial color="#e3b341" />
        </mesh>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[4 + side * 2.2, 1.4, 3]} castShadow>
            <cylinderGeometry args={[0.12, 0.12, 2.8, 6]} />
            <meshStandardMaterial color="#5b6470" />
          </mesh>
        ))}
        <mesh position={[4, 2.8, 3]} rotation-z={Math.PI / 2} castShadow>
          <cylinderGeometry args={[0.12, 0.12, 4.6, 6]} />
          <meshStandardMaterial color="#5b6470" />
        </mesh>
        <mesh position={[4, 0.15, -3]} receiveShadow>
          <boxGeometry args={[4, 0.3, 4]} />
          <meshStandardMaterial color="#e8d5a8" />
        </mesh>
      </group>
      {/* rest zone: pergola, benches, pond */}
      <group position={[25, 0, -6]}>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.08, 0]} receiveShadow>
          <planeGeometry args={[18, 14]} />
          <meshStandardMaterial color="#d8cfbf" />
        </mesh>
        {[-3, 3].flatMap((x) => [-2.5, 2.5].map((z) => [x, z] as const)).map(([x, z]) => (
          <mesh key={`${x}${z}`} position={[x, 1.4, z]} castShadow>
            <boxGeometry args={[0.3, 2.8, 0.3]} />
            <meshStandardMaterial color="#8a6a4f" />
          </mesh>
        ))}
        <mesh position={[0, 2.9, 0]} castShadow>
          <boxGeometry args={[7, 0.2, 6]} />
          <meshStandardMaterial color="#8a6a4f" />
        </mesh>
        {[-5, 5].map((z) => (
          <mesh key={z} position={[0, 0.45, z]} castShadow>
            <boxGeometry args={[4, 0.3, 0.8]} />
            <meshStandardMaterial color="#b08a66" />
          </mesh>
        ))}
        <mesh rotation-x={-Math.PI / 2} position={[6, 0.1, 0]}>
          <circleGeometry args={[2.6, 24]} />
          <meshStandardMaterial color="#7fa3bf" roughness={0.1} />
        </mesh>
      </group>
    </group>
  );
}

/* ---------- complex: podium + towers + floors ---------- */

type BlockInfo = { id: string; name: string; floors: number; x: number; z: number; letter: string };

function Complex({
  blocks,
  time,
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
  time: TimeOfDay;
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
    const wall = new THREE.MeshStandardMaterial({ map: facadeTexture(), emissive: new THREE.Color("#ffffff"), emissiveMap: windowGlowTexture(), emissiveIntensity: 0, roughness: 0.75 });
    const roof = new THREE.MeshStandardMaterial({ color: "#cfcac1", roughness: 1 });
    return { wall, roof, materials: [wall, wall, roof, roof, wall, wall] };
  }, []);
  const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: "#405a70", roughness: 0.15, metalness: 0.3, emissive: new THREE.Color("#ffcf8f"), emissiveIntensity: 0 }), []);

  useEffect(() => {
    shared.wall.emissiveIntensity = SKY[time].windows;
    glass.emissiveIntensity = SKY[time].windows * 0.6;
  }, [time, shared, glass]);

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
          <mesh position={[0, 5.7, 0]} castShadow receiveShadow>
            <boxGeometry args={[w, 2.6, d]} />
            <meshStandardMaterial color="#ece7de" roughness={0.9} />
          </mesh>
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
            <mesh position={[0, height + 1.5, 0]} castShadow>
              <boxGeometry args={[TOWER_W - 8, 3, TOWER_D - 6]} />
              <meshStandardMaterial color="#e3ded5" />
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

function Atmosphere({ time, weather, quality }: { time: TimeOfDay; weather: Weather; quality: "high" | "low" }) {
  const { scene } = useThree();
  const sky = SKY[time];
  const background = useMemo(() => {
    const color = new THREE.Color(sky.bg);
    if (weather !== "clear") color.lerp(new THREE.Color(time === "night" ? "#1d2533" : "#b9c0c8"), 0.45);
    return color;
  }, [sky.bg, weather, time]);
  useEffect(() => {
    scene.background = background;
    scene.fog = new THREE.Fog(background, weather === "clear" ? 320 : 120, weather === "clear" ? 1100 : 560);
  }, [scene, background, weather]);
  const dim = weather === "clear" ? 1 : 0.55;
  return (
    <>
      <hemisphereLight args={[sky.hemiSky, sky.hemiGround, sky.hemiI]} />
      <directionalLight
        position={sky.sunPos}
        color={sky.sun}
        intensity={sky.sunI * dim}
        castShadow
        shadow-mapSize-width={quality === "high" ? 2048 : 1024}
        shadow-mapSize-height={quality === "high" ? 2048 : 1024}
        shadow-camera-left={-170}
        shadow-camera-right={170}
        shadow-camera-top={170}
        shadow-camera-bottom={-170}
        shadow-camera-near={10}
        shadow-camera-far={700}
        shadow-bias={-0.0004}
        shadow-normalBias={0.6}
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
  const [quality, setQuality] = useState<"high" | "low">("high");
  const [reduced, setReduced] = useState(false);
  const controls = useRef<ComponentRef<typeof CameraControls>>(null);

  useEffect(() => {
    const small = window.matchMedia("(max-width: 768px), (pointer: coarse)");
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    setQuality(small.matches ? "low" : "high");
    setReduced(motion.matches);
    const onVisibility = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  useEffect(() => {
    document.body.style.cursor = hovered ? "pointer" : "";
    return () => {
      document.body.style.cursor = "";
    };
  }, [hovered]);

  const blocks = useMemo<BlockInfo[]>(
    () =>
      state.blocks
        .filter((block) => block.projectId === PARADISE_PROJECT_ID && PLACES[block.id])
        .map((block) => ({ id: block.id, name: block.name, floors: block.floors, ...PLACES[block.id] })),
    [state.blocks],
  );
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
        {blocks.length === 0 ? (
          <p className="grid h-full place-items-center p-6 text-center text-[13px] text-secondary">Проект Paradise Hall не найден в данных или скрыт выбором ЖК в меню.</p>
        ) : (
          <Canvas
            shadows="soft"
            dpr={[1, quality === "high" ? 1.75 : 1.25]}
            frameloop={visible ? "always" : "never"}
            camera={{ position: [...HOME.position], fov: 40, near: 1, far: 2000 }}
            gl={{ antialias: quality === "high", powerPreference: "high-performance" }}
          >
            <Atmosphere time={time} weather={weather} quality={quality} />
            <District time={time} quality={quality} />
            <Courtyard />
            <Complex
              blocks={blocks}
              time={time}
              hovered={hovered}
              selected={selected}
              availability={availability}
              floorStatus={floorStatus}
              onHover={setHovered}
              onSelect={selectBlock}
              onFloor={(blockId, floor) => setPick({ blockId, floor })}
              labels={labels}
            />
            {weather !== "clear" ? <Particles kind={weather} count={quality === "high" ? (weather === "rain" ? 5000 : 3000) : 1500} reduced={reduced} /> : null}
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
            <FpsMeter onFps={setFps} />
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
        </div>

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
        <p className="mb-2 text-[12px] text-muted">Статусы и номера - пример для прототипа. Цена договорная.</p>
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
