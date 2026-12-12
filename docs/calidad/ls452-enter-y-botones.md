# LS452 · Enter y los botones dentro de formularios (12/12/2026)

Barrido con el compilador de TypeScript (AST) sobre todos los `.tsx` de `app/` y `components/`.

## Resultado del barrido

1. **`<button>` / `<Button>` sin `type` dentro de un `<form>`: ninguno.** El `Boton` del sistema ya trae `type="button"` por defecto (`components/sistema/boton.tsx`); el `Button` de shadcn no trae `type`, pero ninguno está dentro de un formulario. Hoy no hay nada que corregir; la guardia evita que vuelva.
2. **Campo de texto + botón con `onClick`, sin `<form>`:** salieron 23 archivos. Se revisaron y se cambiaron los claros:

| Dónde | Antes | Ahora |
|---|---|---|
| Unirse a un grupo con el código (`components/alumno/mis-aulas.tsx`) | `onKeyDown` con Enter + botón con `onClick` (Enter durante una composición de teclado también lo disparaba) | `<form onSubmit>` con botón `type="submit"`; sin `onKeyDown` |
| Separar un tema en varios (`components/docente/separar-tema.tsx`) | Enter en un tema no hacía nada | `<form onSubmit>`: Enter guarda (con menos de dos temas no guarda); «Quitar» y «Cancelar» siguen siendo `type="button"` |
| Importar de Moodle, título de la tarea (`components/docente/importar-de-moodle.tsx`) | Enter en el título no hacía nada | `<form onSubmit>`: Enter guarda (sin materia elegida no hace nada) |
| Crear un grupo (`components/docente/grupo/crear-grupo.tsx`) | Enter con `onKeyDown`, también durante una composición | igual, pero con `!isComposing` (no se pasó a form: el campo vive en un diálogo y lo envuelve en otras cosas) |

3. **Enter en un `<textarea>`:** ninguno lo usa para mandar. El único que maneja Enter es el campo de una línea del admin (`campo-de-una-linea.tsx`), y lo **bloquea** (no hay saltos de línea en un nombre).

Los demás archivos de la lista quedan como excepciones **con motivo** en `tests/enter-y-botones.test.ts` (`SIN_FORMULARIO`). Son de tres clases: el campo no envía nada (copiar link, filtros en vivo, combobox), editores de varios campos con «Guardar» aparte donde Enter en un campo suelto no debe guardar, y diálogos de varias secciones. Los que dicen «pendiente de decidir» (armar diagnóstico, correcciones, selector de currículo, compartir una tarea, modo y cantidad de preguntas, etc.) los revisé por dentro solo en parte: conviene que producto decida si Enter debe mandar (LS452b).

## Guardia

`tests/enter-y-botones.test.ts` (4 tests): botones sin `type` dentro de un form; campo de texto con botón de acción sin `<form>` fuera de la lista; la lista no guarda archivos que ya no hacen falta y cada uno trae su motivo; ningún textarea maneja Enter por su cuenta.

## Tests

- Nuevos: `components/docente/separar-tema.test.tsx` (3: Enter guarda, «Quitar» no manda, con menos de dos temas Enter no guarda); un caso en `components/docente/importar-de-moodle.test.tsx` (envío con y sin materia).
- Cambiado: `components/alumno/mis-aulas-codigo.test.tsx` (doble Enter en el código manda un solo pedido): pasó de `fireEvent.keyDown` a Enter real con `user-event`, que dispara el envío implícito del formulario.
- No corrí los tests nuevos en rojo antes del cambio (la forma de las pruebas ya dependía del `<form>`).
- `npx vitest run … --maxWorkers=2` sobre lo tocado (26 archivos, 167 tests): verde. `tsc` y `eslint` limpios.
