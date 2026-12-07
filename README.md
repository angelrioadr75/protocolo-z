# PROTOCOLO Z: ÚLTIMA ESPERANZA

Aplicación PWA para un escape room doméstico de supervivencia zombi.

## Funciones
- Introducción cinematográfica de 24 segundos con cuatro comunicados militares.
- Primera pista César integrada en la pantalla principal del cronómetro, visible al terminar la introducción: VRID → SOFA.
- Cronómetro configurable entre 5 y 180 minutos; 45 minutos por defecto.
- Código de autorización de seis cifras (241796 por defecto) configurable desde el modo organizador oculto (cinco pulsaciones sobre «REFUGIO 07»).
- Código fijo del candado: 2763.
- Teclado numérico, verificación, pausa, reinicio, pantalla completa y control de sonido.
- Ambiente electrónico de búnker, interferencias de radio, gemidos de infectados, golpes en puertas y alarmas progresivas sintetizados con Web Audio.
- Pantallas de victoria y derrota adaptadas a la historia.
- PWA instalable.

## Ejecutar en Windows
1. Abre esta carpeta en Visual Studio Code.
2. En Terminal ejecuta `npm install`.
3. Ejecuta `npm run dev`.
4. Abre la dirección local indicada por Vite.

## Modo organizador
Pulsa cinco veces seguidas sobre «REFUGIO 07» en la esquina superior izquierda. Configura el código secreto de seis cifras y la duración (5–180 minutos). Pulsa GUARDAR. La configuración queda guardada en el navegador/dispositivo.

## Nota
Los sonidos se sintetizan localmente mediante Web Audio; no se descargan archivos de audio. La voz utiliza las voces españolas disponibles en el navegador. Para activar audio en móviles, inicia la secuencia mediante el botón de la pantalla.
