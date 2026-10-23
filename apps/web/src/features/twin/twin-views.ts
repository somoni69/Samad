/** Views of the clickable facade. Images live in public/twin-private (gitignored: developer renders, not ours to publish). */
export type Point = [number, number];

/** A contour in percent of the image. With exactly 4 points (top-left, top-right, bottom-right, bottom-left) floors and flats are cut from it. */
export interface TwinShape {
  id: string;
  blockId: string;
  points: Point[];
  floorFrom: number;
  floorTo: number;
}

export interface TwinView {
  id: string;
  label: string;
  src: string;
  width: number;
  height: number;
  shapes: TwinShape[];
}

const q = (id: string, blockId: string, points: Point[], floorFrom = 3, floorTo = 17): TwinShape => ({ id, blockId, points, floorFrom, floorTo });

/** Rough first pass by eye. Real mapping is refined in the editor and saved per view. */
export const TWIN_VIEWS: TwinView[] = [
  {
    id: "aerial",
    label: "Сверху",
    src: "/twin-private/aerial.jpg",
    width: 1080,
    height: 1350,
    shapes: [
      q("aer-a", "blk-ph-a", [[17, 51], [33.5, 50], [33, 67], [18.5, 67.5]]),
      q("aer-b", "blk-ph-b", [[34.5, 51.5], [52.5, 51], [52, 70], [35, 69.5]]),
      q("aer-v", "blk-ph-v", [[53.5, 53], [74.5, 52.5], [74, 71.5], [54, 72]]),
      q("aer-g", "blk-ph-g", [[63, 44], [73.5, 44.5], [74.5, 52], [62, 51]], 10, 18),
      q("aer-d", "blk-ph-d", [[75, 44], [92, 45], [91.5, 64], [75.5, 66]], 3, 18),
      q("aer-e", "blk-ph-e", [[93, 45], [100, 44], [100, 61], [92.5, 63]], 3, 18),
    ],
  },
  {
    id: "night",
    label: "Фасад ночью",
    src: "/twin-private/night.jpg",
    width: 1152,
    height: 2048,
    shapes: [
      q("ngt-b", "blk-ph-b", [[36, 20.5], [86, 22.5], [86.5, 50], [35.5, 49.5]]),
      q("ngt-a", "blk-ph-a", [[0, 32], [33, 34], [33, 52], [0, 52]]),
    ],
  },
  {
    id: "dusk",
    label: "Фасад вечером",
    src: "/twin-private/dusk.jpg",
    width: 1080,
    height: 1920,
    shapes: [
      q("dsk-a", "blk-ph-a", [[2.5, 23], [43, 29], [43, 46.5], [2.5, 48]]),
      q("dsk-b", "blk-ph-b", [[44, 24], [86, 30], [86, 46], [44, 46.5]]),
      q("dsk-v", "blk-ph-v", [[87.5, 30], [100, 28], [100, 51], [87.5, 51]]),
    ],
  },
  {
    id: "side",
    label: "Боковой фасад",
    src: "/twin-private/side.jpg",
    width: 1080,
    height: 1920,
    shapes: [
      q("sd-v", "blk-ph-v", [[31, 26], [86, 27], [86, 66], [30, 66]]),
      q("sd-g", "blk-ph-g", [[0, 30.5], [27, 32.5], [27, 67], [0, 67]], 3, 18),
      q("sd-d", "blk-ph-d", [[87, 23], [100, 19], [100, 66], [87, 66]], 3, 18),
    ],
  },
];
