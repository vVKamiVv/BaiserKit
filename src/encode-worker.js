// Turns a picture into PNG, JPEG or WebP bytes for blobOf in lib.js.
onmessage = async ({ data: { id, bitmap, type, quality } }) => {
  try {
    const c = new OffscreenCanvas(bitmap.width, bitmap.height);
    c.getContext('bitmaprenderer').transferFromImageBitmap(bitmap);
    postMessage({ id, blob: await c.convertToBlob({ type, quality }) });
  } catch { postMessage({ id }); }
};
