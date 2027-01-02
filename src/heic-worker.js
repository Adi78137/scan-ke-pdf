// Web Worker decoder HEIC/HEIF memakai libheif (WASM) supaya UI tidak membeku saat foto besar diubah.
import libheifFactory from 'libheif-js/libheif-wasm/libheif-bundle.mjs';

let libPromise = null;
const loadLib = () => (libPromise ??= libheifFactory());

self.onmessage = async (event) => {
  const { id, buffer } = event.data;
  let heif = null;
  let decoder = null;
  let images = null;
  try {
    heif = await loadLib();
    decoder = new heif.HeifDecoder();
    images = decoder.decode(new Uint8Array(buffer));
    if (!images.length) throw new Error('HEIF image not found');
    // Daftar mengikuti urutan file; tile grid yang tidak ditandai tersembunyi bisa muncul duluan.
    const image = images.find((img) => img.is_primary()) || images[0];
    const width = image.get_width();
    const height = image.get_height();
    const pixels = new Uint8ClampedArray(width * height * 4);
    for (let i = 3; i < pixels.length; i += 4) pixels[i] = 255;
    const data = await new Promise((resolve, reject) => {
      image.display({ data: pixels, width, height }, (out) => (out ? resolve(out) : reject(new Error('HEIF processing error'))));
    });
    const bitmap = await createImageBitmap(new ImageData(data.data, data.width, data.height));
    self.postMessage({ id, bitmap }, [bitmap]);
  } catch (err) {
    self.postMessage({ id, error: err && err.message ? err.message : String(err) });
  } finally {
    if (images) for (const image of images) image.free?.();
    if (decoder && decoder.decoder && heif) heif.heif_context_free(decoder.decoder);
  }
};
