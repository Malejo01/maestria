# LS412 · Errores de formulario accesibles

Regla: un campo con validación lleva `aria-invalid` mientras hay error y `aria-describedby` apuntando al mensaje (que sigue
describiendo también lo que ya describía: ayuda, aviso); al enviar con un error, el foco va al campo; un obligatorio lo dice
con `aria-required` (o en el label), no solo con un asterisco de color.

Ya cumplían: `agregar-alumno` (todos sus campos), `cambiar-nombre`, `cambiar-fecha-del-examen`, `campo-codigo`, el nombre de
`link-de-grupo`, la fecha de `autodidacta` y de `empezar-con-el-programa`, `editor-preparacion`, y `components/sistema/campo.tsx`
(que lo hace solo).

## Helper

`lib/campo-con-error.ts` (con test): `propsDeError(idDelCampo, error, ...otrosDescritos)` devuelve `aria-invalid` y `aria-describedby`
(sumando el id del error a los ya existentes) e `idDelError(id)`. Para los campos que ya existían con su propia estructura; los
formularios nuevos conviene que usen `Campo`.

## Lo que faltaba y se arregló (un test por caso)

| Formulario | Qué pasaba | Qué se hizo |
| --- | --- | --- |
| Crear grupo (`crear-grupo.tsx`) | «Elegí la materia» / «Ponele un nombre» salían en un aviso suelto, sin unirse a nada y sin foco. | El nombre lleva `aria-required`, `aria-invalid` y el aviso como descripción, con foco; el de materia describe al grupo de botones y lleva el foco al primero. El error se va al corregir. |
| Crear materia («Me preparo solo», `autodidacta/page.tsx`) | Con el nombre vacío, «Crear» no hacía nada (un `return` mudo). | Texto nuevo `AUTODIDACTA.faltaNombre`, unido al campo, con foco; `aria-required`. |
| Sumarme con un código (`mis-aulas.tsx`) | «Código incompleto» era un aviso (toast) que se va solo y no se une al campo. | Se dice junto al campo (región viva siempre montada), con `aria-invalid`, descripción y foco. Reusa `ENTRADA.codigo.incompleto`. |
| Reportar un problema (`feedback-button.tsx`) | «Contanos qué pasó» y el error del envío sin unirse a la descripción. | `aria-required`, `aria-invalid`, descripción y foco en el campo. |
| Código de descuento (`resumen-de-pago.tsx`) | Ya tenía `aria-invalid` y descripción; faltaba el foco. | El foco vuelve al campo cuando el código no sirve. |
| Importar alumnos (`importar-alumnos.tsx`) | El aviso del archivo (Excel, muy grande, ilegible) no se unía al campo. | `aria-invalid` y descripción en el selector de archivo (conservando «Subir») y foco. |
| Mandar la tarea (`share-quiz-dialog.tsx`) | «Tiene que ser un número mayor que cero» salía al pie, lejos del campo, aunque las opciones estuvieran cerradas. | Junto al campo de intentos, con `aria-invalid`, descripción (conserva la ayuda), abre las opciones y da el foco. |
| Contexto del alumno (`ficha-alumno.tsx`) | Si no se guardaba, el campo no lo decía. | `aria-invalid` y descripción al mensaje, que sigue siendo la región viva. |
| Carrera (`curriculum-selector.tsx`) | «Nombre de la carrera *» solo con un asterisco de color. | `aria-required` en el campo y el asterisco `aria-hidden`. |

## Guardia

`tests/campos-con-error.test.ts` recorre con el compilador de TypeScript todos los `.tsx` de `app/` y `components/` (menos `components/ui/`) y
exige que cada `<input>`, `<textarea>` o `<select>` de texto declare `aria-invalid` (o reciba un spread, como `{...propsDeError(...)}`).
Lo que no, está anotado archivo por archivo con cuántos campos y el motivo (filtros, panel de admin, respuestas del alumno, solo lectura,
edición sin validación propia…). Un campo nuevo sin `aria-invalid`, o uno más en un archivo anotado, hace fallar la prueba; si un archivo
anotado ya cumple, también (para que la lista no se pudra). La guardia detecta que el atributo esté; que el error se muestre bien lo prueba cada formulario.

## Queda fuera

- `traer-de-examen-viejo` e `importar-de-moodle` tienen validaciones al enviar (archivo, materia, respuesta vacía) que hoy se dicen en un aviso del formulario;
  el botón queda apagado y explica por qué, así que casi no se llega a ellas. No se unieron a cada campo.
- Los formularios de `components/admin/` no se tocaron.
- `perfil`: no hay un formulario de perfil propio con validación en `components/` ni `app/` (el cambio de nombre es `cambiar-nombre`, que ya cumplía).

## Para Mauro

Texto nuevo: `AUTODIDACTA.faltaNombre` = «Ponele un nombre a la materia.» (lib/textos.ts). El «Código incompleto» de «Sumarme a otro grupo» pasó de un aviso
(«Tiene que tener 6 caracteres.») a `ENTRADA.codigo.incompleto(6)` («El código tiene 6 caracteres. Fijate si te falta alguno.»), el mismo que ya usa el campo de código de la entrada.
