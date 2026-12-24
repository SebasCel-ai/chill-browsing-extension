# Chill Browsing

Extensión para Helium y otros navegadores basados en Chromium.

- **Modo oscuro:** oscurece los fondos claros y aclara el texto, sin cambiar los tonos de la página ni tocar fotos o videos. Deja igual las que ya son oscuras. Se puede apagar por página. Atajo: Alt+Shift+D.
- **Modo minimalista:** esconde lo que distrae en cada sitio, según las reglas de `reglas.js`. Si un sitio no tiene reglas, el interruptor sale en gris. Atajo: Alt+Shift+M.

## Instalar

1. Descarga esta carpeta y déjala en un lugar fijo.
2. Abre `chrome://extensions` y activa **Modo de desarrollador**.
3. Dale a **Cargar descomprimida** y elige la carpeta.

Después de cambiar algo, dale a recargar en `chrome://extensions` y recarga la página.

## Archivos

- `content.js`: decide qué modos van en cada página.
- `oscuro.js`: lee los estilos de la página y aplica el modo oscuro.
- `color.js`: convierte cada color a su versión oscura.
- `ajustes.js`: retoques del modo oscuro para sitios puntuales.
- `reglas.js`: qué esconde el modo minimalista en cada sitio.
- `popup.html` y `popup.js`: la ventana de la extensión.
- `background.js`: los atajos de teclado.
