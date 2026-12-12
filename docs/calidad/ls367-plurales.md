# LS367 · Plurales armados a mano en `lib/textos.ts`

Helper que ya existía: `contar(n, 'singular', 'plural')` (`lib/textos.ts`), que da «1 unidad», «3 unidades». Se usó ese; no se creó otro.

Se revisaron los ~280 textos con un número delante de un sustantivo en plural (`${n} alumnos`, `${n} preguntas`…) que no tenían ya un chequeo `=== 1` o `contar`. La gran mayoría no puede valer 1: son constantes de plan o de configuración (`cupoGratis`, `alumnosPorBloque`, `tope`, minutos del simulacro), textos de la forma «N de M …» (donde el plural va con el total), variantes pensadas para varios («varios», «muchos», «Ver los N …» solo con más de 6 elementos, `hace N días` desde 2 días, `Rinde en N días` desde 2) o ya tenían su rama singular.

## Corregidos (con test en `lib/textos-plurales.test.ts`)

| Texto | Antes | Ahora (con 1) |
|---|---|---|
| `FICHA_ALUMNO.planilla.intentos` | «1 intentos» | «1 intento» |
| `FICHA_ALUMNO.planilla.verTodo` | «Ver todo (1 intentos)» | «Ver todo (1 intento)» |
| `LECTURA_DE_ARCHIVO.avisos.vistaPrevia` | «1 unidades y 1 temas listos para revisar.» | «1 unidad y 1 tema listos para revisar.» |
| `LECTURA_DE_ARCHIVO.guia.resumen` | «Vista previa: 1 unidades y 1 temas.» | «Vista previa: 1 unidad y 1 tema.» |
| `MIS_TAREAS_ALUMNO.secciones.armandoAviso` | «Armando tus 1 preguntas y revisando que las respuestas estén bien.» | «Armando tu pregunta y revisando que la respuesta esté bien.» |
| `MIS_TAREAS_ALUMNO.secciones.llegaronMenos` | «Te armamos 1 preguntas de 5» | «Te armamos 1 pregunta de 5» |

## Revisados y dejados (el número no puede ser 1, o ya hay rama singular)

`MIS_ALUMNOS.sugerencia.inactivo` (solo desde 3 días, `DIAS_PARA_SUGERIR`), `AVISOS.dias` y `horaRelativa` (1 día es «ayer»), `CALENDARIO_DE_EXAMENES.faltan` (1 día es «Mañana»), `Rinde en N días`, `FICHA_ALUMNO.verTodos` (solo con más de 6 temas), `BUSCADOR_DE_LA_BARRA.verLosAlumnos` (solo con más del límite), `INICIO_DOCENTE.*.muchos`, `REPORTE_DOS.varios`, `BANCO.llegaron` (solo desde el mínimo de preguntas), `AUTODIDACTA.empezarSimulacro`, `SIMULACRO` (tamaños fijos del simulacro).

## Dudosos

| Texto | Duda |
|---|---|
| `AUTODIDACTA.cuantas(n)` y `MODO_Y_CANTIDAD.atajo(n)` | `n` sale de una lista de atajos de cantidad; si algún día hay un atajo de 1 pregunta, saldría «1 preguntas». Hoy los valores son mayores a 1. |
| `FICHA_ALUMNO.veces(n)` | Se llama solo con `veces > 1` (`errores-del-alumno.tsx`): correcto. `SALUD.errores.veces` (admin) ya tiene su rama singular. |
