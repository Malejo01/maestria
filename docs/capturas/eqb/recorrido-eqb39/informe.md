# Recorrido EQB39.0 · primera vez completa · 23/12

`localhost:3400`, staging, IA simulada. Base `loopB/integracion` (`c652511c`).
Recorrido A: docente de curso a 390 (red lenta en Hoy y al crear la materia). Recorrido B: particular a 1280.

**Resultado:** sin P0. 1 P1, 7 P2, 5 P3. El circuito completo se pudo hacer de punta a punta, salvo el paso 9 con la docente nueva (imprimir el informe es de plan pago).

- axe: sin serios ni críticos en las pantallas medidas.
- Consola e hidratación: sin avisos de hidratación. Errores solo por la falta de IA (502 en la ayuda, 500 al corregir cortas).
- Desborde horizontal: ninguno.
- No probado: modo oscuro, `prefers-reduced-motion`, IA real, mails, celular físico.

## Desvíos del pedido
- **Docente:** usé `eqb-nueva-5` (ya dada de alta). Crear otra pedía escribir en la base a mano; no lo hice.
- **«En blanco»:** no se puede dejar una pregunta sin responder («Verificar» queda deshabilitado). Caro respondió mal las de opción.
- **Paso 9:** con plan gratis no se imprime. Lo imprimí con `eqb-laura-1` (curso 1275) y con `eqb-monica-1`.

## P1

### 1. Lo del alumno quitado se sigue contando y pidiendo corregir
- **Qué ve:**
  - Curso, 390: quita a Caro y Hoy sigue en «6 respuestas cortas para revisar» (eran 2 por alumno; `f01`, y texto de Hoy). En «Corregir respuestas» aparece Caro con sus cortas.
  - Después de corregir a Ana y Beto, Hoy dice «2 respuestas cortas para revisar» y las 2 son de Caro (confirmado con SELECT).
  - Particular, 1280: Mónica tiene «2 respuestas cortas para revisar», las dos de Quito, que ya no está. En «Mis alumnos», «Esta semana · 4 tareas entregadas»; la planilla suma 1, y el informe impreso dice «1 tarea entregada». 3 de los 4 intentos son de Quito.
- **Por qué la frena:** le pide trabajo sobre alguien que sacó, y los números no cierran entre pantallas.
- **Archivos:**
  - `lib/cortas-revisadas-server.ts` (~l. 55-135: el `LEFT JOIN classroom_members m` no filtra por estado; sirve a la lista y a `contarCortasParaRevisar`).
  - `lib/correcciones-server.ts` (`filasDeEnsayos` y `contarParaCorregir`, mismo patrón; no lo probé en pantalla porque no había largas).
  - `lib/alumnos-docente-server.ts` ~l. 506-515 (`semanaFilas`).
- **Propuesta:**
  - En cortas y largas: `AND COALESCE(m.status, 'active') = 'active'` (en `contarParaCorregir` sumar el mismo join; el test compara los dos textos).
  - En `semanaFilas`: solo miembros activos, `COUNT(DISTINCT (att.user_id, att.assignment_id))` (hoy cuenta intentos) y sin diagnósticos.
- **Esfuerzo:** chico. **Impacto:** alto.

## P2

### 2. Una nota con cortas pendientes parece definitiva para la docente
- **Qué ve** (390): Ana tiene 2 cortas sin corregir. Planilla, «Quién hizo», CSV y «nota de tareas del curso» muestran «10» sin ninguna marca (`e03`, `e04-planilla.csv`). «Falta corregir» solo aparece cuando no hay nada calificado.
- **Por qué la frena:** puede pasar al boletín un 10 que después es 6.
- **Archivos:** `components/docente/grupo/planilla-de-tarea.tsx`, `planilla-del-grupo.tsx` (celda y `filasDelCsv`), `app/api/teacher/classrooms/[id]/report/route.ts` (devolver las pendientes).
- **Propuesta:** debajo de la nota, el mismo link de «Falta corregir» con texto `faltanCorregir: (n: number) => n === 1 ? 'falta 1 corta' : `faltan ${n} cortas``. En el CSV, columna `Cortas sin corregir`.
- **Esfuerzo:** medio. **Impacto:** alto.

### 3. El alumno ve «Excelente trabajo · 10/10» con 2 de 5 sin corregir
- **Qué ve** (390, `d02-ana-resultado.png`): «Excelente», «Rendimiento sobresaliente», 10/10, y debajo «2 esperan que tu docente las corrija». A Beto y Caro: «Repasá los temas fallados», 0,0.
- **Por qué la frena:** festeja o reta por una nota que va a cambiar.
- **Archivo:** `components/results-screen.tsx`.
- **Propuesta:** con pendientes, sin distintivo ni frase de rendimiento. Título `'Tarea entregada'` (ya existe para solo cortas), sobre la nota `notaProvisoria: 'Nota por ahora'`, y sin ícono de tendencia.
- **Esfuerzo:** chico. **Impacto:** alto.

### 4. El informe a la familia dice «Practicó 1 vez» cuando solo hizo la tarea
- **Qué ve** (390, `i04-informe-familia.png`): Beto no practicó nunca; su ficha dice «Sin práctica todavía». El informe dice «Practicó 1 vez.» y el mensaje de WhatsApp, «cómo viene eqb-r39 B. con la práctica».
- **Por qué la frena:** le cuenta a la familia algo que no pasó.
- **Archivos:** `app/(entrada)/informe/[token]/page.tsx` l. 101 (`T.practico(informe.cuestionarios)`, cuenta también las tareas); `lib/textos.ts` l. 4880 y 4906.
- **Propuesta:** `practico: (n) => n === 0 ? 'Todavía no resolvió nada.' : n === 1 ? 'Resolvió 1 cuestionario.' : `Resolvió ${n} cuestionarios.``. Mensaje: `Hola, te comparto cómo viene ${nombre}. Lo podés abrir y también imprimir o guardar en PDF:`.
- **Esfuerzo:** chico. **Impacto:** medio-alto.

### 5. «Cómo hago» no entiende las preguntas dichas en primera persona
- **Qué ve** (390, `a02-busca-como-creo-materia.png`): «cómo creo una materia», «como armo mi curso», «pasar el link», «quitar un alumno» y «sacar un alumno del curso» dan «No encontramos nada». «crear una materia» sí anda. La salida que queda es la IA, que acá falló («No pudimos buscar la respuesta ahora»).
- **Por qué la frena:** así pregunta quien recién llega.
- **Archivos:** `lib/buscador-de-la-barra.ts` l. 70-80 (`RELLENO`, `palabrasDe`), `lib/como-hago.ts`.
- **Propuesta:** normalizar antes de puntuar: `{creo:'crear', armo:'armar', sumo:'sumar', agrego:'agregar', mando:'mandar', paso:'pasar', quito:'quitar', corrijo:'corregir', imprimo:'imprimir', descargo:'descargar'}`. Sumar la acción `quitar-alumno` («Quitar un alumno», con el sinónimo «sacar un alumno») y el sinónimo «pasar el link» en `crear-grupo`. Un test con estas frases.
- **Esfuerzo:** chico. **Impacto:** medio-alto.

### 6. Al corregir una corta, la confirmación queda fuera de la pantalla
- **Qué ve** (390, `g02-guardada-Beto-Mal.png`): toca «Guardar revisión», la tarjeta se va y no se ve ningún mensaje. «Listo: el intento de … quedó en …» quedó entre 840 y 2400 px más arriba.
- **Por qué la frena:** no sabe si guardó ni con qué nota quedó.
- **Archivo:** `components/docente/cortas-para-revisar.tsx` (~l. 69 y 200-260).
- **Propuesta:** mostrar el `components/sistema/aviso.tsx` (`role="status"`) en el lugar de la tarjeta que se fue, o fijo abajo sobre la barra. El texto actual sirve.
- **Esfuerzo:** chico. **Impacto:** medio.

### 7. La misma tarea, contada de tres formas (particular)
- **Qué ve** (1280): «del grupo» es «Mandada a 3 alumnos» en Mis tareas, «1 de 2 entregó» en Hoy y «1 de 3» en el informe impreso. En «Quién hizo», en el mismo panel: «No la hicieron (1)» y «Quién falta (2)».
- **Por qué la frena:** no sabe si le falta uno o dos. La diferencia es Lucía, invitada que no entró; en el panel se aclara, en Hoy y en el papel no. Sigue abierto en parte desde EQB30 (P3-2) y EQB38.2.
- **Archivos:** `lib/textos.ts` (Hoy y hoja), `components/docente/grupo/informe-para-imprimir.tsx`.
- **Propuesta:** donde el total excluye o incluye a quien no entró, decirlo: `'1 de 3 (1 todavía no entró)'`.
- **Esfuerzo:** chico-medio. **Impacto:** medio.

### 8. Plan gratis: «Imprimir informe» lleva a una pantalla sin salida
- **Qué ve** (390, `h02-menu-vp.png`, `h04-muro-informe-390.png`): el menú del curso no avisa nada; la página tiene una frase y «Ver los planes», sin barra, sin «Volver» y sin título.
- **Por qué la frena:** cree que se rompió; para volver depende del botón del navegador.
- **Archivo:** `app/(focus)/teacher/grupos/[id]/imprimir/page.tsx` (revisar igual `tareas/[id]/imprimir`, que no probé sin plan).
- **Propuesta:** sumar el link «Volver a la materia»/«Volver al curso» (el que ya tiene la hoja con plan) y el distintivo `components/sistema/distintivo-plan.tsx` en el ítem del menú.
- **Esfuerzo:** chico. **Impacto:** medio.

## P3

9. **«grupo» y quitado sin aviso (invitado).** En un curso lee «practicar el temario de tu grupo» (`lib/textos.ts` l. 2779). La alumna quitada ve «Todavía no estás en ningún grupo» y «Sumarme a otro grupo» (l. 2763 y 2846), sin saber que la sacaron (`j03`). Cambiar a «curso» en curso; para la particular, «materia».
10. **«Corrigió la IA» cuando no corrigió.** El nombre accesible del link de Hoy es «Revisar cortas: N respuestas que corrigió la IA» y todas dicen «La IA no llegó a corregirla». `lib/textos.ts` l. 4788: `Revisar cortas: ${n} respuestas para revisar`.
11. **«Ver quién falta» cuando no falta nadie** («3 de 3 entregaron»). En Hoy, «Esta semana»: con faltantes 0, `Ver quién la hizo`.
12. **Temas flojos por alumno vacíos con 0,0** (antes de corregir): la planilla dice «Con temas flojos (0)» y la pestaña «Temas» marca 2 flojos, porque por alumno hacen falta 3 respuestas. Continúa EQB33 P3-4: decir el mínimo debajo de la tabla, `'Un tema aparece como flojo con 3 respuestas o más.'`.
13. **Botón de comentarios a 390:** al abrir un cuestionario tapa la punta de la opción D (se libera al desplazar) y en el resultado, la del recuadro «Incorrectas». Subirlo u ocultarlo mientras se rinde.

## Para verificar con IA real (no lo cuento)
Ficha e informe a la familia de Beto: «5 temas · 5 flojos», cada uno «0 de 5 bien», con una tarea de 5 preguntas. Mis preguntas simuladas traían un `topicName` que no es del temario y la app atribuyó el intento entero a los 5 temas. Si la IA real devuelve un nombre distinto, pasaría lo mismo (`lib/alumnos-docente.ts`, `temasDeIntentos`).

## Lo que anduvo bien
- Borrador de materia y de tarea: se retoman sin perder nada.
- Invitados por link entran con un campo; la particular toca su nombre.
- Mandar, «Quién hizo», CSV, quitar (con confirmación y foco en «No quitar»), informe a la familia sin mails.
- Particular: mandar a una sola persona en 2 pasos, con foco devuelto al botón; hoja con clave aparte; «El alumno ya no está» en singular.

## Los 3 de mejor impacto/esfuerzo
1. No contar ni pedir corregir lo de quien ya no está (P1).
2. Resultado del alumno sin festejo ni reto con cortas pendientes (P2-3).
3. «Practicó» en el informe a la familia (P2-4).

## Ids creados o cambiados en staging (todo `eqb-`)
- `eqb-nueva-5`: materia 4411 (Matemática 3er Año), curso 1287 «eqb-r39 3°C» (`USMH7U`), tarea 1925 (asignación 1528).
- Invitados: Ana `guest_28d587ab2fe29cdea8761c86b9146660`, Beto `guest_2b4c22237795f0f87c3193087bdc2976`, Caro `guest_c4e2da5a23fa21d03316753ab3fa196e` (quitada).
- Intentos 6452, 6453 y 6454. Cortas de Ana (2 «Bien») y Beto (2 «Mal») corregidas; las 2 de Caro quedan pendientes.
- 1 link de informe a la familia de Beto, sin revocar.
- `eqb-monica-1`: invitación 1355, invitada «eqb-r39 Dana» `guest_20d8c46fc7710cd05ef71bca3912ba07`, tarea 1624 mandada solo a ella.
- Con `eqb-laura-1` solo se miró. Base: solo `SELECT`, comprobando `deployment_env = staging`. Sin cambios de código ni git.
