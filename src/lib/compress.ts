/** Shrinks a phone photo to at most 1280 px JPEG before upload, so it is small and has no hidden metadata. */
export async function compress(file: File, max = 1280, quality = 0.8): Promise<Blob> {
  if (file.size > 20_000_000) throw new Error("big");
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bmp.width * k));
  c.height = Math.max(1, Math.round(bmp.height * k));
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("x"))), "image/jpeg", quality));
}
