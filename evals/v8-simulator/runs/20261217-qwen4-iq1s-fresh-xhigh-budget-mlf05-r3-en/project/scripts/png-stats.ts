import * as fs from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';

/** Minimal PNG decoder for 8-bit RGBA (color type 6), non-interlaced. */
function decodePng(data: Buffer): { width: number; height: number; rgba: Uint8ClampedArray } {
  let pos = 8; // skip signature
  let width = 0, height = 0, bitDepth = 8, colorType = 6;
  let idatData = new Uint8Array(0);

  while (pos < data.length) {
    const length = data.readUInt32BE(pos);
    const type = data.slice(pos + 4, pos + 8).toString('ascii');
    const chunkData = data.slice(pos + 8, pos + 8 + length);
    pos += 8 + length + 4; // crc

    if (type === 'IHDR') {
      width = chunkData.readUInt32BE(0);
      height = chunkData.readUInt32BE(4);
      bitDepth = chunkData[8];
      colorType = chunkData[9];
    } else if (type === 'IDAT') {
      idatData = Buffer.concat([idatData, chunkData]);
    } else if (type === 'IEND') {
      break;
    }
  }

  // Decompress
  const inflated = zlib.inflateSync(idatData);

  // Unfilter scanlines (filter types: 0=None,1=Up,2=Average,3=Paeth)
  const bytesPerRow = width * 4; // RGBA
  const raw = new Uint8ClampedArray(width * height * 4);
  let src = 0;
  for (let y = 0; y < height; y++) {
    const filter = inflated[src];
    src++;
    const row = inflated.slice(src, src + bytesPerRow);
    src += bytesPerRow;

    const prevRow = y > 0 ? raw.slice((y - 1) * bytesPerRow, y * bytesPerRow) : new Uint8ClampedArray(bytesPerRow).fill(0);

    for (let x = 0; x < bytesPerRow; x++) {
      const a = prevRow[x];
      const b = row[x];
      let pred: number;
      switch (filter) {
        case 0: pred = b; break;
        case 1: pred = b + a; break;
        case 2: pred = b + ((a + b) >> 1); break;
        case 3: {
          const c = x >= 4 ? prevRow[x - 4] : 0;
          const paethPredictor = (p: number, pb: number, pc: number): number => {
            const pa = Math.abs(p - pb);
            const pbc = Math.abs(pb - pc);
            const pcab = Math.abs(p - pb + pc);
            if (pa <= pbc) return p;
            if (pbc <= pcab) return pb;
            return pc;
          };
          pred = b + paethPredictor(a, c, 0);
          break;
        }
        default: pred = b;
      }
      raw[y * bytesPerRow + x] = ((pred % 256) + 256) % 256;
    }
  }

  return { width, height, rgba: raw };
}

function analyze(filePath: string): void {
  const data = fs.readFileSync(filePath);
  const { width, height, rgba } = decodePng(data);

  // Compute statistics
  let sumR = 0, sumG = 0, sumB = 0;
  let minR = 255, maxR = 0, minG = 255, maxG = 0, minB = 255, maxB = 0;
  const n = width * height;

  for (let i = 0; i < n; i++) {
    const off = i * 4;
    sumR += rgba[off];
    sumG += rgba[off + 1];
    sumB += rgba[off + 2];
    minR = Math.min(minR, rgba[off]);
    maxR = Math.max(maxR, rgba[off]);
    minG = Math.min(minG, rgba[off + 1]);
    maxG = Math.max(maxG, rgba[off + 1]);
    minB = Math.min(minB, rgba[off + 2]);
    maxB = Math.max(maxB, rgba[off + 2]);
  }

  const meanR = sumR / n, meanG = sumG / n, meanB = sumB / n;
  const brightness = (meanR + meanG + meanB) / 3;

  // Count "black" pixels (all channels < 10)
  let blackCount = 0;
  for (let i = 0; i < n; i++) {
    const off = i * 4;
    if (rgba[off] < 10 && rgba[off + 1] < 10 && rgba[off + 2] < 10) blackCount++;
  }

  console.log(`\n=== ${filePath.split('\\').pop()} ===`);
  console.log(`Dimensions: ${width}x${height}`);
  console.log(`Mean RGB: (${meanR.toFixed(1)}, ${meanG.toFixed(1)}, ${meanB.toFixed(1)})`);
  console.log(`Brightness: ${brightness.toFixed(1)}/255`);
  console.log(`Min/Max R: ${minR}/${maxR}, G: ${minG}/${maxG}, B: ${minB}/${maxB}`);
  console.log(`Black pixels: ${blackCount} (${((blackCount / n) * 100).toFixed(1)}%)`);

  if (brightness < 20) {
    console.log('  ⚠️ WARNING: Image is very dark (possible black screen)');
  } else if (brightness > 240) {
    console.log('  ⚠️ WARNING: Image is very bright (possible white screen)');
  } else {
    console.log('  ✅ Image has reasonable brightness/content');
  }
}

const dir = 'screenshots';
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.png'));
files.forEach((f) => analyze(path.join(dir, f)));