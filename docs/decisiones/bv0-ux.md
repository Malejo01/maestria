# BV0 · Propuesta de ux-ui para el portal del instituto (consejo del 19/12)

Propuesta de `ux-ui` sobre el código, sin capturas. El lead la adopta como guía de BV3 a BV6 (ver «Decisiones del consejo» en el [informe](../informes/loop-2026-12-19.md)). Personas: Rectora (58, Android 390 px, Matemática), Secretaria (40, escritorio 1280, Ciencias Sociales con TP), Mauro en el proyector (1366×768).

## Hallazgo que condiciona todo
En `app/(app)/autodidacta/[id]/page.tsx`, sin `materia.hizoDiagnostico` la pantalla muestra solo el diagnóstico: «Practicá lo que quieras» y el TP quedan ocultos. **Con `materia.portal`, `PracticarAMedida` va primero y el diagnóstico es una tarjeta opcional al final.** El invitado no tiene barra (`lib/navegacion.ts`, `entradas: []`): el «Volver a <instituto>» es la única vuelta a la portada y tiene que verse.

## 1. Portada `/i/[slug]`
- Una columna (`max-w-xl` en el celular, `max-w-3xl` en 1280), sin barra.
- Arriba, sin scroll a 390: `h1` con el nombre (`titulo-l`), descripción (`cuerpo-s text-texto-suave`, hasta 3 líneas) y «Practicá con los programas de tus materias. No hace falta cuenta.»
- Carreras → años → materias: acordeón de dos niveles. Carrera = botón de ancho completo, 44 px, contador «12 materias», `aria-expanded`/`aria-controls`; con una sola carrera arranca abierta. Año = encabezado fijo («1.er año», «2.º año»). Materia = tarjeta-enlace con nombre y `nota` «5 unidades · 32 temas». Sin pestañas.
- Buscador solo con más de 8 materias: `input type=search`, etiqueta «Buscá tu materia»; filtra y abre las carreras con coincidencias; sin resultado: «No encontramos «{q}». Probá con otra palabra.»
- Vacío: «Todavía no hay materias cargadas. Volvé en un rato.» Error de carga: `CargaFallida`. La válvula apagada es la 404 de siempre.

## 2. Entrar sin cuenta
- El nombre se pide al tocar una materia, no antes: diálogo sobre la portada con el foco en el campo. Título «¿Cómo te llamás?», ayuda «Solo para que veas tu progreso. No hace falta cuenta.», campo «Tu nombre» (`autoComplete="given-name"`, `enterKeyHint="go"`), botón «Entrar a {materia}», link discreto «Ya tengo cuenta» (Google).
- Errores: vacío «Escribí tu nombre para seguir.»; red «No pudimos entrarte. Probá de nuevo.»; tope por IP «Hay muchas entradas desde esta conexión. Probá en unos minutos.»
- Con la cookie, sin diálogo: el toque va directo. Arriba de la portada, «Hola, {nombre}» y «¿No sos vos? Empezar de nuevo» (BY7; antes «No soy {nombre}»: borra la cookie y vuelve a pedir el nombre; clave en una compu compartida o el proyector).
- Empujón «Guardá tu progreso con Google. Si cerrás el navegador, no lo perdés.» con «Guardar con Google»: banner liviano (`border-borde bg-superficie-suave`) en la materia, **solo después de la primera práctica terminada**, se cierra con una X por sesión, nunca bloquea.

## 3. La materia en modo portal (`materia.portal`)
- Se sacan: pase (`PaseConCodigo` y «gratis, quedan N»), `CompartirConProfe`, `Encuesta`, `CambiarFechaDelExamen`, fecha y `ComoTeFue`, `SemanaDelFinal`, plan por día / «Para hoy» / `RepasarHoy`, simulacros (o plegados al final), `CambiarNombre`.
- Orden: «‹ Volver a {instituto}» (arriba a la izquierda, en lugar del volver a `/autodidacta`; 44 px; `truncate` con `aria-label` completo) → `h1` → `PracticarAMedida` completo (sin scroll a 390 junto al `h1`) → «Lo que sabés» / «Lo que tenés que reforzar» si hay datos → `ProgresoPorUnidad` → tarjeta opcional «¿Querés saber por dónde empezar?» con «Hacer el diagnóstico (5 min)».
- En `PracticarAMedida`, a la vista: alcance «Todo el programa» · «Una unidad» · «Un tema»; «Cuestionario» o «Trabajo práctico»; cantidad 5/10/20 (si no entra a 390×844, plegada en «Más opciones»); botón «Empezar a practicar» o «Armar el trabajo práctico».
- En el resultado del cuestionario o del TP: botón secundario «Elegir otra materia». En `/autodidacta` («Mis materias») del invitado, el mismo «Volver a {instituto}».

## 4. Vista docente de ejemplo (1366×768, lo primero que se recorta)
- Cartel fijo arriba (`bg-accion-tenue`, AA, < 40 px, sticky): «Ejemplo: así vas a ver a tus alumnos. Los nombres y los números son inventados.»
- Materias: grilla de 3 tarjetas (nombre, «2 cursos · 58 alumnos», barrita de alumnos con tema flojo).
- Curso («2.º año A»): resumen en una fila («Temas más flojos del curso: …») y tabla densa de 8 alumnos sin scroll: Alumno · «Practicó» («12 prácticas») · «Última vez» («hace 2 días») · chips «5 bien» «3 regular» «2 flojos» con texto (tokens `logrado-fondo`, `flojo-fondo`); orden por defecto: el que más necesita ayuda; ordenable.
- Ficha del alumno: panel lateral de ~420 px sobre la tabla (nombre, cuánto practicó, temas con su nivel, «Conviene repasar: {tema}»). Migas «Seguimiento › {materia} › {curso}».

## Accesibilidad para todo el portal
Foco visible con tokens; acordeón con botones reales; diálogo con foco atrapado y vuelta del foco; animaciones con Framer Motion y `useReducedMotion()`; 44 px en todo lo que toca la rectora; solo pares de contraste de `app/tokens.css`.
