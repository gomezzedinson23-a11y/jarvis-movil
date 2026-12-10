/*
ÓRDENES DIRECTAS — reconoce las órdenes comunes del celular sin preguntarle a la IA.
Así "pon una alarma a las 6:30" se cumple siempre (y al instante), aunque el modelo gratuito falle.
Si la frase no encaja con ningún patrón devuelve null y la conversación sigue con la IA.

USO:  import { ordenDirecta } from "./ordenes.mjs";
      ordenDirecta("Jarvis, enciende la linterna")  →  { texto: "Linterna encendida.", accion: {...} }
PRUEBA: node src/probar-ordenes.mjs
*/

// Minúsculas y sin tildes, carácter por carácter: misma longitud que el original (para recortar nombres y mensajes del original)
const normal = (s) => [...s].map((c) => (c.length === 1 ? c.toLowerCase().normalize("NFD")[0] : c)).join("");

const NUMEROS = {
  un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
  once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, veinte: 20, veinticinco: 25, treinta: 30, cuarenta: 40,
  "cuarenta y cinco": 45, cincuenta: 50, sesenta: 60, noventa: 90, cien: 100,
};
const RE_NUM = new RegExp(`\\b(${Object.keys(NUMEROS).sort((a, b) => b.length - a.length).join("|")})\\b`, "g");
const conDigitos = (n) => n.replace(RE_NUM, (p) => String(NUMEROS[p]));

const mayuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const limpiarFinal = (s) => s.replace(/[\s,.!?¡¿]*(por favor|porfa|gracias)?[\s,.!?]*$/i, "").trim();
const sinMi = (s) => s.replace(/^(mi|mis|a mi)\s+/i, "");

// "Jarvis, por favor, ¿puedes …?" → "…"
const PREFIJOS = [
  /^[\s¡¿,.]*(oye|hey|ok|okay|hola)?[\s,]*jarvis[\s,.:!]*/,
  /^(por favor|porfa)[\s,]+/,
  /^(puedes|podrias|me puedes|me podrias|quiero que|necesito que|me haces el favor de|hazme el favor de)\s+/,
];

function recortarInicio(o, n) {
  let cambio = true;
  while (cambio) {
    cambio = false;
    for (const re of PREFIJOS) {
      const m = n.match(re);
      if (m && m[0].length) {
        o = o.slice(m[0].length);
        n = n.slice(m[0].length);
        cambio = true;
      }
    }
  }
  return [o.trim(), n.trim()];
}

// ---------- Duraciones y horas ----------
function duracionSegundos(n) {
  const t = conDigitos(n).replace(/\bhora y media\b/g, "90 minutos").replace(/\bmedia hora\b/g, "30 minutos").replace(/\bun minuto\b/g, "1 minuto");
  let total = 0;
  for (const m of t.matchAll(/(\d+)\s*(horas?|h\b|minutos?|mins?\b|segundos?|segs?\b)/g)) {
    const v = Number(m[1]);
    total += m[2].startsWith("h") ? v * 3600 : m[2].startsWith("m") ? v * 60 : v;
  }
  return total;
}

function horaDe(n, ahora = new Date()) {
  const t = conDigitos(n);
  // Relativa: "en 20 minutos", "dentro de una hora"
  if (/\b(en|dentro de)\s+\d+\s*(horas?|minutos?)/.test(t) || /\b(en|dentro de)\s+(media hora|hora y media)/.test(n)) {
    const s = duracionSegundos(t.replace(/^.*?\b(en|dentro de)\s+/, ""));
    if (s > 0) {
      const d = new Date(ahora.getTime() + s * 1000);
      return { hora: d.getHours(), minuto: d.getMinutes(), resto: "" };
    }
  }
  const m = t.match(
    /(?:\b(?:a|para)\s+las?\s+|\ba\s+la\s+)?\b(\d{1,2})(?:\s*[:.h]\s*(\d{2}))?(\s+y\s+media|\s+y\s+cuarto|\s+menos\s+cuarto|\s+y\s+(\d{1,2}))?(\s*(?:de la manana|de la madrugada|de la tarde|de la noche|a\.?\s?m\.?|p\.?\s?m\.?))?/
  );
  if (!m) return null;
  let h = Number(m[1]);
  let min = m[2] ? Number(m[2]) : 0;
  const extra = (m[3] || "").trim();
  if (extra === "y media") min = 30;
  else if (extra === "y cuarto") min = 15;
  else if (extra === "menos cuarto") { h -= 1; min = 45; }
  else if (m[4]) min = Number(m[4]);
  const periodo = (m[5] || "").replace(/[\s.]/g, "");
  if (/tarde|noche|pm/.test(periodo) && h < 12) h += 12;
  if (/noche/.test(periodo) && h === 24) h = 0;
  if (/manana|madrugada|am/.test(periodo) && h === 12) h = 0;
  if (h < 0) h = 23;
  if (h > 23 || min > 59) return null;
  return { hora: h, minuto: min, resto: t.slice(m.index + m[0].length) };
}

function etiquetaDe(resto) {
  const e = resto.replace(/^[\s,]*(para|que diga|con el nombre|llamada|de nombre|con la etiqueta)\s+/, "").replace(/^(el|la|los|las|mi)\s+/, "");
  return mayuscula(limpiarFinal(e)).slice(0, 60);
}

const dosCifras = (v) => String(v).padStart(2, "0");

// ---------- Reconocedor ----------
export function ordenDirecta(textoOriginal, ahora = new Date()) {
  if (typeof textoOriginal !== "string" || textoOriginal.length > 300) return null;
  const [o, n] = recortarInicio(textoOriginal, normal(textoOriginal));
  if (!n) return null;
  let m;

  // Alarma
  if ((m = n.match(/\b(alarma|despiertame|despertador|levantame)\b/))) {
    const h = horaDe(n.slice(m.index + m[0].length), ahora);
    if (h) {
      const etiqueta = etiquetaDe(h.resto);
      return {
        texto: `Alarma a las ${dosCifras(h.hora)}:${dosCifras(h.minuto)}${etiqueta ? ` para ${etiqueta.toLowerCase()}` : ""}.`,
        accion: { tipo: "alarma", hora: h.hora, minuto: h.minuto, etiqueta },
      };
    }
    return null;
  }

  // Temporizador
  if (/\b(temporizador|cronometro|timer|cuenta regresiva)\b/.test(n) || /^avisame en\b/.test(n)) {
    const s = duracionSegundos(n);
    if (s > 0 && s <= 86400) return { texto: "Temporizador en marcha.", accion: { tipo: "temporizador", segundos: s, etiqueta: "" } };
    return null;
  }

  // Linterna
  if (/\b(linterna|flash|lampara)\b/.test(n)) {
    const encender = !/\b(apaga|apagala|apagar|apagues|quita|quitala|desactiva)\b/.test(n);
    return { texto: encender ? "Linterna encendida." : "Linterna apagada.", accion: { tipo: "linterna", encender } };
  }

  // Volumen
  if (/\b(volumen|silencia|silencio|mutea)\b/.test(n)) {
    const t = conDigitos(n);
    let nivel = null;
    if ((m = t.match(/\b(\d{1,3})\s*(%|por ciento)?/))) nivel = Math.min(100, Number(m[1]));
    else if (/\b(maximo|todo|tope)\b/.test(t)) nivel = 100;
    else if (/\b(mitad|medio)\b/.test(t)) nivel = 50;
    else if (/\b(minimo|silencia|silencio|mutea|quita el volumen)\b/.test(t)) nivel = 0;
    if (nivel !== null) return { texto: `Volumen al ${nivel} por ciento.`, accion: { tipo: "volumen", nivel } };
    if (/\b(sube|subele|subir|aumenta|mas)\b/.test(t)) return { texto: "Subiendo el volumen.", accion: { tipo: "volumen", cambio: "subir" } };
    if (/\b(baja|bajale|bajar|disminuye|reduce|menos)\b/.test(t)) return { texto: "Bajando el volumen.", accion: { tipo: "volumen", cambio: "bajar" } };
    return null;
  }

  // WhatsApp: "escríbele a Juan por WhatsApp que ya voy", "dile a mi mamá que llego tarde"
  m = n.match(
    /^(?:escribele|escribe|enviale|envia|mandale|manda|dile|avisale|ponle)\s+(?:un\s+(?:mensaje|whatsapp|wasap|texto)\s+)?(?:por\s+(?:whatsapp|wasap)\s+)?(?:a\s+)?(.+?)\s+(?:(?:por|al|en)\s+(?:whatsapp|wasap)\s+)?(?:que|diciendo(?:le)?(?:\s+que)?)\s+(.+)$/d
  );
  if (m) {
    const contacto = sinMi(limpiarFinal(o.slice(...m.indices[1])));
    const mensaje = mayuscula(limpiarFinal(o.slice(...m.indices[2])));
    if (contacto && mensaje && contacto.split(/\s+/).length <= 4) {
      return { texto: `Mensaje para ${contacto}: ${mensaje}`, accion: { tipo: "whatsapp", contacto, mensaje } };
    }
  }

  // Llamar
  if ((m = n.match(/^(?:llamale|llama|llamar|marcale|marca|haz una llamada|hazle una llamada|comunicame con)\s+(?:a\s+)?(.+)$/)) && !/whatsapp|wasap|video/.test(n)) {
    const contacto = sinMi(limpiarFinal(o.slice(n.length - m[1].length)));
    if (contacto && contacto.split(/\s+/).length <= 4) return { texto: `Llamando a ${contacto}.`, accion: { tipo: "llamar", contacto } };
  }

  // Abrir una app
  if ((m = n.match(/^(?:abre|abrir|abreme|abrime|inicia|lanza|ejecuta|entra a|entra en|ve a)\s+(?:la\s+|el\s+)?(?:app|aplicacion)?\s*(?:de\s+)?(.+)$/))) {
    const nombre = limpiarFinal(o.slice(n.length - m[1].length));
    if (nombre && nombre.split(/\s+/).length <= 4) return { texto: `Abriendo ${nombre}.`, accion: { tipo: "abrir_app", app: nombre } };
  }

  return null;
}
