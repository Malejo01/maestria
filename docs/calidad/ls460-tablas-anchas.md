# LS460 · Tablas y planillas anchas a 390 px

## Qué había

`Desplazable` (LS160) ya hacía lo difícil: contenedor con `overflow-x-auto`, flecha de «hay más a la derecha» y, con `etiqueta`, región con nombre y `tabIndex={0}` con foco visible. Faltaba que **todas** las tablas lo usaran y que se exigiera. Inventario de las 22 `<table>` de `components/` y `app/`:

| Tabla | Antes | Ahora |
|---|---|---|
| 14 tablas (admin, ficha del alumno, alumno en el grupo, tabla de cursos, `mis-alumnos`, planilla del grupo) | `Desplazable` (2 sin nombre) | `TablaConScroll` (todas con nombre) |
| Planilla de una tarea | `div` con `overflow-auto` sin nombre ni foco | `TablaConScroll` (nombre: el título de la tabla) |
| Importar alumnos (vista previa) | `div` con `overflow-auto` sin nombre ni foco | `TablaConScroll` |
| Costo de IA (`ai-usage`), tabla de hitos del embudo | `div` con `role="region"` armado a mano | `TablaConScroll` (sin flecha antes) |
| Reporte de diagnóstico del curso (aciertos por tipo) | **tabla suelta**, sin nombre ni caption: en 390 px podía desbordar la página | `TablaConScroll` + `<caption>` (texto nuevo) |
| Calendario de exámenes | grilla de 7 columnas `table-fixed` | excepción: entra en 390 px |
| Planes (`/precios`) | `hidden sm:block` | excepción: en el celular son tarjetas |
| Informe para imprimir | hoja impresa | excepción: es papel |

## Lo nuevo

`components/sistema/tabla-con-scroll.tsx`: `TablaConScroll({ etiqueta, primeraFija?, className?, children })`, sobre `Desplazable` (no lo duplica).
1. Desborda dentro de su propio contenedor, nunca la página (`max-w-full overflow-x-auto`, `min-w-0`).
2. Región con nombre (`role="region"` + `aria-label` = `etiqueta`, **obligatoria**), `tabIndex={0}`, foco visible con el anillo `foco` del sistema.
3. `primeraFija`: la primera columna queda `sticky left-0` con `bg-superficie-tarjeta` (token). Se usa en **`mis-alumnos`** (columna Alumno) y **`tabla-de-cursos`** (columna Curso). Las planillas del grupo y de una tarea ya tenían su columna y su encabezado fijos (`CLASES_DE_TABLA`, contenedor `overflow-auto` de 70 vh): pasan ese contenedor por `className` y no usan `primeraFija`.
4. Pista de «hay más»: la flecha de `Desplazable`, que aparece solo mientras hay contenido a la derecha. El sistema no usa degradés ni sombras, así que no se agregó ninguno.

## Decisiones

- Las tablas de admin (docentes sobre el tope, topes por plan, gasto de IA, embudo, opiniones, salud) **no** fijan la primera columna: su rótulo es corto, y fijarla sobre el fondo de página (no de tarjeta) se vería distinto. Si querés fijarla, es agregar `primeraFija` y revisar el fondo.
- `primeraFija` aplica a la primera celda de **cada** fila, encabezado incluido, con el fondo de la tarjeta: los renglones con fondo propio (hover, rayado) taparían un fondo distinto. Hoy ninguna de las dos tablas que la usan lo tiene.
- La flecha no cambia para el teclado ni para el lector: sigue siendo `aria-hidden`.
- Texto nuevo para aprobar: `REGIONES.aciertosPorTipo(unidad)` = «Aciertos por tipo de pregunta: {unidad}» (nombre de la región y caption de la tabla del reporte de diagnóstico).

## Guardia

`tests/tablas-anchas.test.ts` (8 pruebas, con el compilador de TypeScript y autotest): toda `<table>` es descendiente de `TablaConScroll` o está en la lista con motivo (3, sin sobrantes); todo `TablaConScroll` tiene `etiqueta` no vacía; ninguna tabla va en un `Desplazable` pelado; las planillas de alumnos fijan la columna del nombre; el componente usa solo tokens. `components/sistema/tabla-con-scroll.test.tsx` (4): región con nombre, `tabindex=0`, foco visible, `primeraFija` con fondo de token, `className` pasado.

## Sin verificar

No se miró en un navegador ni en un celular real: desplazamiento horizontal, sticky de la primera columna sobre filas con `border-collapse` (en `mis-alumnos` la línea de separación de la primera celda puede no acompañar el scroll) y foco visible. Lo más para mirar a 390 px: `/teacher` (Mis alumnos), `/teacher/grupo/:id` (planilla y planilla de una tarea), `/teacher/diagnostico` (reporte), `/admin/embudo`.
