# LS461 · La ayuda al día (12/12/2026)

Se revisaron los 17 artículos de `content/ayuda/` contra `lib/textos.ts` y contra los ítems de la noche. Solo se corrigió lo que decía algo falso o desactualizado. No se agregaron artículos ni se cambió el tono.

**Aviso de rama:** la rama de este ítem se creó sobre 4ffc0f12, que no tenía el lote 80b (LS409, LS413, LS430, LS436, LS441, LS444, LS446). La revisión se hizo leyendo `lib/textos.ts` de `origin/loop4/integracion` (6911cd35). La guardia nueva pasa contra los textos de las dos puntas (se probó con ambas).

## Lo que se corrigió

Cuatro artículos tenían nombres de la pantalla que ya no existen, de antes de esta noche. Los ítems de la noche en sí no obligaron a tocar casi nada (ver más abajo).

| Artículo | Decía | Ahora dice | Por qué |
|---|---|---|---|
| `cargar-el-programa.md` | Sección «Tu arranque»: tres pasos («Subí tu programa», «Pedime que te lo cargue», «Revisá y aprobá tu primer cuestionario», «Mandáselo a 2 alumnos») y una captura | Sección «Tus primeros pasos»: los cinco pasos reales (Cargá tu temario, Agregá un alumno, Armá y revisá un cuestionario, Mandáselo a un grupo o a tu alumno, Mirá cómo le fue a un alumno), «Mostrame dónde» y dónde se reabre la lista; sin la captura | `PRIMEROS_PASOS` (AM7) reemplazó al arranque; «Pedime que te lo cargue» ya no existe en ningún texto de la app |
| `cargar-el-programa.md` | La materia de ejemplo «la borrás con un botón» | «la borrás con **Borrar el ejemplo** (te pide confirmar antes)» | LS444: borrar confirma |
| `armar-una-tarea.md` | **Asignarle una tarea** | **Mandarle una tarea** | El botón de la ficha se llama así |
| `diagnostico.md` | **Armar diagnóstico o práctica**; **Sus prácticas** | **Armar diagnóstico**; **Lo que hizo** | Los rótulos reales de la página del grupo y de la ficha |
| `grupos-y-alumnos.md` | «Si nadie practicó, **Copiar el link para WhatsApp** y reenviás la última tarea» | Si todavía no entraron: **Ver su link** / **Ver sus links**; si ya entraron: **Copiar el recordatorio para WhatsApp** o **Abrir WhatsApp** | LS153 cambió esos botones |
| `repartir-la-practica.md` | **Armar las prácticas** | **Armar la práctica** (una sola) o **Armar las 3 prácticas** (con el número que corresponda) | El botón lleva la cantidad |

## Qué pasó con los ítems de la noche

| Ítem | ¿La ayuda decía algo falso? |
|---|---|
| LS444 (borrar con confirmación y nombre) | Solo la materia de ejemplo; corregido. El resto de los artículos no describe borrados. |
| LS446 (cambios sin guardar) | Ninguno lo menciona. |
| LS413 (contador de caracteres y topes) | Ninguno cita límites de longitud. |
| LS408 / LS430 (errores con otro texto) | La ayuda no cita ningún mensaje de error de la API. |
| LS452 (Enter en unirse con código) | Ningún artículo describe cómo se manda el código. |
| LS441 (fechas en 24 h) | Ningún artículo muestra horas. |
| LS436 (impresión) | Los botones de `imprimir-una-tarea.md` coinciden con la pantalla; los saltos de página no se mencionan. |
| LS409 (diagnóstico grande) | «Integral: hasta 40 preguntas» sigue siendo cierto (`MAX_INTEGRAL = 40`); la ayuda no promete nada sobre fallos. |

## Para decidir

- **Captura faltante:** `public/ayuda/arranque.png` muestra el panel viejo («Tu arranque»). Saqué la imagen del artículo; el archivo sigue en `public/`. Hace falta una captura de «Tus primeros pasos» si se quiere volver a ilustrar la sección (se saca con `scripts/capturas.mjs`).
- No revisé las capturas del resto de los artículos (no se pueden comparar con texto).

## Guardia

`tests/ayuda-al-dia.test.ts`: cada **negrita** y cada «cita» de `content/ayuda/*.md` tiene que estar entera en `lib/textos.ts` (igual, o como el principio o el final de un texto armado con un número o un nombre). Lo que no es un texto de la pantalla va en `NO_ES_PANTALLA`, con motivo (énfasis, ejemplos con nombres inventados, menús de Moodle y del celular). Otra prueba avisa si una excepción ya no aparece en la ayuda. Lo comprobé con la versión de `lib/textos.ts` de `origin/loop4/integracion` y con la de esta rama.

## Novedades que sugiero (sin tocar `content/novedades`; lo decide Mauro)

Para docentes, en una entrada «Lo nuevo de diciembre»:
- **Borrar pide confirmar** y dice qué se pierde (tarea, materia, grupo, banco, gasto, invitación): LS444.
- **Aviso de cambios sin guardar** al salir de correcciones, informe, ficha, asistente de materia y revisión: LS446.
- **Contador de caracteres** en los campos con tope (nombre de grupo y materia, devoluciones, informe, nota): LS413.
- **Errores con palabras de la pantalla** (grupo, tarea, materia) y sin tecnicismos: LS408 y LS430.
- **Enter manda** al unirse con un código y en importar y separar temas: LS452.
- **Fechas y horas siempre en 24 h**, con la hora de Argentina: LS441.
- **Impresos**: los títulos no quedan solos al pie de la hoja y el encabezado de la tabla del informe se repite en cada hoja: LS436.
- **Diagnósticos grandes**: los pedidos de más de 12 preguntas se arman en partes y ya no se cortan: LS409.

## Tests

`npx vitest run tests/ayuda-al-dia.test.ts lib/ayuda.test.ts tests/xss.test.ts --maxWorkers=2`: 3 archivos, 63 tests en verde. tsc y eslint limpios.
