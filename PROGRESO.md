# Progreso — jarvis-movil

> Bitácora para retomar el trabajo. Se actualiza al final de cada sesión.
> Lo más reciente va arriba.

## ▶️ Próximo paso
El usuario crea su clave en openrouter.ai y la pone en `.env` (con `JARVIS_CLAVE`); probar una conversación real.
Después, Fase 2: instalar Tailscale (pedir permiso) para abrir la app desde el celular por HTTPS.

## Pendiente
- [ ] `.env` real con `OPENROUTER_API_KEY` y `JARVIS_CLAVE` (lo hace el usuario)
- [ ] Probar el micrófono y la voz en Chrome (en el PC funciona en localhost)
- [ ] Fase 2 — Tailscale + HTTPS + instalar como app en el celular
- [ ] Fase 3 — Recordatorios y resumen diario (ntfy)
- [ ] Fase 4 — Control del PC con lista blanca de acciones
- [ ] Fase 5 — Modo ideas con contexto de canales/clientes

---

## Historial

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
