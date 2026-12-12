# LS432 · Propósito de los campos (WCAG 1.3.5) e idioma

Rama `ls/ls432-proposito-e-idioma` (sobre `ls/ls422-tablas`).

## Propósito de los campos

Se leyeron con el compilador de TS los 150 `input`/`textarea` (y los `Input`, `Textarea` y `Campo` del sistema) de `app/` y `components/`.

- **Los de la propia persona ya estaban bien:** el mail de ingreso (`autoComplete="email"`, `type="email"`, `inputMode="email"`), el código de un solo uso (`one-time-code`) y el nombre de quien entra con el link de un grupo (`name`). No hay campos de teléfono, de contraseña ni de pago en la app.
- **Los demás no son un dato de quien escribe** (el nombre de una materia, de un grupo, de un alumno que carga la docente, un código, el título de una tarea, una respuesta, un buscador, un enlace) y 79 no declaraban nada: el navegador podía ofrecer el nombre o el mail de la persona en un campo que pide otra cosa (era el caso de «Cambiar nombre» de la materia, ya visto en LS382b).
- **Cambio:** `autoComplete="off"` en esos 79 campos de 39 archivos (codemod con el compilador de TS). Quedaron fuera los que no son de texto (fechas, números, casillas), los de solo lectura y los envoltorios que pasan sus props tal cual (`components/ui/input.tsx`, `ui/textarea.tsx`, `sistema/campo.tsx`).

## Idioma

- `<html lang="es">` pasa a `lang="es-AR"` en el layout raíz y en el de error global (`app/global-error.tsx`). El `locale` de las metadatos ya era `es_AR`.
- Textos en inglés en pantalla: solo dos, los encabezados de la tabla de costo de IA de `/admin/ai-usage` («Tokens in», «Tokens out»). Se tradujeron («Tokens de entrada», «Tokens de salida») en vez de marcarlos con `lang="en"`: no son frases en inglés que haya que conservar. «Moodle GIFT» es un nombre propio y no se marca. Los tipos de pregunta se muestran en español.
- Las preguntas de las materias de idiomas son contenido de la docente o de la IA, dinámico: no se puede marcar en el código.

## Guardia

`tests/proposito-e-idioma.test.ts` (10 pruebas, con el compilador de TS): todo campo de texto declara `autoComplete`; mail y teléfono llevan su token; el mail de ingreso es `email` y el nombre del link del grupo es `name`; los campos de nombre de materia, de alumno y de grupo son `off`; solo hay tokens válidos; `lang="es-AR"` en los dos layouts; ningún texto de interfaz en inglés fuera de un elemento con `lang`. Con autotest del lector y sin lista de excepciones (vacía).

## Para decidir

- `autoComplete="off"` no impide que el gestor de contraseñas de algún navegador ofrezca autocompletar en un campo de texto; para la guardia alcanza con declarar el propósito.
- La detección de inglés es por palabras frecuentes (`the`, `your`, `please`, `tokens in/out`…); un texto en inglés sin esas palabras pasa. Solo cubre el texto escrito en JSX, no el que sale de `lib/textos.ts`.
- No se probó con un navegador ni con un gestor de contraseñas.
