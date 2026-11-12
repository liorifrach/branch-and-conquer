// A minimal PNG writer and reader for the baker's own sheets: 8-bit RGBA,
// no row filtering. Writing the files here keeps their bytes independent of
// the browser's encoder.
import { crc32, deflateSync, inflateSync } from "node:zlib";

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function chunk(type, body) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length, 0);
  head.write(type, 4, "latin1");
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), body])), 0);
  return Buffer.concat([head, body, tail]);
}

/** Encodes straight RGBA bytes (top row first) as a PNG file. */
export function encodePng(width, height, rgba) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8 bits, RGBA, no interlace
  const row = width * 4,
    raw = Buffer.alloc((row + 1) * height);
  for (let y = 0; y < height; y++)
    Buffer.from(rgba.buffer, rgba.byteOffset + y * row, row).copy(
      raw,
      y * (row + 1) + 1,
    );
  return Buffer.concat([
    SIGNATURE,
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** Decodes a PNG written by encodePng back to { width, height, rgba }. */
export function decodePng(file) {
  if (!file.subarray(0, 8).equals(SIGNATURE)) throw new Error("not a PNG");
  let width = 0,
    height = 0;
  const data = [];
  for (let at = 8; at < file.length;) {
    const length = file.readUInt32BE(at),
      type = file.toString("latin1", at + 4, at + 8),
      body = file.subarray(at + 8, at + 8 + length);
    if (type === "IHDR") {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      if (body[8] !== 8 || body[9] !== 6 || body[12] !== 0)
        throw new Error("not an 8-bit RGBA PNG written by the baker");
    } else if (type === "IDAT") data.push(body);
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(data)),
    row = width * 4,
    rgba = Buffer.alloc(row * height);
  for (let y = 0; y < height; y++) {
    if (raw[y * (row + 1)] !== 0)
      throw new Error("PNG rows are filtered; it was not written by the baker");
    raw.copy(rgba, y * row, y * (row + 1) + 1, (y + 1) * (row + 1));
  }
  return { width, height, rgba };
}
