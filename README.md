# Systema Safety — Manual de Montaje 3D · Ref. R-INOX

Animación web 3D cinematográfica en **Three.js + GSAP** que muestra paso a paso el montaje de una red flexible de acero inoxidable **AISI 316** (`Ref. R-INOX`) con diamantes verticales a **60°** y terminaciones de ojal de acero (*eyelet-end*).

## Cómo ejecutarlo

Desde esta carpeta (`C:\Users\javie\Documents\r-inox-manual-3d`):

```powershell
npm install
npm run dev
```

Abre en el navegador: **http://localhost:5173**

Para generar el paquete de producción (`dist/`):

```powershell
npm run build
```

## Controles y atajos de teclado

| Atajo / Control | Acción |
| --- | --- |
| `Espacio` | Reproducir / Pausar |
| `H` | **Modo Cine limpio** (oculta la barra inferior para grabar pantalla manteniendo los rótulos) |
| `Shift + H` | Ocultar también los rótulos HUD |
| `0` – `6` | Saltar directamente a Intro o a los Pasos 1–6 |
| `R` | Reiniciar desde `00.0 s` |
| `3D Libre` / Doble clic | Pausar y explorar la escena libremente con el ratón (`OrbitControls`) |

## Guion técnico (58 segundos)

- **00–05 s · Intro:** Plano macro sobre el tubo superior Ø 42,4 mm, ojales *eyelet-end* y malla tensada a 60°.
- **05–11 s · Paso 1 — Medición y replanteo:** Cotas 3D de Ancho (`1,50 m`) y Alto (`1,00 m`) + entrada de malla flexible recogida.
- **11–18 s · Paso 2 — Fijación inicial (4 esquinas):** 8 bridas temporales (2 por esquina) manteniendo holgura uniforme de `½ diamante`.
- **18–25 s · Paso 3 — Fijación de los 4 lados:** Colocación perimetral de bridas y apertura progresiva a diamantes de `60°`.
- **25–39 s · Paso 4 — Enhebrado en espiral:** *Dolly* macro estable siguiendo el cable perimetral unidireccional por el centro de cada ojal *eyelet-end*.
- **39–45 s · Paso 5 — Retirada de bridas temporales:** Retirada secuencial de todas las bridas, quedando la red sustentada por la espiral y el casquillo de cierre inferior.
- **45–53 s · Paso 6 — Corte al ras y acabado:** Cizalla de mangos rojos cortando los cabos excedentes al ras del casquillo de cierre.
- **53–58 s · Cierre:** Retroceso general cinematográfico + tarjeta final `systēma SAFETY · Ref. R-INOX · www.systemasafety.com`.

## Estructura de archivos

- `index.html` — Estructura del visor 16:9, rótulos HUD y controles.
- `src/styles.css` — Estilos del viewport 16:9, modo cine (`H`) y paleta corporativa.
- `src/config.js` — Dimensiones exactas del marco (`1,50 × 1,00 m`, `Ø 42,4 mm`), rombos a 60° y capítulos.
- `src/materials.js` — Entorno de estudio procedural con softboxes, textura trenzada 7×7, inox cepillado *seamless* y materiales PBR.
- `src/geometry/frame.js` — Marco tubular de acero inoxidable con codos limpios en las 4 esquinas.
- `src/geometry/meshNet.js` — Malla paramétrica flexible a 60°, casquillos ovalados interiores y terminaciones estampadas *eyelet-end*.
- `src/geometry/cableTies.js` — Bridas temporales rectas y tensas apoyadas sobre la «V» del casquillo.
- `src/geometry/spiralCable.js` — Cable perimetral en espiral unidireccional remuestreado por longitud de arco + casquillo de cierre y sobrantes cortables.
- `src/geometry/dimensions.js` — Cotas 3D animadas (`1,50 m`, `1,00 m`, `½ diamante`).
- `src/geometry/cutter.js` — Cizalla cortacables articulada de acero oscuro y mangos rojos.
- `src/timeline.js` — Timeline maestro GSAP de 58 s y coreografía de cámara.
- `src/main.js` — Motor Three.js, iluminación de estudio y controles interactivos.
