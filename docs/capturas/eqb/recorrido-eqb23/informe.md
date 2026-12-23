# Recorrido EQB23 · 22/12 · Primera vez, docente particular (persona Mónica)

Staging en :3400, usuario `eqb-nueva-1`, 390 × 844 (pasos 1 a 6) y 1280 × 800 (pasos 2, 3 y 6). La generación se simuló en el navegador (`page.route` de `/api/generate-quiz`, como `e2e/ayudas.ts`). No se mandaron mails ni se usó IA real. Ninguna pantalla pidió pagar.

**Resultado: la docente llega sola de punta a punta** (materia, tarea, mandarla, alumno). No hay P0. Hay 1 P1, 6 P2 y 6 P3.

- **axe** (WCAG 2.1 AA, claro): sin serios ni críticos en ninguna de las pantallas medidas.
- **Consola e hidratación:** sin errores ni avisos en ninguna pantalla, a 390 ni a 1280. Sin respuestas HTTP de 400 o más.
- **Aparte:** el indicador de desarrollo de Next tapaba «Hoy» en la barra inferior. Es solo de desarrollo; lo oculté desde la captura 27.
- **No probado:** recorrido completo con teclado, `prefers-reduced-motion`, modo oscuro, y «Hoy» vacío de primera vez a 1280 (la cuenta ya tenía datos).

## P1

### 1. «Link de eqb-Julia (solo suyo)» no copia ni manda: abre la pantalla del alumno, y no es solo suyo
- **Dónde:** Mis alumnos y ficha, 390 y 1280. `33-mis-alumnos-390.png`, `34-link-solo-suyo-390.png`, `57-ficha-1280.png`, `38-link-abierto-por-la-docente-390.png`.
- **Ve:** un botón con ícono de «abrir». Al tocarlo se abre otra pestaña con «Te invitó Nueva Docente EQB · ¿Sos alguno de estos? Soy eqb-Julia Recorrido».
- **Frena:** quiere reenviar el link y aparece en la pantalla de su alumna, con un botón para entrar como ella. «Hoy» pregunta «¿Le reenviás el link?» y «Ver su link» (`50-hoy-1280.png`) la lleva a la ficha, donde está el mismo botón. Además el destino es `/aula/BYGE9C`, el mismo que «Copiar link de la materia (para todos)».
- **Propuesta:** en `components/docente/mis-alumnos.tsx` (línea 517) y `ficha-invitacion.tsx` (185), reemplazar el `EnlaceExterno` por los dos botones que ya usa `agregar-alumno.tsx`: «Mandarle el link» (WhatsApp) y «Copiar el link». Quitar «(solo suyo)» de `lib/textos.ts` (550 y 878): `Copiar el link de ${nombre}` / `Copiar su link`.
- Esfuerzo S. Impacto alto.

## P2

### 2. La guía da «Mandáselo a tu alumno» por hecho sin ningún alumno
- **Dónde:** éxito de «Mandar la tarea» y «Hoy», 390. `24-mandada-link-390.png`, `28-guia-3de5-390-full.png`.
- **Ve:** «Pasales el link para que entren. Quien ya está en la materia la ve en Mis tareas», con 0 alumnos. En «Hoy», paso 4 tildado y paso 2 «Falta».
- **Frena:** cree que ya se la mandó a alguien. El diálogo no le dice que agregue a su alumno.
- **Propuesta:** con 0 alumnos, `lib/textos.ts` (~1384): `La tarea ya está lista. Pasale este link a tu alumno: entra con su nombre y la ve.`, más un botón secundario `Agregar alumno`. En `lib/onboarding-docente.ts`, contar «asignar» como hecho solo si además hay un alumno o una invitación. Por lectura de código, no visto en pantalla: el `sinObjetivo` de ese paso dice «Mandar a mi grupo» también para particular.
- Esfuerzo S/M. Impacto alto.

### 3. El foco se pierde al armar el temario
- **Dónde:** Crear materia, paso 3, 390. `12-materia-unidad-sumada-390.png`.
- **Ve / mide:** después de «Sumar toda la unidad» el botón se deshabilita y el foco cae en `body`. Al pasar de paso, el foco queda en «Continuar», deshabilitado (`09-materia-paso2-390.png`).
- **Frena:** con teclado o lector de pantalla vuelve al principio.
- **Propuesta:** al sumar, mover el foco al título «Tu temario» (`tabIndex={-1}`); al cambiar de paso, al «Paso N de 4». Hay un patrón en `components/sistema/foco-tras-quitar.tsx`.
- Esfuerzo S. Impacto medio.

### 4. Después de crear la materia, «Armar la tarea» aparece scrolleada
- **Dónde:** 390. `14-materia-creada-390.png`.
- **Ve:** el título y las pestañas quedan arriba, fuera de pantalla. No hay aviso de «materia creada».
- **Frena:** no sabe dónde quedó.
- **Propuesta:** enfocar el H1 con `preventScroll` y subir a `top: 0`; un `Aviso` de `components/sistema/aviso.tsx`: `Materia creada. Ahora elegí los temas de tu primera tarea.`
- Esfuerzo S. Impacto medio.

### 5. Palabras que no son de una particular
- **Dónde y captura:**
  - «Buscando tus grupos…» al abrir «Ver link de la materia» (`35-link-materia-390.png`).
  - El alumno lee «Tu docente ya te sumó al grupo» y «Al entrar al grupo aceptás» (`38-...`).
  - «Armá y revisá un cuestionario» (guía, `05b-...`).
  - «arma los cuestionarios» y «los cuestionarios se parecen a tus clases» (Crear materia, paso 4, `13-...`).
  - «Práctica de invitados» (`41b-...`).
- **Propuesta (`lib/textos.ts`):**
  - 1729: `Buscando tu link…`
  - 157: `Tu docente ya te anotó con tu nombre. Tocá el tuyo para entrar.`
  - 292: `Armá y revisá una tarea`
  - 1160: `...orientan a MaestrIA cuando arma las tareas de la materia.`
  - 1175: `...las tareas se parecen a tus clases.`
  - 5844 y 5847, para particular: `Práctica sin cuenta` / `Dejar que tus alumnos practiquen el temario`.
- Esfuerzo S. Impacto medio.

### 6. «Ver quién la hizo» abre una pantalla de curso y la respuesta queda abajo
- **Dónde:** 390 y 1280. `41b-quien-hizo-390-full.png`, `60-quien-hizo-1280.png`.
- **Ve:** primero «Tu link para alumnos», «Matemática» dos veces, «Armar diagnóstico» como primario, tarjetas de números, pestañas, «Promedio: — · Desde: — · Hasta: —». «Quién hizo» está al final. «Temas (0)».
- **Frena:** con un alumno, preguntó una cosa y recibe una pantalla entera.
- **Propuesta:** con `tareaDe` en la URL, poner el panel «Quién hizo» primero y plegar «Tu link»; ocultar las filas con `—`. Sin entregas: `eqb-Julia todavía no la hizo.` y el botón `Mandarle el link`.
- Esfuerzo M. Impacto medio.

### 7. La ficha vacía no dice que ya tiene una tarea esperando, y el link de la materia se contradice
- **Ficha** (`37b-ficha-390-full.png`): la tarea se mandó, pero solo ofrece «Mandarle una tarea que ya tengo» y «Armarle una tarea nueva», más «Armar diagnóstico» como segundo primario. **Propuesta:** un renglón `Ya le mandaste 1 tarea. La va a ver cuando entre.` y «Armar diagnóstico» con la variante secundaria de `components/sistema/boton.tsx`.
- **Link de la materia** (`36-link-grupo-390.png`): «Todavía no entró nadie. Hay 1 invitado que todavía no entró.» y «Los cursos son para clases en una escuela… ¿Das clases en un curso?». **Propuesta:** `eqb-Julia todavía no entró.` (1722) y quitar el párrafo de cursos en modalidad particular (2575).
- Esfuerzo S. Impacto medio.

## P3

8. **El botón de comentarios tapa texto a 390** (Banco, segunda pregunta; guía de «Hoy»): `40-banco-390.png`, `05-hoy-vacio-recarga-390.png`. Propuesta: `pb-20` al contenido, u ocultarlo mientras se hace scroll.
9. **Salto de ancho a 1280:** las pestañas van de borde a borde en Armar (x=32) y centradas en Banco (x=192): `52-armar-1280.png`, `58b-banco-tildada-1280.png`. Propuesta: el mismo `max-w` en las dos.
10. **Crear materia a 390:** la «X» se va con el scroll y queda cortada (`09b-materia-elegida-390.png`). Propuesta: cabecera `sticky top-0 bg-background`.
11. **«Para hoy» de una cuenta recién creada** muestra «Tenés 1 aviso sin leer», que son las novedades de noviembre (`05b-...`, `29-avisos-390.png`). Propuesta: no contar las novedades anteriores al alta.
12. **Pantalla en blanco al elegir la modalidad**, a los 2 s del clic (`03-elegido-particular-390.png`). Puede ser la compilación de desarrollo: falta medirlo con build. Si se repite, mostrar `components/sistema/cargando.tsx`.
13. **Parecen deshabilitados** «Descargar», «Duplicar para otro alumno» y «Quitar la tarea» (gris suave): `41-quien-hizo-390.png`. Propuesta: `text-texto` en lugar de `text-texto-suave`.


## Lo que anda bien
- Bienvenida y modalidad: dos decisiones, texto claro, foco en el título.
- «Generar» sin materia explica qué es una materia y ofrece «Crear materia» (`06-...`). Ningún paso obliga a volver atrás.
- Crear materia termina directo en Armar, con la materia elegida.
- Los botones deshabilitados dicen qué falta.
- Revisá y aprobá: foco al título, «Deshacer» recibe el foco al quitar, barra fija con contador.
- El grupo se crea solo, sin nombrarlo, y el mensaje de WhatsApp viene armado.
- Agregar alumno: un campo, error claro y link al instante.
- Mis tareas dice «Mandada a eqb-Julia Recorrido».

## 3 cambios de mejor impacto/esfuerzo
1. **H1:** «Mandarle el link» y «Copiar el link» en lugar de abrir la pantalla del alumno.
2. **H2:** no tildar «Mandáselo» sin alumno y ofrecer «Agregar alumno» al mandar.
3. **H5:** sacar «grupo» y «cuestionario» de lo que ven la particular y su alumno.

## Creado en staging (usuario `eqb-nueva-1`, rol docente, modalidad particular)
| Qué | Id |
|---|---|
| Materia Matemática (Secundario, 3er Año, unidad «Álgebra y Funciones», 3 temas) | 4376 |
| Grupo de la materia, código `BYGE9C` | 1279 |
| Tarea «Matemática · Función y 2 temas más · 22/12», 5 preguntas, mandada | 1906 (asignación 1512) |
| Tarea «… 22/12 (2)», 4 preguntas, guardada sin mandar | 1907 |
| Alumno invitado «eqb-Julia Recorrido», todavía no entró | invitación 1349 |

No se creó ninguna cuenta de alumno ni diagnóstico.
