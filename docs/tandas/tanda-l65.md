# Tanda L65 · Llegar al 9/1 con lo que venden los anuncios probado (equipo A)

Fecha: 30/12/2026. Sale de [publicidad-enero-2027.md](publicidad-enero-2027.md) (N3, N5, N6), [roadmap.md](../roadmap.md), la cola de `trabajo-continuo.md` §3 (rama `tanda-bj/00-encargo`) y el [informe del loop](../informes/loop-2026-12-19.md).

**Ningún ítem espera una decisión de Mauro**, escribe en producción ni usa IA real, y ninguno toca las áreas de B (el alumno dentro de la app fuera del portal y de autodidacta, accesibilidad, deuda técnica). Lo que aparezca ahí va a `para-equipo-b`. Sin migraciones. Sale de `loop10/pre` si su PR todavía no está en `main`.

| Orden | Ítem | Antes de |
|---|---|---|
| 1 | L65-1 Ensayo de H1–H4 | 9/1 |
| 2 | L65-2 Vuelta de ux-ui por los tres recorridos de anuncio | 9/1 |
| 3 | L65-3 Rendimiento de las páginas de anuncio | 9/1 |
| 4 | L65-4 Cobertura del banco de las materias del anuncio | 9/1 |
| 5 | L65-5 Ensayo del primer informe del lunes | 18/1 |
| 6 | L65-6 Lo previo de LTI | 18/1 |

1 a 3 van en serie sobre las mismas páginas (primero se ensaya, después se arregla, al final se mide). 4, 5 y 6 van en paralelo.

## L65-1 · Ensayo de H1–H4 en staging

- **Qué:** correr juntos, sobre el build de la rama a publicar, los recorridos de los anuncios (`l61-h2-docente-nueva`, `l61-autodidacta-desde-alumnos`, `l61-landings`, `l62-anuncio-en-instagram`, `l62-c16-pixel`, `bu1-pixel`, `br2-entrar-por-el-link`, `k20-cargar-a-mano`, `l63-h2-con-fallas`) y dejar una hoja de revisión para el sábado 9/1.
- **Por qué ahora:** N3: si falta un hito, MaestrIA no se prende. Desde que se escribieron esos recorridos cambiaron el ingreso, `/profes`, el mandar tareas y los precios.
- **Archivos:** `docs/anuncios/revision-9-1.md`, los specs de `e2e/` que hayan quedado viejos; los arreglos de producto que salgan, cada uno con su test.
- **Aceptación:** todos en verde a 390 y 1280, sin avisos de error ni errores de consola; la hoja dice, por hito, qué quedó probado en staging y qué solo pueden mirar Mauro o Claude en producción (píxel real, emails, banco).
- **Verificación:** `E2E_BASE=http://localhost:3100 npx playwright test <los nueve> --workers=1`, con la generación simulada.

## L65-2 · Vuelta de ux-ui por los tres recorridos

- **Qué:** docente particular desde `/profes` y `/profes/a1–a3`, autodidacta desde `/alumnos`, alumno desde el link del portal; a 390 y 1280, y con el agente de usuario de Instagram, TikTok y WhatsApp. Arreglar lo alto; lo demás, anotarlo.
- **Por qué ahora:** `trabajo-continuo` §3.4, y es lo que van a ver quienes lleguen del anuncio desde el 11/1.
- **Archivos:** `components/profes/`, `components/portal/`, `app/(portal)/`, `app/(entrada)/`, `components/autodidacta/`, `app/(app)/autodidacta/`, `components/docente/` (solo el camino de la primera tarea), `lib/textos.ts` (textos en Borrador).
- **Aceptación:** ningún hallazgo alto abierto; cada arreglo con test; nada de lo que dice un anuncio del [kit](../anuncios/kit-2026-12.md) queda sin poder hacerse. No se toca el orden de «Así te ve tu docente» (C42) ni el texto de consentimiento.
- **Verificación:** capturas de antes y después, `npx vitest run <archivos tocados>` y las guardias de `tests/`.

## L65-3 · Rendimiento de las páginas de anuncio

- **Qué:** volver a medir `/profes`, `/profes/a1–a3`, `/alumnos`, `/institutos`, `/preparar` y la portada del portal después de L63 y L65-2, y arreglar lo que pase la meta.
- **Por qué ahora:** la medición anterior (LCP 1,05–1,43 s, peor 2,1 s) es de antes de las imágenes para celular y los cambios de L63; con anuncios pagos, cada segundo se paga.
- **Archivos:** las páginas de arriba, `public/profes/`, `scripts/qa/medir-lcp.mjs` si le faltan rutas.
- **Aceptación:** LCP de 2,5 s o menos en todas, en frío a 390 con red lenta; ninguna pesa más que antes sin motivo anotado; el píxel sigue sin cargarse fuera de C16.
- **Verificación:** `npm run build`, `next start`, `node scripts/qa/medir-lcp.mjs --rutas=...` y `node scripts/qa/peso-de-pagina.mjs`; la tabla queda en el informe.

## L65-4 · Cobertura del banco de las materias del anuncio

- **Qué:** un script de solo lectura que diga, por programa y unidad, cuántas preguntas sirven por tema y en qué temas una práctica de 5 o de 10 todavía iría a la IA.
- **Por qué ahora:** H3 (banco suficiente en Matemática de secundaria). El análisis de K21 se hizo a mano y hay que repetirlo después de cada armado; además dice dónde se va el gasto de IA del piloto (ux81-2 cubre desde 5 preguntas).
- **Archivos:** `scripts/cobertura-del-banco.ts` y su test. Reusa `soloLectura` y `argumentosConEntorno` de `scripts/medir-banco-del-programa.ts`. No arma nada.
- **Aceptación:** staging por defecto; solo `SELECT` en transacción de solo lectura; imprime cantidades por unidad y tema, sin enunciados ni datos de usuarios; cuenta solo lo que se le puede servir a un alumno (misma regla que la práctica).
- **Verificación:** `npx vitest run scripts/cobertura-del-banco`, `npx tsc --noEmit` y una corrida en staging. La de producción la hace Claude.

## L65-5 · Ensayo del primer informe del lunes

- **Qué:** correr el resumen de los lunes contra datos ficticios de una semana de anuncios (incluidos cero registros, un ángulo sin gasto cargado y registros en el borde del domingo, hora argentina) y agregar una línea «mirar» cuando un ángulo gastó y no trajo ningún registro, aunque no llegue al tope de pausa. La regla de N5 no cambia.
- **Por qué ahora:** el 18/1 sale el primer informe y con él se pausan ángulos; N10 pide avisar si un anuncio gasta sin traer registros.
- **Archivos:** `lib/resumen-del-lunes.ts`, `lib/resumen-del-lunes.l62d.test.ts`, `scripts/qa/resumen-del-lunes.ts`.
- **Aceptación:** con los tres casos, la salida dice lo mismo que N4 y N5; sin gasto cargado no recomienda pausar ni subir; sin nombres ni emails.
- **Verificación:** `npx vitest run lib/resumen-del-lunes` y una corrida en staging.

## L65-6 · Lo previo de LTI 1.3

- **Qué:** L64-0a (Moodle local) y L64-0d (textos en borrador) de [tanda-l64-lti13-plan.md](tanda-l64-lti13-plan.md).
- **Por qué ahora:** LTI empieza el 18/1 (N6) y estos dos no dependen de ninguna respuesta.
- **Archivos:** `docs/lti/`.
- **Aceptación y verificación:** las de L64-0a y L64-0d. Si la máquina no tiene Docker, se escribe la guía, se marca «sin probar» y queda para probar antes del 18/1.

## Fuera de la tanda

- Lo que está en «Para Mauro» del informe.
- El armado del banco en producción (O5, lo hace Claude).
- BS5 (Sentry y CSP) y partir `lib/textos.ts`: son de B desde el 11/1.
- `/cursos` para el 15/2: va en la tanda siguiente.
