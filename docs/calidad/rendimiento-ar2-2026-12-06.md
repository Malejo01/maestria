# Rendimiento en celular de las rutas del loop (AR2, 06/12/2026)

Build de producción contra staging (`scripts/qa/prod-contra-staging.mjs`, :3100), `scripts/qa/rendimiento-celular.mjs` (Chromium móvil, CPU × 4, red 4G lenta, mediana de 3), **con la máquina libre** (sin dev servers ni agentes corriendo). Sesiones: docente Irina (`stg-user-0008`) y alumna Sofía, con cookie armada con `isOnboarded: true`. Milisegundos salvo CLS y KB.

| Ruta | FCP | LCP | TBT | CLS | JS KB | Puntaje |
|---|---|---|---|---|---|---|
| `/teacher` («Hoy», primera visita con la oferta de la demo) | 1040 | **4868** | 955 | **0,201** | 465 | 52 |
| `/teacher?seccion=alumnos&vista=alumnos` | 988 | 988 | 834 | 0,014 | 466 | 80 |
| `/teacher/calendario` | 1000 | **5624** | 770 | 0,029 | 411 | 61 |
| `/teacher/banco` | 1040 | 1040 | 802 | 0,123 | 417 | 77 |
| `/teacher/grupos/<id>` | 1032 | **5496** | 965 | 0,107 | 469 | 56 |
| `/teacher/alumnos/<id>` (ficha) | 992 | 992 | 812 | 0,010 | 505 | 81 |
| `/aulas` (alumna) | 1056 | 1064 | 1071 | 0,010 | 553 | 77 |
| `/practicar` (alumna) | 1088 | 1088 | 853 | 0,010 | 437 | 80 |
| `/history` (alumna) | 964 | 964 | 947 | 0,092 | 424 | 77 |

**LCP ≤ 2,5 s en 6 de 9.** Las tres que no llegan tienen la misma causa: el elemento más grande llega **del cliente después de un fetch**.
- `/teacher`: en la primera visita, la tarjeta «Mirá cómo funciona en 2 minutos» (oferta de la demo, AN2), que espera `/api/teacher/ejemplo` y `localStorage`. Sin la oferta, AQ1 midió 1,4 s. En AR2 se acortó su texto y el aviso del ejemplo bajó debajo de los accesos (no alcanzó).
- `/teacher/calendario`: la lista o el mes se arman después de leer `/api/teacher/alumnos`.
- `/teacher/grupos/<id>`: el informe del grupo se pide desde el navegador.

**Pendiente (para la próxima tanda):** llevar esas primeras lecturas al servidor como hizo AQ1 con «Hoy» y `/practicar` (o pintar la oferta de la demo desde el servidor con un esqueleto del mismo alto), y bajar el TBT (~0,8–1 s en todas: ~450 KB de JS).
