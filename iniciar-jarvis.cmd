@echo off
rem USO: doble clic para encender Jarvis. Cierra esta ventana (o Ctrl + C) para apagarlo.
rem En el celular: https://desktop-k55mm73.tail3d56c8.ts.net  (Tailscale conectado en ambos)
title JARVIS
cd /d "%~dp0"
node src\server.mjs
pause
