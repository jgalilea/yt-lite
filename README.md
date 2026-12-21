# YT Lite

Extensión mínima para YouTube (Manifest V3, sin dependencias ni build) que aplica siempre los mismos ajustes. Unos 33 KB (iconos incluidos) frente a los ~1,8 MB de Enhancer for YouTube.

## Qué hace

- Calidad 1080p (o la mejor por debajo si no hay 1080p).
- Velocidad 1.4× al empezar cada vídeo, con botón propio en el reproductor: rueda del ratón ±0.1, clic para alternar 1× / 1.4×.
- Volumen 60 % al empezar cada vídeo.
- Modo cine y tema oscuro por defecto.
- Botón de imagen en imagen (PiP).
- Títulos, descripciones y pista de audio en el idioma original (sin traducción ni doblaje automático).
- Suscripciones como página de inicio (también al pulsar el logo).
- Al pulsar un canal se abre su pestaña «Vídeos».
- «Historial» en el menú lateral.
- Oculta Shorts, chat de directos y búsqueda por voz.
- Oculta lo social y comercial: publicaciones de la comunidad, Hype, «Unirse», «Gracias», tienda/productos y juegos.
- Bajo el vídeo deja solo Me gusta/No me gusta y Guardar (sin Compartir, Clip ni Descargar).
- Sin tarjetas finales ni cuadrícula de sugerencias al terminar el vídeo.
- Sin barra de categorías, Mixes ni listas automáticas.
- Menú lateral limpio: sin «Explorar», «Más de YouTube» ni pie legal.

Los anuncios se dejan a un bloqueador externo (uBlock Origin, Brave Shields) y SponsorBlock.

## Instalar (Brave / Chrome)

1. `git clone https://github.com/jgalilea/yt-lite`
2. Abre `brave://extensions` y activa **Modo desarrollador**.
3. **Cargar descomprimida** → elige la carpeta `yt-lite`.

## Actualizar

```sh
cd yt-lite && git pull
```

Después, en `brave://extensions`, pulsa ↻ en YT Lite y recarga las pestañas de YouTube.

## Configuración

Todos los ajustes están en el bloque `CONFIG` al principio de [`src/main.js`](src/main.js).
