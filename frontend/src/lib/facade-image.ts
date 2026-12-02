const MAX_SIDE = 3200;
const MAX_DATA_URL = 2_900_000;
const ATTEMPTS = [
  { side: MAX_SIDE, quality: 0.86 },
  { side: MAX_SIDE, quality: 0.76 },
  { side: 2560, quality: 0.84 },
  { side: 2560, quality: 0.72 },
  { side: 1920, quality: 0.8 },
  { side: 1600, quality: 0.78 },
];

export type PreparedFacade = { dataUrl: string; width: number; height: number; bytes: number };

function loadImage(file: File): Promise<{ image: HTMLImageElement; revoke: () => void }> {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.decoding = "async";
  return new Promise((resolve, reject) => {
    image.onload = () => resolve({ image, revoke: () => URL.revokeObjectURL(url) });
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("decode failed"));
    };
    image.src = url;
  });
}

function draw(image: HTMLImageElement, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas unavailable");
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, width, height);
  return canvas;
}

function encode(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality));
}

function readDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => (typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("read failed")));
    reader.onerror = () => reject(new Error("read failed"));
    reader.readAsDataURL(blob);
  });
}

/** Resizes and re-encodes a facade photo so a 10-25 MB camera file becomes a fast WebP upload. */
export async function prepareFacadeImage(file: File): Promise<PreparedFacade | { error: string }> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    return { error: "Нужен файл webp, png или jpeg" };
  }
  const { image, revoke } = await loadImage(file).catch(() => ({ image: null, revoke: () => {} }));
  if (!image) return { error: "Не удалось прочитать изображение" };
  try {
    if (!image.naturalWidth || !image.naturalHeight) return { error: "Не удалось прочитать изображение" };
    const longest = Math.max(image.naturalWidth, image.naturalHeight);
    for (const attempt of ATTEMPTS) {
      const scale = Math.min(1, attempt.side / longest);
      const width = Math.max(1, Math.round(image.naturalWidth * scale));
      const height = Math.max(1, Math.round(image.naturalHeight * scale));
      const blob = await encode(draw(image, width, height), attempt.quality);
      if (!blob) return { error: "Браузер не смог подготовить изображение" };
      const dataUrl = await readDataUrl(blob);
      if (dataUrl.length <= MAX_DATA_URL) return { dataUrl, width, height, bytes: blob.size };
    }
    return { error: "Не удалось ужать рендер до 3 МБ. Попробуйте изображение меньшего разрешения." };
  } catch {
    return { error: "Не удалось подготовить изображение" };
  } finally {
    revoke();
  }
}
