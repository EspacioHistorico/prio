// Generador puro TypeScript de código QR (ECC Level L, Byte mode, v1..v6) en SVG — 0 dependencias externas.

const VERSION_CAPACITY_L = [0, 17, 32, 53, 78, 106, 134];
const EC_CODEWORDS_L = [0, 7, 10, 15, 20, 26, 18];
const BLOCKS_L = [0, 1, 1, 1, 1, 1, 2];
const ALIGNMENT_POS: number[][] = [
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function polyMul(p: number[], q: number[]): number[] {
  const res = new Array<number>(p.length + q.length - 1).fill(0);
  for (let i = 0; i < p.length; i++) {
    for (let j = 0; j < q.length; j++) {
      res[i + j] ^= gfMul(p[i], q[j]);
    }
  }
  return res;
}

function rsGenerator(degree: number): number[] {
  let g = [1];
  for (let i = 0; i < degree; i++) {
    g = polyMul(g, [1, GF_EXP[i]]);
  }
  return g;
}

function rsRemainder(data: number[], ecLen: number): number[] {
  const gen = rsGenerator(ecLen);
  const rem = [...data, ...new Array<number>(ecLen).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const coef = rem[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        rem[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return rem.slice(data.length);
}

function pickVersion(byteLen: number): number {
  for (let v = 1; v <= 6; v++) {
    if (byteLen <= VERSION_CAPACITY_L[v]) return v;
  }
  throw new Error('QR payload demasiado largo.');
}

function encodeBits(text: string, version: number): number[] {
  const bytes = Array.from(Buffer.from(text, 'utf8'));
  const totalDataCodewords =
    version === 1 ? 19 :
    version === 2 ? 34 :
    version === 3 ? 55 :
    version === 4 ? 80 :
    version === 5 ? 108 : 136;

  const bits: number[] = [];
  const push = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };

  push(0b0100, 4); // byte mode
  push(bytes.length, 8);
  for (const b of bytes) push(b, 8);
  push(0, Math.min(4, totalDataCodewords * 8 - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let cw = 0;
    for (let j = 0; j < 8; j++) cw = (cw << 1) | bits[i + j];
    codewords.push(cw);
  }
  let padToggle = 0;
  while (codewords.length < totalDataCodewords) {
    codewords.push(padToggle % 2 === 0 ? 0xec : 0x11);
    padToggle++;
  }

  const numBlocks = BLOCKS_L[version];
  const ecPerBlock = EC_CODEWORDS_L[version];
  const blockSize = Math.floor(totalDataCodewords / numBlocks);
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  for (let b = 0; b < numBlocks; b++) {
    const slice = codewords.slice(b * blockSize, (b + 1) * blockSize);
    dataBlocks.push(slice);
    ecBlocks.push(rsRemainder(slice, ecPerBlock));
  }

  const interleaved: number[] = [];
  for (let i = 0; i < blockSize; i++) {
    for (let b = 0; b < numBlocks; b++) interleaved.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (let b = 0; b < numBlocks; b++) interleaved.push(ecBlocks[b][i]);
  }

  const outBits: number[] = [];
  for (const cw of interleaved) {
    for (let i = 7; i >= 0; i--) outBits.push((cw >>> i) & 1);
  }
  return outBits;
}

function buildMatrix(version: number, bits: number[]): boolean[][] {
  const size = version * 4 + 17;
  const mat: (boolean | null)[][] = Array.from({ length: size }, () =>
    new Array<boolean | null>(size).fill(null)
  );
  const isFunc: boolean[][] = Array.from({ length: size }, () =>
    new Array<boolean>(size).fill(false)
  );

  const setModule = (r: number, c: number, val: boolean, func = true) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    mat[r][c] = val;
    if (func) isFunc[r][c] = true;
  };

  const drawFinder = (tr: number, tc: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const val =
          inOuter &&
          (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        setModule(tr + r, tc + c, val);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns
  const align = ALIGNMENT_POS[version];
  for (const r of align) {
    for (const c of align) {
      if (isFunc[r][c]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const val = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
          setModule(r + dr, c + dc, val);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (!isFunc[6][i]) setModule(6, i, i % 2 === 0);
    if (!isFunc[i][6]) setModule(i, 6, i % 2 === 0);
  }

  // Dark module
  setModule(size - 8, 8, true);

  // Reserve format info
  for (let i = 0; i < 9; i++) {
    if (!isFunc[8][i]) setModule(8, i, false);
    if (!isFunc[i][8]) setModule(i, 8, false);
  }
  for (let i = 0; i < 8; i++) {
    setModule(8, size - 1 - i, false);
    if (i < 7) setModule(size - 1 - i, 8, false);
  }

  // Place data bits with mask 0 ((r + c) % 2 === 0)
  let bitIdx = 0;
  let upward = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let i = 0; i < size; i++) {
      const r = upward ? size - 1 - i : i;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (isFunc[r][c]) continue;
        const bit = bitIdx < bits.length ? bits[bitIdx++] === 1 : false;
        mat[r][c] = (r + c) % 2 === 0 ? !bit : bit;
      }
    }
    upward = !upward;
  }

  // Format info for ECC Level L (01) + Mask 0 (000) => 0b111011111000100
  const fmt = 0b111011111000100;
  const fBit = (i: number) => ((fmt >>> i) & 1) === 1;
  const coords1: [number, number][] = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  for (let i = 0; i < 15; i++) mat[coords1[i][0]][coords1[i][1]] = fBit(14 - i);

  for (let i = 0; i < 7; i++) mat[size - 1 - i][8] = fBit(i);
  for (let i = 0; i < 8; i++) mat[8][size - 8 + i] = fBit(7 + i);

  return mat.map((row) => row.map((v) => Boolean(v)));
}

export function generateQrSvg(text: string, pixelSize = 196): string {
  const byteLen = Buffer.byteLength(text, 'utf8');
  const version = pickVersion(byteLen);
  const bits = encodeBits(text, version);
  const mat = buildMatrix(version, bits);
  const quiet = 3;
  const dim = mat.length + quiet * 2;
  const rects: string[] = [];
  for (let r = 0; r < mat.length; r++) {
    for (let c = 0; c < mat.length; c++) {
      if (mat[r][c]) {
        rects.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1"/>`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${pixelSize}" height="${pixelSize}" shape-rendering="crispEdges"><rect width="${dim}" height="${dim}" fill="#FFFFFF"/><g fill="#06090F">${rects.join('')}</g></svg>`;
}
