# LS471 · Campos obligatorios (WCAG 3.3.2 y 1.3.1)

## El patrón del repo

El patrón visible es el **inverso**: lo opcional lo dice en la etiqueta («Código de descuento (opcional)», «Nota para el alumno (opcional)», «Más datos (opcional)»…, ver `lib/textos.ts`); lo que no lo dice es obligatorio. Hay un único asterisco, el de «Nombre de la carrera» en `curriculum-selector.tsx` (con `aria-hidden`, sin leyenda). No se inventó otro patrón y no se tocó la parte visible: lo que faltaba era la marca para el lector de pantalla.

## Barrido

Había 9 campos marcados (`required` o `aria-required`) y muchos formularios que validan el vacío al enviar sin marcarlo. Se marcaron con `aria-required="true"` (los que ya tenían `required` nativo se dejaron):

| Formulario | Campo |
| --- | --- |
| Link de un grupo (`link-de-grupo.tsx`) | tu nombre |
| Agregar alumno (`agregar-alumno.tsx`) | materia (lista), nombre de la materia nueva, año |
| Mis tareas del alumno (`mis-aulas.tsx`) | código del grupo |
| Entrada con código (`campo-codigo.tsx`) | código del grupo |
| Ingreso con email (`ingreso-con-email.tsx`) | email y código de 6 dígitos |
| Armar una materia (`paso-materia.tsx`) | nombre de la materia |
| Editar una guardada (`editar-guardada.tsx`) y traer de examen viejo (`traer-de-examen-viejo.tsx`) | respuesta numérica; respuesta esperada de la corta |
| Cuestionario (`numeric-input.tsx`, `short-answer-input.tsx`) | la respuesta (no se puede saltear una pregunta) |
| Cantidad de preguntas (`quiz-mode-dialog.tsx`) | cantidad |
| «¿Cómo hago…?» (`como-hago.tsx`) | qué querés hacer |

## Al revés: `required` que en realidad es opcional

Se revisaron los 9 `required` nativos contra su ruta: crear código (la ruta exige `codigo`), gasto en anuncios (`semana` y `montoArs` son obligatorios en el esquema de zod; la campaña, que es opcional, no lleva `required`), acreditar plan (la fecha solo aparece al elegir «hasta una fecha»), nombre de la materia propia, fecha del examen, nombre del alumno. Ninguno estaba de más.

## Guardia

`tests/campos-obligatorios.test.ts` (compilador de TypeScript, sobre el JSX real):

1. un campo con validación (declara `aria-invalid`, recibe `error` en `Campo` o spread de `propsDeError`) tiene `required`/`aria-required`, o figura en `VALIDADO_PERO_OPCIONAL` con motivo y cantidad exacta (la lista solo puede achicarse): la fecha del examen en `/preparar` (una de dos vías), «otro» y la fecha de la preparación, la nota para el alumno, el contexto del alumno, el código de descuento, el código de la bienvenida, el límite de intentos y la respuesta numérica de la edición del revisor (se valida el formato, no que esté lleno);
2. nunca `aria-required="false"`;
3. un campo obligatorio no dice «(opcional)» en su etiqueta (se resuelve el texto de `etiqueta`/`aria-label` contra `lib/textos.ts`).

Rojo comprobado quitando una marca.

## Para Mauro

- Sin textos nuevos ni cambios visibles.
- Propuesta: el repo marca lo opcional («(opcional)») y deja lo obligatorio sin marca, salvo el asterisco de la carrera del selector. Si preferís una marca para lo obligatorio, habría que elegir una (por ejemplo, asterisco con una línea «* obligatorio» al principio del formulario) y aplicarla a todo; no lo hice sin tu decisión.
- El selector de nivel de «Agregar alumno» es un grupo de opciones (`role="group"`): no admite `aria-required` y su obligatoriedad hoy solo se anuncia en el mensaje de error («Elegí el nivel.»).
