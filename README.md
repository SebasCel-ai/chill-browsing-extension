# Chill Browsing

Extensión para Helium y otros navegadores basados en Chromium.

- **Modo oscuro:** oscurece las páginas claras y deja igual las que ya son oscuras. Se puede apagar por página. Atajo: Alt+Shift+D.
- **Modo minimalista:** esconde lo que distrae en cada sitio, según las reglas de `reglas.js`. Si un sitio no tiene reglas, el interruptor sale en gris. Atajo: Alt+Shift+M.

## Instalar

1. Descarga esta carpeta y déjala en un lugar fijo.
2. Abre `chrome://extensions` y activa **Modo de desarrollador**.
3. Dale a **Cargar descomprimida** y elige la carpeta.

Después de cambiar algo, dale a recargar en `chrome://extensions` y recarga la página.

## Archivos

- `content.js`: lo que corre en cada página.
- `reglas.js`: qué esconde el modo minimalista en cada sitio.
- `popup.html` y `popup.js`: la ventana de la extensión.
- `background.js`: los atajos de teclado.
