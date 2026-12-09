// JARVIS — app del navegador: voz (Web Speech API), chat y modos.
// Dentro de la app Android existe window.JarvisAndroid: voz nativa y acciones en el celular.
const $ = (s) => document.querySelector(s);
const nativo = window.JarvisAndroid || null;
const app = $("#app");
const chat = $("#chat");
const estado = $("#estado");

const guardado = {
  get clave() { return localStorage.getItem("jarvis-clave") || ""; },
  set clave(v) { v ? localStorage.setItem("jarvis-clave", v) : localStorage.removeItem("jarvis-clave"); },
  get modo() { return localStorage.getItem("jarvis-modo") || "asistente"; },
  set modo(v) { localStorage.setItem("jarvis-modo", v); },
  get voz() { return localStorage.getItem("jarvis-voz") !== "no"; },
  set voz(v) { localStorage.setItem("jarvis-voz", v ? "si" : "no"); },
  historial(modo) { try { return JSON.parse(localStorage.getItem(`jarvis-hist-${modo}`)) || []; } catch { return []; } },
  guardarHistorial(modo, h) { localStorage.setItem(`jarvis-hist-${modo}`, JSON.stringify(h.slice(-40))); },
};

let historial = guardado.historial(guardado.modo);
let ocupado = false;

// ---------- Servidor ----------
async function api(ruta, cuerpo) {
  const r = await fetch(ruta, {
    method: cuerpo ? "POST" : "GET",
    headers: { "Content-Type": "application/json", "X-Jarvis-Clave": guardado.clave, "X-Jarvis-Cliente": nativo ? "android-app" : "web" },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const datos = await r.json().catch(() => ({}));
  if (r.status === 401) { cerrarSesion(datos.error || "Contraseña incorrecta."); throw new Error("Sin acceso"); }
  if (!r.ok) throw new Error(datos.error || `Error ${r.status}`);
  return datos;
}

// ---------- Acceso ----------
$("#form-acceso").addEventListener("submit", async (e) => {
  e.preventDefault();
  guardado.clave = $("#clave").value;
  $("#error-acceso").textContent = "";
  try {
    await api("/api/estado");
    mostrarApp();
  } catch (err) {
    if (err.message !== "Sin acceso") $("#error-acceso").textContent = err.message;
  }
});

function cerrarSesion(msg = "") {
  guardado.clave = "";
  app.hidden = true;
  $("#acceso").hidden = false;
  $("#clave").value = "";
  $("#error-acceso").textContent = msg;
}

function mostrarApp() {
  $("#acceso").hidden = true;
  app.hidden = false;
  pintarModo();
  pintarChat();
}

// ---------- Chat ----------
function quitarMarkdown(t) {
  return t.replace(/```[\s\S]*?```/g, "").replace(/[*_#`>]+/g, "").replace(/\[(.*?)\]\(.*?\)/g, "$1").trim();
}

function burbuja(rol, texto) {
  const div = document.createElement("div");
  div.className = `msg ${rol}`;
  div.textContent = rol === "assistant" ? quitarMarkdown(texto) : texto;
  chat.append(div);
  chat.scrollTop = chat.scrollHeight;
  return div;
}

function pintarChat() {
  chat.replaceChildren();
  if (!historial.length) {
    const v = document.createElement("p");
    v.className = "vacio";
    v.innerHTML =
      guardado.modo === "ideas"
        ? "Modo ideas activado.<br>Pídeme ganchos, guiones o temas para tus videos."
        : "Buenas, Edinson.<br>¿En qué te ayudo hoy?";
    chat.append(v);
  }
  historial.forEach((m) => burbuja(m.role, m.content));
}

function ponerEstado(e, texto) {
  app.dataset.estado = e;
  estado.textContent = texto;
}

async function enviar(texto) {
  texto = texto.trim();
  if (!texto || ocupado) return;
  ocupado = true;
  callar();
  if (!historial.length) chat.replaceChildren();
  historial.push({ role: "user", content: texto });
  burbuja("user", texto);
  ponerEstado("pensando", "Pensando…");
  try {
    const { respuesta, acciones = [] } = await api("/api/chat", { mensajes: historial, modo: guardado.modo });
    historial.push({ role: "assistant", content: respuesta });
    guardado.guardarHistorial(guardado.modo, historial);
    burbuja("assistant", respuesta);
    for (const a of acciones) {
      let resultado = "Esta acción solo funciona en la app Android de Jarvis.";
      if (nativo) {
        try { resultado = nativo.ejecutar(JSON.stringify(a)); } catch (e) { resultado = "No pude hacerlo: " + e.message; }
      }
      burbuja("accion", resultado);
    }
    ponerEstado("", "Toca el núcleo y habla"); // si la voz arranca, onstart cambia a "hablando"
    if (guardado.voz) hablar(respuesta);
  } catch (err) {
    historial.pop(); // no guardar la pregunta sin respuesta
    if (err.message !== "Sin acceso") burbuja("error", err.message);
    ponerEstado("", "Toca el núcleo y habla");
  } finally {
    ocupado = false;
  }
}

$("#form-texto").addEventListener("submit", (e) => {
  e.preventDefault();
  const t = $("#texto").value;
  $("#texto").value = "";
  enviar(t);
});

// ---------- Voz: hablar ----------
let vozES = null;
function elegirVoz() {
  const voces = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("es"));
  const pref = ["es-CO", "es-MX", "es-US", "es-419", "es-ES"];
  vozES = pref.map((l) => voces.find((v) => v.lang === l || v.lang.replace("_", "-") === l)).find(Boolean) || voces[0] || null;
}
if ("speechSynthesis" in window) {
  elegirVoz();
  speechSynthesis.onvoiceschanged = elegirVoz;
}

function hablar(texto) {
  if (nativo) return nativo.hablar(quitarMarkdown(texto)); // voz de Android; avisa con jarvisVoz()
  if (!("speechSynthesis" in window)) return ponerEstado("", "Toca el núcleo y habla");
  callar();
  const u = new SpeechSynthesisUtterance(quitarMarkdown(texto));
  if (vozES) u.voice = vozES;
  u.lang = vozES?.lang || "es-ES";
  u.rate = 1.05;
  u.onstart = () => ponerEstado("hablando", "Hablando… (toca para callarme)");
  u.onend = u.onerror = () => ponerEstado("", "Toca el núcleo y habla");
  speechSynthesis.speak(u);
}
function callar() {
  if (nativo) return nativo.callar();
  if ("speechSynthesis" in window && (speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel();
}

// ---------- Voz: escuchar ----------
const Reconocimiento = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
let escuchando = false;

if (Reconocimiento) {
  rec = new Reconocimiento();
  rec.lang = "es-CO";
  rec.interimResults = true;
  rec.continuous = false;
  let final = "";
  rec.onstart = () => { escuchando = true; final = ""; ponerEstado("escuchando", "Escuchando…"); };
  rec.onresult = (e) => {
    let parcial = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      if (e.results[i].isFinal) final += e.results[i][0].transcript;
      else parcial += e.results[i][0].transcript;
    }
    estado.textContent = (final + parcial) || "Escuchando…";
  };
  rec.onerror = (e) => {
    const motivos = {
      "not-allowed": "Permite el micrófono para hablar conmigo (en el celular se necesita HTTPS).",
      "no-speech": "No te escuché. Toca y vuelve a intentar.",
      network: "El reconocimiento de voz necesita internet.",
    };
    ponerEstado("", motivos[e.error] || `Error de micrófono: ${e.error}`);
  };
  rec.onend = () => {
    escuchando = false;
    if (final.trim()) enviar(final);
    else if (app.dataset.estado === "escuchando") ponerEstado("", "Toca el núcleo y habla");
  };
}

// Eventos de la voz nativa (los llama la app Android)
const ERRORES_VOZ_ANDROID = {
  "6": "No te escuché. Toca y vuelve a intentar.",
  "7": "No te entendí. Toca y repite, por favor.",
  "9": "Permite el micrófono para hablar conmigo.",
  permiso: "Permite el micrófono para hablar conmigo.",
  "no-disponible": "Este celular no tiene reconocimiento de voz (instala la app de Google).",
};
window.jarvisVoz = (tipo, texto) => {
  if (tipo === "inicio") { escuchando = true; ponerEstado("escuchando", "Escuchando…"); }
  else if (tipo === "parcial") { if (texto) estado.textContent = texto; }
  else if (tipo === "final") { escuchando = false; if (texto.trim()) enviar(texto); else ponerEstado("", "No te escuché. Toca y vuelve a intentar."); }
  else if (tipo === "error") { escuchando = false; ponerEstado("", ERRORES_VOZ_ANDROID[texto] || `Error de micrófono (${texto}).`); }
  else if (tipo === "habla-inicio") ponerEstado("hablando", "Hablando… (toca para callarme)");
  else if (tipo === "habla-fin") ponerEstado("", "Toca el núcleo y habla");
};

$("#btn-mic").addEventListener("click", () => {
  if (app.dataset.estado === "hablando") { callar(); return ponerEstado("", "Toca el núcleo y habla"); }
  if (ocupado) return;
  if (nativo) {
    if (escuchando) { nativo.detener(); escuchando = false; return ponerEstado("", "Toca el núcleo y habla"); }
    return nativo.escuchar();
  }
  if (!rec) return ponerEstado("", "Este navegador no reconoce voz. Usa Chrome, o escribe abajo.");
  if (escuchando) return rec.stop();
  callar();
  try { rec.start(); } catch { /* ya estaba iniciando */ }
});

// ---------- Modos y menú ----------
function pintarModo() {
  document.querySelectorAll("[data-modo]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.modo === guardado.modo)));
}
document.querySelectorAll("[data-modo]").forEach((b) =>
  b.addEventListener("click", () => {
    if (ocupado || b.dataset.modo === guardado.modo) return;
    callar();
    guardado.modo = b.dataset.modo;
    historial = guardado.historial(guardado.modo);
    pintarModo();
    pintarChat();
  })
);

const menu = $("#menu");
$("#btn-menu").addEventListener("click", (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; });
document.addEventListener("click", (e) => { if (!menu.contains(e.target)) menu.hidden = true; });
$("#opt-voz").checked = guardado.voz;
$("#opt-voz").addEventListener("change", (e) => { guardado.voz = e.target.checked; if (!e.target.checked) callar(); });
$("#btn-borrar").addEventListener("click", () => {
  historial = [];
  guardado.guardarHistorial(guardado.modo, historial);
  menu.hidden = true;
  pintarChat();
});
$("#btn-salir").addEventListener("click", () => { menu.hidden = true; callar(); cerrarSesion(); });

// ---------- Inicio ----------
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}
if (guardado.clave) api("/api/estado").then(mostrarApp).catch(() => {});
else cerrarSesion();
