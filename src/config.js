// Exact geometric dimensions and constants for Systema Safety Ref. R-INOX
// Units: meters (1 unit = 1 meter)

export const FRAME_W = 1.50; // 1.50 m centerline width
export const FRAME_H = 1.00; // 1.00 m centerline height
export const TUBE_D = 0.0424; // Ø 42.4 mm stainless steel handrail tube
export const TUBE_R = TUBE_D / 2; // 0.0212 m
// Corners are mitre-cut at 45° and welded (see geometry/frame.js); no bend radius.

// Elevate frame cleanly above dark studio floor so bottom closure + cutter have clearance
export const FRAME_CENTER_Y = 0.78;
export const TOP_Y = FRAME_CENTER_Y + FRAME_H / 2; // 1.28 m
export const BOTTOM_Y = FRAME_CENTER_Y - FRAME_H / 2; // 0.28 m
export const LEFT_X = -FRAME_W / 2; // -0.75 m
export const RIGHT_X = FRAME_W / 2; // +0.75 m

export const INNER_W = FRAME_W - 2 * TUBE_R; // 1.4576 m
export const INNER_H = FRAME_H - 2 * TUBE_R; // 0.9576 m
export const INNER_TOP_Y = TOP_Y - TUBE_R; // 1.2588 m
export const INNER_BOTTOM_Y = BOTTOM_Y + TUBE_R; // 0.3012 m
export const INNER_LEFT_X = LEFT_X + TUBE_R; // -0.7288 m
export const INNER_RIGHT_X = RIGHT_X - TUBE_R; // +0.7288 m

// Vertical 60° diamond mesh geometry (exact 1 : sqrt(3) ratio)
// Even rows (0, 2, ..., 12): 16 ferrules (top & bottom rows end in 16 eyelets)
// Odd rows (1, 3, ..., 11): 17 nodes (15 interior ferrules + 2 outer side vertices)
export const N_EVEN_COLS = 16;
export const N_ODD_COLS = 17;
export const N_ROWS = 6; // 6 full diamonds tall (13 staggered rows: 0..12)
export const TOTAL_FERRULE_ROWS = N_ROWS * 2 + 1; // 13 rows (r = 0..12)

// Exact half-diamond margin on left & right: 16 * DIAMOND_W + 2 * (DIAMOND_W / 2) = INNER_W
export const DIAMOND_W = INNER_W / 17; // 85.74 mm
export const DIAMOND_H = DIAMOND_W * Math.sqrt(3); // 148.51 mm -> exact 60.00° vertical angle
export const HALF_DW = DIAMOND_W / 2; // 42.87 mm (exact half-diamond side margin)
export const HALF_DH = DIAMOND_H / 2; // 74.25 mm

export const MESH_W = N_EVEN_COLS * DIAMOND_W; // 1.3718 m
export const MESH_H = N_ROWS * DIAMOND_H; // 0.8911 m

// Cable & ferrule dimensions (AISI 316 Ø 2 mm, optically calibrated for crisp 1080p readability)
export const CABLE_R = 0.00125;
export const SPIRAL_CABLE_R = 0.00145;
export const FERRULE_LEN = 0.0115; // 11.5 mm oval vertical sleeve
export const FERRULE_RX = 0.0038; // Oval half-width (holds 2 parallel cables side by side)
export const FERRULE_RZ = 0.0023; // Oval half-depth
export const EYELET_HEIGHT = 0.0185; // Top & bottom U-loop height above outermost ferrules

// Timeline duration (58 seconds exact)
export const TOTAL_DURATION = 58.0;

export const CHAPTERS = [
  {
    id: 'intro',
    label: 'Intro',
    start: 0,
    end: 5,
    kicker: 'SYSTEMA SAFETY · REF. R-INOX',
    title: 'REDES DE ACERO INOXIDABLE · MANUAL DE MONTAJE',
    subtitle: 'Malla flexible AISI 316 con diamantes verticales a 60° y enhebrado perimetral en espiral.'
  },
  {
    id: 'step1',
    label: '1 · Replanteo',
    start: 5,
    end: 11,
    kicker: 'PASO 1 DE 6 · 05–11 s',
    title: 'Paso 1 — Medición y replanteo',
    subtitle: 'Verificación de ancho (1,50 m) y alto (1,00 m) del marco Ø 42,4 mm. Presentación de la red flexible.'
  },
  {
    id: 'step2',
    label: '2 · Esquinas',
    start: 11,
    end: 18,
    kicker: 'PASO 2 DE 6 · 11–18 s',
    title: 'Paso 2 — Fijación inicial (4 esquinas)',
    subtitle: 'Sujeción con 8 bridas temporales (2 por esquina) manteniendo separación uniforme de medio diamante.'
  },
  {
    id: 'step3',
    label: '3 · 4 Lados',
    start: 18,
    end: 25,
    kicker: 'PASO 3 DE 6 · 18–25 s',
    title: 'Paso 3 — Fijación de los 4 lados',
    subtitle: 'Colocación perimetral de bridas mientras la malla despliega su apertura homogénea de 60°.'
  },
  {
    id: 'step4',
    label: '4 · Espiral',
    start: 25,
    end: 39,
    kicker: 'PASO 4 DE 6 · 25–39 s',
    title: 'Paso 4 — Enhebrado en espiral (tensión unidireccional)',
    subtitle: 'Cable perimetral alrededor del tubo y a través de cada ojal manteniendo siempre la misma dirección.'
  },
  {
    id: 'step5',
    label: '5 · Sin Bridas',
    start: 39,
    end: 45,
    kicker: 'PASO 5 DE 6 · 39–45 s',
    title: 'Paso 5 — Retirada de bridas temporales',
    subtitle: 'Extracción secuencial de todas las bridas. La red queda sustentada únicamente por el cable perimetral.'
  },
  {
    id: 'step6',
    label: '6 · Corte',
    start: 45,
    end: 53,
    kicker: 'PASO 6 DE 6 · 45–53 s',
    title: 'Paso 6 — Corte al ras y acabado',
    subtitle: 'Corte limpio del excedente al ras del casquillo de cierre con cizalla, evitando filamentos afilados.'
  },
  {
    id: 'outro',
    label: 'Cierre',
    start: 53,
    end: 58,
    kicker: 'MONTAJE COMPLETADO · 53–58 s',
    title: 'Instalación finalizada · Ref. R-INOX',
    subtitle: 'Tensión uniforme a 60° y acabado seguro en acero inoxidable AISI 316.'
  }
];
