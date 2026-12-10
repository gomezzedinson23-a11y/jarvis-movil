# Progreso — jarvis-movil

> Bitácora para retomar el trabajo. Se actualiza al final de cada sesión.
> Lo más reciente va arriba.

## ▶️ Próximo paso
Revisar con el usuario cómo le fue probando la APK: voz, permisos y cada acción (alarma, temporizador,
abrir app, llamar, WhatsApp, linterna, volumen). Corregir lo que falle y volver a compilar
(cualquier push a `android/**` recompila solo). Después, Fase 3: recordatorios y resumen diario.

## Pendiente
- [x] App Android (APK) instalada en el celular
- [ ] Confirmar cada acción en el celular real y corregir fallos
- [ ] Fase 3 — Recordatorios y resumen diario (ntfy o notificaciones nativas de la APK)
- [ ] Fase 4 — Control del PC con lista blanca de acciones
- [ ] Fase 5 — Modo ideas con contexto de canales/clientes
- [ ] Recomendado: ponerle un límite de crédito a la clave de OpenRouter

---

## Historial

### 2026-12-09 — Sesión 1 (parte 4): App Android (APK)
- APK nativa en Java (`android/`): WebView que carga Jarvis desde el PC por Tailscale,
  micrófono y voz nativos, y acciones sin entrar a las apps (alarma, temporizador, abrir app,
  llamar, WhatsApp, linterna, volumen).
- El servidor solo devuelve acciones (`ACCION: {json}` validado con lista blanca) cuando la petición
  viene de la app (`X-Jarvis-Cliente: android-app`).
- Compilación en la nube: GitHub Actions (`.github/workflows/apk.yml`) en el repo privado
  `gomezzedinson23-a11y/jarvis-movil`. La APK se publica en Releases → "Jarvis (última)".
  La llave de firma (`android/jarvis.keystore`) la creó el primer build y está en el repo privado.
- `perfil.md` NO se sube a GitHub: se quitó del historial y está en `.gitignore`
  (copia local `perfil.md.respaldo`).
- El usuario instaló la APK; el servidor ya registra mensajes desde el celular.

### 2026-12-09 — Sesión 1 (parte 3)
**Hecho:**
- Fase 2: Tailscale 1.106.4 instalado (winget). PC `desktop-k55mm73` y celular Android `v2436` en la misma red.
- `tailscale serve --bg 3333` → Jarvis en https://desktop-k55mm73.tail3d56c8.ts.net (solo dentro de la red de Tailscale).
- `iniciar-jarvis.cmd`: doble clic para encender Jarvis.
- "Entrenamiento": `perfil.md` (quién es Edinson, canales, clientes, estilos, reglas) + resumen en vivo de `PRODUCCION_IA/PROYECTOS.md`.
  Se leen en cada mensaje: editarlos no requiere reiniciar. Probado: responde proyectos pendientes, canal correcto e ideas con su estilo.

**Notas:**
- Con `tailscale serve` todas las peticiones llegan desde 127.0.0.1: el bloqueo por intentos fallidos es común a todos los dispositivos.
- `perfil.md` y la lista de proyectos se envían a modelos gratuitos (pueden registrar lo enviado): no poner datos sensibles.

### 2026-12-09 — Sesión 1 (parte 2)
**Hecho:**
- `.env` creado con la clave de OpenRouter y una contraseña aleatoria (`JARVIS_CLAVE`).
- Probado con IA real: modo Asistente y modo Ideas responden en ~2-6 s y leen en voz alta.
- `reasoning: { enabled: false }` en la petición: algunos modelos gratuitos gastaban todo el límite pensando y devolvían vacío.
- Respuesta vacía ahora es un error (no se guarda en el historial). El estado ya no se queda en "Pensando…" si el navegador no tiene voz.
- Modo Ideas: no prometer curas, plazos ni resultados en productos de salud.

**Decisiones:**
- Seguir con OpenRouter gratis (no la API de Claude, por ahora). Modelos: nemotron-3.5-lightning → particle-1 → gemma-4-31b (gemma suele dar 429).

**Notas:**
- La clave de OpenRouter se compartió en el chat: conviene ponerle límite de crédito en openrouter.ai.

### 2026-12-09 — Sesión 1
**Hecho:**
- Proyecto creado desde la plantilla.
- Servidor Node.js sin dependencias (`src/server.mjs`): app estática, contraseña con bloqueo tras 5 intentos, `/api/chat` → OpenRouter.
- App web con voz (`public/`): núcleo animado, reconocimiento de voz (es-CO), lectura en voz alta, modos Asistente/Ideas, historial local, instalable (PWA).
- Probado en el navegador: acceso con contraseña buena/mala, envío de mensaje, aviso de falta de clave, vista móvil 375 px.

**Decisiones:**
- No usar OpenJarvis: exige Python, uv y Ollama (pesado para 4 GB de RAM) y no trae app móvil.
- Node.js sin paquetes + OpenRouter (modelos gratuitos por defecto, `openrouter/free`).
- La clave de OpenRouter solo vive en el PC; el celular solo habla con el servidor.
- Control del PC (Fase 4) solo con acciones de una lista aprobada, nunca comandos libres.

**Problemas / notas:**
- El micrófono del navegador exige HTTPS fuera de localhost: por eso la Fase 2 usa Tailscale.
- El PC debe estar encendido para que Jarvis responda.
