// Custom LUT color-grading parsers. Turns a user-dropped .cube file or a horizontal-strip PNG
// LUT into a flat RGBA8 payload ready for a WebGL2 3D texture. Pure (no GL); render.js uploads
// the {size,data} into a sampler3D and copy.frag samples it after tonemap. The two supported
// inputs cover the common cases: .cube is the de-facto color-grade exchange format, and the PNG
// strip (width = height², one size×size tile per blue slice) is the simplest unambiguous image LUT.

/**
 * Parse an Adobe/Resolve .cube 3D LUT into an RGBA8 volume.
 * @param {string} text - raw .cube file contents
 * @returns {{ size: number, data: Uint8Array }} size N and N*N*N*4 bytes, texel order R(x) fastest
 */
export function parseCube(text) {
  let size = 0;
  const vals = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line[0] === '#') continue;
    const up = line.toUpperCase();
    if (up.startsWith('LUT_3D_SIZE')) { size = parseInt(line.split(/\s+/)[1], 10); continue; }
    if (up.startsWith('LUT_1D_SIZE')) throw new Error('1D LUTs are not supported (need a 3D .cube)');
    if (up.startsWith('TITLE') || up.startsWith('DOMAIN_') || up.startsWith('LUT_')) continue;
    const p = line.split(/\s+/);
    if (p.length >= 3) {
      const r = parseFloat(p[0]), g = parseFloat(p[1]), b = parseFloat(p[2]);
      if (!isNaN(r) && !isNaN(g) && !isNaN(b)) vals.push(r, g, b);
    }
  }
  if (!size || size < 2) throw new Error('missing or invalid LUT_3D_SIZE');
  const count = size * size * size;
  if (vals.length < count * 3) throw new Error('LUT has ' + Math.floor(vals.length / 3) + ' entries, expected ' + count);
  // .cube writes red fastest, then green, then blue — the same texel order a 3D texture expects
  // (x=R fastest, y=G, z=B slowest), so the values copy straight across.
  const data = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) {
    data[i * 4] = clamp255(vals[i * 3]);
    data[i * 4 + 1] = clamp255(vals[i * 3 + 1]);
    data[i * 4 + 2] = clamp255(vals[i * 3 + 2]);
    data[i * 4 + 3] = 255;
  }
  return { size, data };
}

/**
 * Parse a horizontal-strip PNG LUT (width = height², one size×size tile per blue slice; within a
 * tile x=R, y=G, tile index=B) into an RGBA8 volume.
 * @param {HTMLImageElement} img - a fully-loaded image
 * @returns {{ size: number, data: Uint8Array }}
 */
export function parsePngLut(img) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const size = h;
  if (!size || w !== size * size) throw new Error('expected a LUT strip (width = height²), got ' + w + '×' + h);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d'); if (!cx) throw new Error('no 2d canvas context for LUT');
  cx.drawImage(img, 0, 0);
  const px = cx.getImageData(0, 0, w, h).data;
  const data = new Uint8Array(size * size * size * 4);
  for (let z = 0; z < size; z++) for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const si = (y * w + (z * size + x)) * 4;
    const di = (x + y * size + z * size * size) * 4;
    data[di] = px[si]; data[di + 1] = px[si + 1]; data[di + 2] = px[si + 2]; data[di + 3] = 255;
  }
  return { size, data };
}

/**
 * Load a user-picked LUT file (.cube text or an image) into an RGBA8 volume.
 * @param {File} file
 * @returns {Promise<{ size: number, data: Uint8Array }>}
 */
export function loadLutFile(file) {
  if ((file.name || '').toLowerCase().endsWith('.cube')) return file.text().then(parseCube);
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { try { res(parsePngLut(img)); } catch (e) { rej(e); } finally { URL.revokeObjectURL(url); } };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('could not load LUT image')); };
    img.src = url;
  });
}

function clamp255(x) { return Math.max(0, Math.min(255, Math.round(x * 255))); }
