# CLAUDE.md — jarvis-movil

Instrucciones específicas de este proyecto. Complementan el CLAUDE.md principal de PRODUCCION_IA
(responder en español, rendimiento del equipo, no sobrescribir sin permiso, etc.).

## Al retomar
1. Leer `PROGRESO.md` (sección "Próximo paso").
2. Revisar `git log --oneline -5` para ver los últimos cambios guardados.

## Al cerrar la sesión
1. Actualizar `PROGRESO.md` (hecho, pendiente, próximo paso).
2. Actualizar la línea del proyecto en `PRODUCCION_IA/PROYECTOS.md`.
3. Guardar versión con Git: `git add -A` + `git commit -m "descripción"`.

## Especificaciones
- **Formato / plataforma:** app web instalable (PWA) para el celular Android (Chrome); servidor en el PC.
- **Alcance:** voz + chat con IA, recordatorios/resumen diario, control del PC, ideas de contenido (por fases).
- **Estilo visual:** HUD oscuro (#05080d) con cian (#38d6ff), núcleo circular animado.
- **Tecnología:** Node.js sin dependencias (`src/server.mjs`) + HTML/CSS/JS en `public/`. IA: OpenRouter.
- **Voz / audio:** Web Speech API del navegador (reconocimiento y síntesis), gratis.

## Decisiones fijas
- Sin paquetes npm salvo necesidad real; sin OpenJarvis ni Ollama (4 GB de RAM).
- La clave de OpenRouter nunca va al navegador; todo `/api/` exige `JARVIS_CLAVE`.
- Control del PC solo con lista blanca de acciones; nunca ejecutar comandos libres recibidos desde el celular.
- No exponer el servidor a internet abierto: acceso al celular por Tailscale (red privada).
