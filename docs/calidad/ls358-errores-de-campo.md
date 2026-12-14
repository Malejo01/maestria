# LS358 · Errores de los campos de formulario

Contrato que se revisó en cada formulario con un campo que puede dar error: (1) el campo dice `aria-invalid`; (2) el mensaje es su descripción (`aria-describedby`); (3) si el error se detecta al enviar, el foco va al campo.

## Estado encontrado

22 archivos con `<form>` u `onSubmit`. Ya cumplían (1), (2) y (3): alta de alumno (`agregar-alumno`, con foco al primer error en el orden del formulario), preparación (`editor-preparacion`), unirse a un grupo (`link-de-grupo`), preparar (`empezar-con-el-programa`), el autodidacta (`autodidacta/page`), la bienvenida y el ingreso con mail (que usa el `Campo` del sistema, que ya enlaza todo).

## Reales, corregidos (6 formularios)

| Formulario | Qué faltaba | Ahora |
|---|---|---|
| Código del grupo (`campo-codigo`, pantalla de entrada) | Ya tenía (1) y (2); al enviar con el botón el foco quedaba en el botón | El foco vuelve al campo |
| «¿Cómo hago…?» (`como-hago`) | Una pregunta vacía o demasiado larga mostraba un aviso suelto, sin (1), (2) ni (3) | `aria-invalid`, el aviso describe al campo, foco al campo; escribir limpia el error |
| Ficha pedagógica del alumno (`ficha-pedagogica`) | Sin nombre: (1) sí; el aviso estaba en una región aparte, no asociada; sin foco | El aviso describe al campo y el foco va al nombre |
| Código de descuento (`resumen-de-pago`) | «Código no válido» estaba en una región aparte, sin (1) ni (2) | `aria-invalid` y el motivo describe al campo |
| Cambiar la fecha del examen (`cambiar-fecha-del-examen`) | El error del servidor era un `alert` suelto | `aria-invalid`, descripción y foco al campo |
| Cambiar el nombre de la materia (`cambiar-nombre`) | Tenía descripción de la ayuda, pero no del error ni (1) ni foco | `aria-invalid`, el error se suma a la descripción y foco al campo |

Un test por formulario en `components/errores-de-campo.test.tsx` (seis casos, todos en rojo antes del cambio).

## Revisados y sin cambio (la guardia lista sus razones)

Formularios de admin (`acreditar-plan`, `codigos`, `gasto-anuncios`: el error del servidor es del formulario entero), `compartir-informe` (error de la acción), `ficha-alumno` (el cuadro de contexto sólo falla al guardar, sin validación), `subir-programas` (una lista de archivos con error), los filtros GET del embudo del admin, y `feedback-button`: la validación «Contanos qué pasó» es inalcanzable porque «Enviar» está deshabilitado con la descripción vacía.

El alta de materia (`teacher-subject-wizard`) no tiene un campo con mensaje propio: lo que falta se dice en el pie, en una región viva, y «Siguiente» queda deshabilitado; no hay envío con error. Lo mismo la tarea.

## Guardia

`tests/errores-de-campo.test.ts`: todo archivo con formulario, campo nativo y mensaje de error (`role="alert"` o `text-flojo`) tiene que traer `aria-invalid` y `aria-describedby`, o usar `Campo`, o estar en la lista de excepciones con su razón (se verifica que cada una siga siendo necesaria). Con autotest de la regla. Es una guardia gruesa: mira el archivo, no cada campo; el foco lo prueban los tests de cada formulario.

## Sobre `ErrorDeCampo` (LS335)

`components/docente/error-de-campo.tsx` está en la rama de LS335, no en `loop4`: acá no existe. Los seis casos no lo necesitaban (ya tenían un nodo de mensaje, al que se le puso `id`); si LS335 se mergea antes, se puede cambiar el `<p id role="alert">` de `como-hago`, `cambiar-fecha` y `cambiar-nombre` por ese componente sin cambiar nada más.

## Para Mauro

Sin textos nuevos.
