// Prueba del reconocedor de órdenes directas.  USO: node src/probar-ordenes.mjs
import { ordenDirecta } from "./ordenes.mjs";

const ahora = new Date(2026, 11, 9, 21, 0); // 9 dic 2026, 9:00 p. m.
const casos = [
  ["Jarvis, crea una alarma a las 6:30", { tipo: "alarma", hora: 6, minuto: 30 }],
  ["ponme una alarma a las seis y media de la mañana para el gimnasio", { tipo: "alarma", hora: 6, minuto: 30, etiqueta: "Gimnasio" }],
  ["Pon una alarma a las 3 de la tarde", { tipo: "alarma", hora: 15, minuto: 0 }],
  ["despiértame a las 5 y cuarto", { tipo: "alarma", hora: 5, minuto: 15 }],
  ["alarma a las 7:45 p. m.", { tipo: "alarma", hora: 19, minuto: 45 }],
  ["pon una alarma en 20 minutos", { tipo: "alarma", hora: 21, minuto: 20 }],
  ["Jarvis pon un temporizador de 5 minutos", { tipo: "temporizador", segundos: 300 }],
  ["temporizador de media hora", { tipo: "temporizador", segundos: 1800 }],
  ["pon un temporizador de una hora y 10 minutos", { tipo: "temporizador", segundos: 4200 }],
  ["enciende la linterna", { tipo: "linterna", encender: true }],
  ["Jarvis apaga la linterna por favor", { tipo: "linterna", encender: false }],
  ["sube el volumen al 80", { tipo: "volumen", nivel: 80 }],
  ["pon el volumen al máximo", { tipo: "volumen", nivel: 100 }],
  ["sube el volumen", { tipo: "volumen", cambio: "subir" }],
  ["bájale volumen", { tipo: "volumen", cambio: "bajar" }],
  ["abre Instagram", { tipo: "abrir_app", app: "Instagram" }],
  ["Jarvis, abre la app de YouTube", { tipo: "abrir_app", app: "YouTube" }],
  ["llama a mi mamá", { tipo: "llamar", contacto: "mamá" }],
  ["Llámale a Juan Pérez", { tipo: "llamar", contacto: "Juan Pérez" }],
  ["escríbele a Juan por WhatsApp que ya voy", { tipo: "whatsapp", contacto: "Juan", mensaje: "Ya voy" }],
  ["Jarvis, dile a mi mamá que llego tarde hoy", { tipo: "whatsapp", contacto: "mamá", mensaje: "Llego tarde hoy" }],
  ["mándale un mensaje a Carlos que mañana nos vemos a las 3", { tipo: "whatsapp", contacto: "Carlos", mensaje: "Mañana nos vemos a las 3" }],
  ["envíale un WhatsApp a Laura diciéndole que ya está listo el video", { tipo: "whatsapp", contacto: "Laura", mensaje: "Ya está listo el video" }],
  ["¿qué hora es?", null],
  ["dame ideas para un reel de Total Day", null],
  ["cuéntame un chiste", null],
];

let bien = 0;
for (const [frase, esperado] of casos) {
  const r = ordenDirecta(frase, ahora);
  const a = r?.accion ?? null;
  const ok = esperado === null ? a === null : a && Object.entries(esperado).every(([k, v]) => a[k] === v);
  if (ok) bien++;
  console.log(`${ok ? "✔" : "✖"} ${frase}\n    → ${JSON.stringify(a)}${r ? `  «${r.texto}»` : ""}`);
}
console.log(`\n${bien}/${casos.length} correctas`);
process.exit(bien === casos.length ? 0 : 1);
