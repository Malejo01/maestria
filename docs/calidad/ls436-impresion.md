# LS436 · Impresión

Parte de lo que ya hacían LS206, LS376 y LS387 (ver `ls376-impresion.md`, que incluye LS387):
- LS206: tarea y examen impresos con `<main>` como raíz (accesibilidad, no papel).
- LS376: `print:hidden` en barra, botones y avisos; `break-inside-avoid` en preguntas, filas y renglones de la clave; `break-before-page` entre hojas; `break-after-avoid` en los `h2` del informe del grupo; impresión siempre en modo claro (`ImpresionEnClaro`); sin `bg-` en tarea, tarea de a una e informe del grupo.
- LS387: flotantes (toaster, barras, diálogos, feedback, cookies) con `print:hidden`; el informe de la familia sin `print:bg-white` literal.

## Revisado y qué faltaba

| Regla | Estado | Qué se hizo |
|---|---|---|
| Pregunta con sus opciones no se parte | Ya estaba (`break-inside-avoid` en cada `li`) | Nada |
| Títulos no quedan solos al pie | Faltaba: solo los `h2` del informe del grupo | `break-after-avoid` en todos los `h1`-`h3` de las 4 hojas (examen/tarea: 3, tarea de a una: 2, diagnóstico: 2, informe del grupo: el `h1`) |
| Tablas repiten el encabezado | Faltaba: único `<thead>` (informe del grupo) sin nada | `className="table-header-group"` (Tailwind: `display: table-header-group`) |
| Filas no se parten | Ya estaba | Nada |
| Sin fondos que gasten tinta | Ya estaba en tarea, tarea de a una e informe; el informe de la familia pasa sus cajas a `superficie-tarjeta` | Nada. En `diagnostico-impreso.tsx` los `bg-` están en el cargador previo (`CargarImpreso`, de pantalla), no en la hoja |
| Enlaces | No hay enlaces en las hojas: todos los `Link` («Volver», «Imprimir») están dentro de `print:hidden` | La guardia exige que sigan así o muestren su URL |
| Letra legible | Faltaba: la tabla del informe del grupo usaba `nota` (12,5 px = 9,4 pt) | Pasa a `cuerpo-s` (14 px = 10,5 pt). El resto del cuerpo ya era `cuerpo`/`cuerpo-s`; `nota` queda en rótulos y ayudas |

Nada de valores nuevos: solo clases de Tailwind y de tokens ya existentes.

## Guardia

`tests/lib/papel.ts` (analizador con el compilador de TS) + `tests/papel.test.ts`: motivos `titulo-solo-al-pie`, `tabla-sin-encabezado-repetido`, `fila-que-se-parte`, `enlace-en-papel`, `letra-chica-en-tabla`. 6 autotests más una pasada por cada hoja (4). `CargarImpreso` (la pantalla previa) se ignora por nombre. Se vio en rojo: sobre los archivos de `HEAD` marca los 3+2+2 títulos y, en el informe del grupo, el `thead` y la letra de la tabla.

## Dudas

- No se imprimió en un navegador: `break-after-avoid` e y el `thead` repetido varían por navegador (Firefox y Chrome repiten el `thead`; Safari lo hace desde hace años pero sin garantía con filas altas).
- El informe de la familia (`/informe/[token]`) usa `cuerpo-s` y `nota` en etiquetas; no se cambió.
- `nota` sigue en ayudas y rótulos de una línea dentro de las hojas (p. ej. «unir», «ordenar»): son 9,4 pt; si Mauro quiere 10 pt mínimos también ahí, es cambiar a `cuerpo-s`.
