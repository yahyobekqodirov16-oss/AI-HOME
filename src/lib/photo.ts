/** Largest side of a photo sent to the server. */
const MAX_SIDE = 1280;

/** Makes a photo small on the phone. The new picture also carries no place or camera data. */
export async function smallPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => {
      throw new Error('Rasm ochilmadi, boshqasini tanlang');
    });
    for (const [side, quality] of [
      [MAX_SIDE, 0.82],
      [1024, 0.7],
      [800, 0.6],
    ] as const) {
      const k = Math.min(1, side / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * k));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * k));
      const draw = canvas.getContext('2d');
      if (!draw) break;
      draw.fillStyle = '#ffffff';
      draw.fillRect(0, 0, canvas.width, canvas.height);
      draw.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/jpeg', quality);
      if (data.length < 1_200_000) return data;
    }
    throw new Error('Rasm juda katta, boshqasini tanlang');
  } finally {
    URL.revokeObjectURL(url);
  }
}
