# jarvis-movil

**Tipo:** aplicacion
**Creado:** 2026-12-09
**Estado:** 🟡 En curso (Fase 1 lista: chat por voz en el PC)

## Objetivo
Asistente personal de voz tipo "JARVIS" para usar desde el celular: conversar, recordatorios y resumen diario,
control del PC (solo acciones aprobadas) e ideas de contenido. El "cerebro" corre en el PC (Node.js, sin dependencias)
y usa IA en la nube (OpenRouter). El celular abre una app web instalable con micrófono y voz.

## Cómo ejecutarlo
1. Copiar `.env.example` como `.env` y rellenar `OPENROUTER_API_KEY` y `JARVIS_CLAVE` (contraseña de la app).
2. Arrancar:
   ```powershell
   node src/server.mjs
   ```
3. Abrir http://localhost:3333 en Chrome, escribir la contraseña y tocar el núcleo para hablar.
4. Apagar con `Ctrl + C`.

Prueba sin clave de OpenRouter: `.env.prueba` (no se sube a Git) + configuración `jarvis-movil` de `.claude/launch.json`.

## Estructura
| Carpeta | Contenido |
|---|---|
| `src/server.mjs` | Servidor: sirve la app, protege con contraseña y llama a OpenRouter |
| `public/` | App web (PWA): `index.html`, `style.css`, `app.js`, `sw.js`, manifiesto e icono |
| `docs/` | Briefing y decisiones |
| `out/` | Sin uso por ahora |

## Fases
- [x] Fase 1 — Chat por voz con IA (modos Asistente e Ideas), probado en el PC
- [x] Fase 2 — Conexión con el celular por HTTPS (Tailscale) e instalación como app
- [x] Perfil personal (`perfil.md`) y lista de proyectos en vivo
- [ ] Fase 3 — Recordatorios y resumen diario (notificaciones con ntfy)
- [ ] Fase 4 — Control del PC con lista de acciones aprobadas
- [ ] Fase 5 — Modo ideas con contexto de canales y clientes

Ver el avance detallado en [PROGRESO.md](PROGRESO.md).
