/**
 * Enlace de entrada (Apps Script) al Manual de Montaje 3D · Ref. R-INOX.
 * La animación vive en GitHub Pages; este script solo la muestra a pantalla completa.
 *
 * Uso:
 *  1. script.google.com → Nuevo proyecto → pega este archivo (Code.gs) y Index.html.
 *  2. Cambia MANUAL_URL por la dirección de GitHub Pages.
 *  3. Implementar → Nueva implementación → Tipo: Aplicación web
 *     · Ejecutar como: Yo · Quién tiene acceso: según a quién vayas a enviar el enlace.
 *  4. Comparte la URL /exec que te da Google.
 */
const MANUAL_URL = 'https://javiermora1990-code.github.io/r-inox-manual-3d/';

function doGet() {
  const page = HtmlService.createTemplateFromFile('Index');
  page.manualUrl = MANUAL_URL;
  return page
    .evaluate()
    .setTitle('Systema Safety — Manual de Montaje 3D · Ref. R-INOX')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setFaviconUrl(MANUAL_URL + 'brand/systema-safety-icon.svg');
}
