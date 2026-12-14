# LS455 · El teclado del celular, segunda pasada

Parte de LS382 (`ls382-teclado-movil.md`), que ya había dejado bien los códigos, el mail, la respuesta numérica del quiz y los buscadores. Esta pasada inventaría con el compilador de TypeScript los 132 campos de texto de `components/` y `app/` (sin casillas, radios, archivos, fechas ni rangos) y cierra lo que quedaba.

## Cómo está resuelto cada tipo de dato

| Dato | Teclado | Dónde se resuelve |
|---|---|---|
| Respuesta numérica del quiz, notas, montos | `type="text"` con `inputMode="decimal"` (acepta coma decimal) | `numeric-input.tsx`, `correcciones`, `editar-guardada`, `traer-de-examen-viejo`, `gasto-anuncios`. No se usa `type="number"`: varios navegadores rechazan la coma. |
| Enteros (edad, cantidad de preguntas, intentos, cupos, porcentajes, meses, cursos) | `type="number"` con `inputMode="numeric"` | Ya estaba en `ficha-pedagogica`, `quiz-mode-dialog`, `share-quiz-dialog`. **Nuevo** en `admin/codigos` (3 campos) y `admin/acreditar-plan` (cursos). |
| Mail | `type="email"`, `inputMode="email"`, `autoComplete="email"` | `ingreso-con-email` (el único campo de mail de la app). |
| Códigos (grupo, descuento, admin, campaña) | `autoCapitalize="characters"`, `autoComplete="off"`, `spellCheck={false}` | 7 campos. **Nuevo**: la campaña de `admin/gasto-anuncios`. |
| Nombres propios | `autoCapitalize="words"` | **Nuevo** en el nombre del alumno (`agregar-alumno`), del alumno en la ficha (`ficha-pedagogica`), del invitado (`link-de-grupo`, que ya tenía `autoComplete="name"`) y el nombre de la carrera (`curriculum-selector`). |

## `enterKeyHint`

- «search» en todos los buscadores (ya estaba; ahora lo exige la guardia para todo `type="search"`).
- «go» en los campos que mandan con Enter: códigos, ingreso, nombre del invitado y, **nuevo**, el nombre del grupo (`crear-grupo`).
- «done» al final de un formulario: **nuevo** en la nota de `admin/codigos` y `admin/acreditar-plan`, el monto de `gasto-anuncios`, el «escribir un tema» del temario (que agrega con Enter) y como valor por defecto de `campo-de-una-linea` (un renglón que bloquea Enter: la tecla dice «Listo»).
- «next» en la campaña y el código de los formularios de admin con varios campos.
- **«send» no se puso en ningún lado**: el chat de ayuda (`como-hago`) es un buscador (queda «search») y el reporte (`feedback-button`, `contar-como-le-fue`) son `textarea`, donde Enter hace un renglón nuevo; «send» ahí le mentiría a la persona. La guardia prohíbe «send» y «go» en `textarea`.
- Formularios largos del docente (`teacher-quiz-review`, wizard del temario, `agregar-alumno`): sin `enterKeyHint`; el valor por defecto («siguiente») es el correcto.

## Lo que no se tocó

- `type="number"` sigue en los 7 campos de enteros: ningún test ni validador pide otra cosa, y no necesitan coma. Si algún día uno acepta decimales, la guardia exige pasarlo a `text` + `decimal`.
- Filtros de «Mis materias», nombre de la tarea, nombre de la materia y títulos libres: oraciones, no nombres propios; quedan con la mayúscula inicial por defecto.
- «Año de la carrera» (`curriculum-selector`) es texto libre («1er año», «3.º»): no es un número.

## Guardia

`tests/teclado-ls455.test.ts` (10 pruebas, con autotest): todo `type="number"` declara `inputMode`; ningún `decimal` es `type="number"`; todo mail es `type="email"` + `inputMode="email"`; todo campo de código apaga autocompletar y corrector; todo `autoComplete="name"` lleva `words` y los 4 campos de nombre listados no pierden el suyo; todo campo con `onKeyDown` de Enter declara `enterKeyHint`; los valores son válidos y los buscadores dicen «search»; ningún `textarea` dice «send» o «go»; y todo campo cuyo id o etiqueta dice mail, edad, cantidad, monto, cupo o código declara su teclado (lista con motivo, hoy vacía). Complementa `tests/teclado-movil.test.ts` (LS382).

## Para verificar a mano

Con un celular o con las herramientas del navegador en modo móvil: los 3 campos numéricos de `/admin/codigos` abren el teclado numérico; el nombre del alumno en «Agregar alumno» arranca con mayúscula en cada palabra; la campaña de gasto sale en mayúsculas sin corrector.
