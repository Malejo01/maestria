# Verificación de EQC8.1 y 8.3, y los «hay que verlo» del triage

26/12, :3400, 390x844 y 1280x800, datos `eqc-h-` (borrados). Sin IA.

## Lo que falla

No encontré P1 ni fallas en EQC8.1 u 8.3. Lo de abajo ya estaba antes.

### P2. Sin red, «Entrar» con el código del mail saca de la app
- En el paso del código, con la red cortada, tocar «Entrar» lleva a la página de error del navegador y se pierde el paso (URL `chrome-error://`; la captura salía en blanco y no la dejé).
- Causa: `components/entrada/ingreso-con-email.tsx` confía en que `signIn(..., { redirect: false })` falle en el `catch`, pero `node_modules/next-auth/react.js:130-135` navega a `/api/auth/error` cuando no puede leer los proveedores. El texto «sin conexión» de ese paso no llega a verse.
- Propuesta: antes de `signIn`, comprobar la conexión (`getProviders()` de `next-auth/react`; si devuelve nada, `setError(T.sinConexion)` y no seguir).
- Pedir el código sin red y el 429 sí se ven bien (`B-signin-sin-red-390`, `B-signin-429-390`).

### P2. El calendario dice que en Lengua «flojea» un tema de Matemática
- `A2-calendario-sin-la-borrada-390`: el examen de Lengua muestra «Flojea: Fracciones equivalentes» y ofrece mandar práctica de eso.
- Causa: `lib/alumnos-docente-server.ts:322-323` toma el tema más flojo entre todas las materias del alumno (viene del 7/12).
- Propuesta: en cada tarjeta, filtrar los temas por la materia de esa fecha; si no se sabe cuál es, no mostrar «Flojea».

### P3
- Tabla del grupo a 390 (`B-tabla-grupo-390`): mide 1018 px en una caja de 322. Se ven dos columnas y la flecha; «Práctica» y «Temas flojos» quedan lejos y el nombre se parte en cuatro renglones. Propuesta: en celular, una tarjeta por alumno como en `grupo/planilla-de-tarea.tsx`.
- «Revisá y aprobá» a 390 (`B-aprobar-1-390`): en la primera vista el botón flotante de reportar tapa parte de «Aprobar y mandar».

## Lo que está bien

### EQC8.1 y 8.3
- **Fuentes bajo cada tema:** «Diagnóstico 1 de 3 · Tareas 1 de 6 · Práctica 8 de 9», suma 10 de 18 y coincide con lo cargado en la base. Con una sola fuente sale sola («Práctica 2 de 7»). No corta ni empuja el nivel.
- **Fecha que venía de la ficha pedagógica:** la muestra solo el editor de su materia. Borrarla y guardar la deja vacía tras recargar, `fichas_alumno` queda en nulo y sale del calendario. Funciona también sin elegir «Qué prepara». Guardar el otro grupo no la trae ni toca su fecha.
- **/sign-in:** con el código pedido no está Google; «Usar otro email» lo trae de vuelta. Un solo par de enlaces legales en cada paso.
- **Barra entrando directo a Materias:** aparece vacía y después «+ Alumno» (particular) o «+ Curso» (curso), sin pasar por otra etiqueta. Igual que pasando por Alumnos.

### Del triage
- **Informe a la familia**, 390 y 1280: se entiende y entra bien.
- **Oscuro** en la ficha, en «Temas para practicar» y en /sign-in: se lee.
- **Primer error de «Agregar alumno»:** el foco va al primer campo con error, en el orden del formulario.
- **Aprobar un diagnóstico a 390:** pide confirmación, aprueba y abre «Mandar la tarea».
- **Alumno de ejemplo:** la ficha muestra su diagnóstico; ya no dice que no tiene.

## Cómo se simuló el paso del código
Staging no tiene el envío de mails configurado. Prendí `conEmail` reescribiendo la respuesta en el navegador y simulé `/api/ingreso/codigo`. No se mandó ningún mail. Conviene repetir el P2 con el envío real configurado.

## Datos
Docentes `eqc-h-doc`, `eqc-h-doc0`, `eqc-h-docx`; alumnos `eqc-h-a1` a `a5`; la materia de ejemplo con sus siete alumnos `ejemplo_…`. Todo borrado y verificado con SELECT: no quedan usuarios, materias, grupos, cuestionarios, fichas ni informes.
