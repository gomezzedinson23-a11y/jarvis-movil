/*
JARVIS MÓVIL — servidor (sin dependencias: solo Node 18+).

USO (desde la carpeta del proyecto):
  node src/server.mjs
  Luego abrir http://localhost:3333 en el navegador del PC.

Necesita un archivo .env en la raíz del proyecto (NUNCA se sube a Git):
  OPENROUTER_API_KEY=sk-or-...      clave de openrouter.ai
  OPENROUTER_MODELOS=               opcional; vacío = solo modelos gratuitos (nunca gasta)
  JARVIS_CLAVE=                     contraseña que pedirá la app (obligatoria)
  PUERTO=3333                       opcional

Qué hace:
  - Sirve la app web de la carpeta public/.
  - POST /api/chat  → envía la conversación a OpenRouter y devuelve la respuesta.
  - La clave de OpenRouter nunca sale del PC: el celular solo habla con este servidor.
*/
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLICO = path.join(RAIZ, "public");
const ENV = path.join(RAIZ, ".env");
if (fs.existsSync(ENV)) process.loadEnvFile(ENV);

const PUERTO = Number(process.env.PUERTO || 3333);
const CLAVE_APP = (process.env.JARVIS_CLAVE || "").trim();
const MODELOS = (process.env.OPENROUTER_MODELOS || "openrouter/free").split(",").map((m) => m.trim()).filter(Boolean);

if (!process.env.OPENROUTER_API_KEY) console.warn("⚠  Falta OPENROUTER_API_KEY en .env: la app abrirá, pero la IA no responderá.");
if (!CLAVE_APP) {
  console.error("✖  Falta JARVIS_CLAVE en .env. Pon una contraseña para que nadie más use tu Jarvis.");
  process.exit(1);
}

const hoy = () =>
  new Date().toLocaleString("es-CO", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" });

const PERSONALIDAD = {
  asistente: `Eres JARVIS, el asistente personal de voz de Edinson. Hablas en español latino, con tono cercano, seguro y un toque de humor elegante.
Tus respuestas se leen en voz alta: sé breve (2 a 4 frases salvo que te pidan más), sin listas largas, sin tablas, sin emojis ni formato markdown.
Si no sabes algo o necesitas datos en tiempo real que no tienes, dilo con honestidad.
Todavía NO puedes crear alarmas, recordatorios ni ejecutar acciones en el PC o el celular: si te lo piden, no finjas que lo hiciste; di que esa función llega pronto y sugiere usar el reloj del celular mientras tanto.`,
  ideas: `Eres JARVIS en modo creativo: estratega de contenido para redes sociales (Reels, TikTok, Shorts, carruseles de Instagram y YouTube).
Usa el perfil de Edinson (clientes, canales, estilos que le gustan) para que las ideas encajen con su trabajo.
Da ideas concretas y accionables: ganchos de los primeros 3 segundos, estructura, texto en pantalla y llamado a la acción.
En productos de salud, belleza o suplementos no prometas curas, plazos ni resultados garantizados (las plataformas y la ley lo prohíben): apela a beneficios, hábitos y emociones.
Responde en español latino. Las respuestas se leen en voz alta: usa frases cortas, numera las ideas con palabras ("primera idea", "segunda idea"), sin markdown ni emojis.`,
};

// ---------- Contexto personal (se lee en cada mensaje: editar los archivos no requiere reiniciar) ----------
const PERFIL = path.join(RAIZ, "perfil.md");
const INDICE_PROYECTOS = path.resolve(RAIZ, "..", "..", "PROYECTOS.md");

function leerPerfil() {
  try {
    return fs.readFileSync(PERFIL, "utf8").replace(/<!--[\s\S]*?-->/g, "").trim();
  } catch {
    return "";
  }
}

// Resumen de PROYECTOS.md: "nombre (tipo): estado — fecha" por línea, sin rutas
function leerProyectos() {
  try {
    return fs
      .readFileSync(INDICE_PROYECTOS, "utf8")
      .split(/\r?\n/)
      .filter((l) => l.startsWith("| ") && !l.startsWith("| Proyecto") && !l.startsWith("|---"))
      .map((l) => l.split("|").map((c) => c.trim()))
      .map(([, nombre, tipo, , estado, fecha]) => `- ${nombre} (${tipo}): ${estado} (último avance: ${fecha}; no es una fecha límite)`)
      .join("\n");
  } catch {
    return "";
  }
}

function contexto() {
  const perfil = leerPerfil();
  const proyectos = leerProyectos();
  return [
    perfil && `### Perfil de Edinson\n${perfil}`,
    proyectos && `### Sus proyectos actuales (índice de PRODUCCION_IA; úsalo si pregunta qué tiene pendiente)\n${proyectos}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

// ---------- OpenRouter ----------
async function preguntarIA(mensajes, modo) {
  const clave = process.env.OPENROUTER_API_KEY;
  if (!clave) throw Object.assign(new Error("Falta la clave de OpenRouter en el archivo .env del PC."), { estado: 503 });
  const sistema = `${PERSONALIDAD[modo] || PERSONALIDAD.asistente}\n\n${contexto()}\n\nFecha y hora actual: ${hoy()}.`;
  const cuerpo = {
    model: MODELOS[0],
    ...(MODELOS.length > 1 ? { models: MODELOS } : {}),
    messages: [{ role: "system", content: sistema }, ...mensajes],
    reasoning: { enabled: false }, // sin "pensar en voz baja": respuestas más rápidas y nunca vacías
    temperature: modo === "ideas" ? 0.9 : 0.6,
    max_tokens: modo === "ideas" ? 900 : 400,
  };
  const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${clave}`, "X-Title": "Jarvis Movil" },
    body: JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(60_000),
  });
  const txt = await r.text();
  if (!r.ok) {
    const motivo =
      { 401: "La clave de OpenRouter no es válida.", 402: "Sin saldo en OpenRouter: usa solo modelos gratuitos.", 429: "Los modelos gratuitos están saturados. Intenta en un minuto." }[r.status] ||
      `OpenRouter respondió ${r.status}.`;
    console.error(`[openrouter] ${r.status}: ${txt.slice(0, 300)}`);
    throw Object.assign(new Error(motivo), { estado: 502 });
  }
  const datos = JSON.parse(txt);
  const u = datos.usage || {};
  console.log(`[ia] modo=${modo} modelo=${datos.model} tokens=${u.prompt_tokens ?? "?"}/${u.completion_tokens ?? "?"}`);
  const texto = (datos.choices?.[0]?.message?.content || "").trim();
  // Algunos modelos "de razonamiento" gastan todo el límite pensando y no devuelven texto
  if (!texto) throw Object.assign(new Error("El modelo no devolvió respuesta. Inténtalo de nuevo."), { estado: 502 });
  return texto;
}

// ---------- Utilidades HTTP ----------
const TIPOS = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json",
  ".json": "application/json",
};

function enviarJSON(res, estado, obj) {
  res.writeHead(estado, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(JSON.stringify(obj));
}

function leerCuerpo(req, limite = 200_000) {
  return new Promise((ok, mal) => {
    let datos = "";
    req.on("data", (c) => {
      datos += c;
      if (datos.length > limite) {
        mal(Object.assign(new Error("Mensaje demasiado largo."), { estado: 413 }));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        ok(JSON.parse(datos || "{}"));
      } catch {
        mal(Object.assign(new Error("JSON no válido."), { estado: 400 }));
      }
    });
    req.on("error", mal);
  });
}

// Comparación de contraseñas en tiempo constante + freno a intentos repetidos
const fallos = new Map();
function claveValida(req) {
  // Detrás de "tailscale serve" todo llega desde 127.0.0.1: usar la IP real del dispositivo que envía Tailscale
  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.socket.remoteAddress || "?";
  const f = fallos.get(ip);
  if (f && f.n >= 5 && Date.now() - f.t < 5 * 60_000) return "bloqueado";
  const dada = Buffer.from(String(req.headers["x-jarvis-clave"] || ""));
  const real = Buffer.from(CLAVE_APP);
  const ok = dada.length === real.length && crypto.timingSafeEqual(dada, real);
  if (ok) fallos.delete(ip);
  else fallos.set(ip, { n: (f?.n || 0) + 1, t: Date.now() });
  return ok;
}

function servirEstatico(req, res) {
  const url = new URL(req.url, "http://x");
  let ruta = decodeURIComponent(url.pathname);
  if (ruta === "/") ruta = "/index.html";
  const archivo = path.normalize(path.join(PUBLICO, ruta));
  if (!archivo.startsWith(PUBLICO + path.sep)) return enviarJSON(res, 403, { error: "Prohibido" });
  fs.readFile(archivo, (err, buf) => {
    if (err) return enviarJSON(res, 404, { error: "No encontrado" });
    res.writeHead(200, {
      "Content-Type": TIPOS[path.extname(archivo)] || "application/octet-stream",
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(buf);
  });
}

// ---------- Rutas ----------
const servidor = http.createServer(async (req, res) => {
  // Registro breve de visitas (sin contraseñas ni contenido): ayuda a ver si el celular llega
  const desde = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress).split(",")[0];
  const disp = /Android/i.test(req.headers["user-agent"] || "") ? "android" : "pc";
  res.on("finish", () => {
    if (req.url.startsWith("/api/") || req.url === "/") console.log(`[web] ${disp}/${desde} ${req.method} ${req.url} → ${res.statusCode}`);
  });
  try {
    if (req.url.startsWith("/api/")) {
      const v = claveValida(req);
      if (v === "bloqueado") return enviarJSON(res, 429, { error: "Demasiados intentos. Espera 5 minutos." });
      if (!v) return enviarJSON(res, 401, { error: "Contraseña incorrecta." });

      if (req.method === "GET" && req.url === "/api/estado") return enviarJSON(res, 200, { ok: true, ia: !!process.env.OPENROUTER_API_KEY });

      if (req.method === "POST" && req.url === "/api/chat") {
        const { mensajes, modo } = await leerCuerpo(req);
        const limpios = (Array.isArray(mensajes) ? mensajes : [])
          .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
          .slice(-12) // solo los últimos 12 mensajes: ahorra tokens
          .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
        if (!limpios.length || limpios.at(-1).role !== "user") return enviarJSON(res, 400, { error: "No hay mensaje que responder." });
        const respuesta = await preguntarIA(limpios, modo === "ideas" ? "ideas" : "asistente");
        return enviarJSON(res, 200, { respuesta });
      }
      return enviarJSON(res, 404, { error: "Ruta desconocida" });
    }
    if (req.method !== "GET") return enviarJSON(res, 405, { error: "Método no permitido" });
    servirEstatico(req, res);
  } catch (e) {
    console.error("[error]", e.message);
    enviarJSON(res, e.estado || 500, { error: e.estado ? e.message : "Error interno del servidor." });
  }
});

servidor.listen(PUERTO, () => {
  console.log(`\n  JARVIS en línea → http://localhost:${PUERTO}`);
  console.log(`  Modelos: ${MODELOS.join(", ")}`);
  console.log("  Ctrl + C para apagarlo.\n");
});
