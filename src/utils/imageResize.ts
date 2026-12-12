export interface ResizedImageResult {
  dataUrl: string;
  base64: string;
  mimeType: string;
}

const MAX_DIMENSION = 1024;
const JPEG_QUALITY = 0.85;

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(err);
    };
    img.src = objectUrl;
  });
}

export async function resizeImageTo1024(file: File): Promise<ResizedImageResult> {
  let width = 0;
  let height = 0;
  let drawSource: CanvasImageSource;
  let bitmap: ImageBitmap | null = null;

  if (typeof createImageBitmap === 'function') {
    try {
      bitmap = await createImageBitmap(file);
      width = bitmap.width;
      height = bitmap.height;
      drawSource = bitmap;
    } catch {
      const img = await loadImageElement(file);
      width = img.naturalWidth || img.width;
      height = img.naturalHeight || img.height;
      drawSource = img;
    }
  } else {
    const img = await loadImageElement(file);
    width = img.naturalWidth || img.width;
    height = img.naturalHeight || img.height;
    drawSource = img;
  }

  let targetWidth = width;
  let targetHeight = height;

  if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
    if (width >= height) {
      targetWidth = MAX_DIMENSION;
      targetHeight = Math.max(1, Math.round((height / width) * MAX_DIMENSION));
    } else {
      targetHeight = MAX_DIMENSION;
      targetWidth = Math.max(1, Math.round((width / height) * MAX_DIMENSION));
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    if (bitmap) bitmap.close();
    throw new Error('Browser tidak mendukung pemrosesan gambar kanvas.');
  }

  // Fill white background in case PNG/WebP has transparency
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetWidth, targetHeight);
  ctx.drawImage(drawSource, 0, 0, targetWidth, targetHeight);

  if (bitmap) {
    bitmap.close();
  }

  const mimeType = 'image/jpeg';
  const dataUrl = canvas.toDataURL(mimeType, JPEG_QUALITY);
  const base64 = dataUrl.split(',')[1] || '';

  return { dataUrl, base64, mimeType };
}
