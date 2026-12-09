/*
Genera los iconos PNG de la app (public/icon-192.png y public/icon-512.png), sin dependencias.
USO: node src/generar-iconos.mjs
Dibuja el mismo núcleo del icono SVG: fondo oscuro, anillos cian y centro brillante.
*/
import fs from "node:fs";
import zlib from "node:zlib";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PUBLICO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
const FONDO = [5, 8, 13];
const CIAN = [56, 214, 255];

// CRC32 para los bloques PNG
const TABLA = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = TABLA[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const bloque = (tipo, datos) => {
  const t = Buffer.from(tipo);
  const largo = Buffer.alloc(4);
  largo.writeUInt32BE(datos.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([t, datos])));
  return Buffer.concat([largo, t, datos, crc]);
};

// Intensidad (0..1) de un anillo con borde suave
const anillo = (d, radio, grosor) => Math.max(0, Math.min(1, grosor / 2 + 0.75 - Math.abs(d - radio)));

function dibujar(tam) {
  const e = tam / 512; // escala respecto al diseño de 512 px
  const filas = [];
  for (let y = 0; y < tam; y++) {
    const fila = Buffer.alloc(1 + tam * 3); // byte de filtro 0 + RGB
    for (let x = 0; x < tam; x++) {
      const dx = x + 0.5 - tam / 2;
      const dy = y + 0.5 - tam / 2;
      const d = Math.hypot(dx, dy) / e;
      const ang = (Math.atan2(dy, dx) + Math.PI) / (2 * Math.PI); // 0..1
      let a = 0;
      a = Math.max(a, anillo(d, 170, 10) * (Math.floor(ang * 40) % 2 ? 0 : 0.5)); // anillo exterior punteado
      a = Math.max(a, anillo(d, 125, 6) * 0.75);
      a = Math.max(a, anillo(d, 85, 16) * (ang * 4 % 1 < 0.9 ? 1 : 0)); // anillo segmentado
      a = Math.max(a, Math.max(0, Math.min(1, 42.75 - d))); // centro
      a = Math.max(a, Math.max(0, 0.35 * (1 - (d - 42) / 30)) * (d > 42 ? 1 : 0)); // brillo del centro
      for (let c = 0; c < 3; c++) fila[1 + x * 3 + c] = Math.round(FONDO[c] + (CIAN[c] - FONDO[c]) * a);
    }
    filas.push(fila);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(tam, 0);
  ihdr.writeUInt32BE(tam, 4);
  ihdr[8] = 8; // bits por canal
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    bloque("IHDR", ihdr),
    bloque("IDAT", zlib.deflateSync(Buffer.concat(filas), { level: 9 })),
    bloque("IEND", Buffer.alloc(0)),
  ]);
}

for (const tam of [192, 512]) {
  const destino = path.join(PUBLICO, `icon-${tam}.png`);
  fs.writeFileSync(destino, dibujar(tam));
  console.log("Creado:", destino);
}
