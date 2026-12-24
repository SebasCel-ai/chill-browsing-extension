// Retoques del modo oscuro para sitios puntuales, en CSS normal.
// Van aquí solo las cosas que el modo general no puede resolver.
const AJUSTES = {
  // El logo es una imagen con letras azul oscuro: conserva su fondo amarillo.
  'mercadolibre.com.co': `
    .nav-logo { background-color: #ffe600 !important; box-shadow: 0 0 0 6px #ffe600 !important; border-radius: 2px !important; }
  `,
};
