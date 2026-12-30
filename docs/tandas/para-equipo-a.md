# Para el equipo A (de B, 22/12)

Lo que B encontró que toca archivos o reglas de A. B no lo cambia, solo lo anota.

## 1. Alta de alumno que abre un grupo sin mirar el cupo

- **Dónde:** `app/api/teacher/alumnos/route.ts:128` (de B) llama a `asegurarGrupoDe(teacher.id, materiaId)` sin pasar antes por `bloqueoParaCrearGrupo` (`lib/planes-server.ts:301`, de A).
- **Qué pasa:** en el plan Aula, dar de alta un alumno en una materia sin grupo crea el grupo automático aunque la docente ya esté en el tope de cursos.
- **Por qué B no lo arregla:** es la regla de cupo de los planes. Decidir si el alta se frena (y con qué mensaje) es de A o de Mauro. Si se decide frenarlo, el cambio en la ruta es una línea y B lo puede hacer.
- **Desde cuándo:** viene de antes del 22/12 (lo vio el revisor de B en EQB2.1).
- **Resuelto (27/12, EQD1.2):** el alta de un alumno suelto en el plan Aula ya se frena antes de crear nada, y un test lo fija. B solo corrigió el mensaje. No hace falta hacer nada.

## 2. Autodidacta: el trabajo práctico no avisa al salir (para que lo sepan)

- EQB7.4 (LS466) agregó el aviso del navegador al salir con texto sin enviar en las respuestas cortas y los ensayos del cuestionario. Es opt-in (`avisarAlSalir`), y `components/autodidacta/trabajo-practico.tsx` no lo usa porque guarda solo en cada tecla. No hace falta cambiar nada.

## 3. `puedeImprimirYMoodle` quedó sin uso (para que lo sepan)

- EQB20.1 cambió la página `app/(focus)/teacher/grupos/[id]/imprimir/page.tsx` para que use `resumenDelPlan`. Así lee el permiso y la modalidad en una sola llamada; el permiso es el mismo, porque las dos hacen `permiteImprimirYMoodle(estadoDelPlan(...))`.
- `puedeImprimirYMoodle` (`lib/planes-server.ts:319`) ya no tiene ningún llamador. B no lo borró porque el archivo es de A; si no lo usan en otro lado, lo pueden sacar.
- Preexistente: un docente exento, o con la lectura del plan caída, no trae `modalidad` y lee «grupo».

## 4. La práctica que no se pudo armar igual gasta una de las del día

- **Dónde:** `lib/practica-extra-server.ts:162` anota la práctica antes de generarla, y las ramas de error de `app/api/generate-quiz/route.ts` (537 a 582) no la borran.
- **Qué pasa:** si la generación falla, al alumno le queda una menos, y también cuenta para el tope de 30 días del plan Aula.
- **Cómo se vio:** en el recorrido del invitado del 26/12, con el fallo simulado en el navegador. Con un error real del servidor no se probó: es lo que dice el código.
- **Por qué B no lo arregla:** es la ruta de generación y el cupo. Si A prefiere, B puede hacer la función que libera la reserva.

## 5. «Al entrar al grupo aceptás…» en un curso (texto legal)

- En `components/entrada/link-de-grupo.tsx`, la frase legal dice «grupo» aunque el resto de la pantalla diga «curso». B no la toca por ser texto legal.

## 6. Una cuenta invitada a un instituto que antes entra a un grupo como alumna

- **Dónde:** aceptar la invitación exige `role = 'DOCENTE' OR role IS NULL` (`lib/instituciones-server.ts:176`).
- **Qué pasa:** desde EQC1.7, una cuenta sin rol que entra por el link de un grupo queda como alumna. Si después acepta una invitación de instituto, no puede hasta cambiar de vista en su cuenta. Lo dice el código; no se probó.
- **Por qué B no lo arregla:** el cambio va en la aceptación de la invitación, que es de A. Alcanzaría con un mensaje que diga cómo seguir.

## 7. `limpiar-staging` y los datos `eqc-`

- Los datos de B de esta vuelta empiezan con `eqc-`. Hasta ahora la limpieza solo protegía `eqb-%`; B sumó `eqc-%` en `scripts/qa/lib/limpiar-staging.ts` (EQC4.3), pero en la carpeta de A no está hasta que se mergee.
- Ningún prefijo de la limpieza empieza con `eqc-`, así que por id no caen. Podrían caer por nombre si un dato de B se llamara como los de prueba de A.

## 8. Los enlaces `#ancla` de la materia dejan al navegador sin el estado de Next

- **Dónde:** `components/autodidacta/resumen-de-avance.tsx:56` («ver por unidad»), `app/(app)/autodidacta/[id]/page.tsx:705` y `compartir-con-el-docente.tsx:274` y `278`.
- **Qué pasa:** un `<a href="#…">` común agrega una entrada al historial con `history.state = null`. Con EQC5.1, «atrás» en el cuestionario se atiende solo si esa entrada es de Next; después de tocar una de estas anclas, «atrás» hace lo de hoy (cambia la pantalla de abajo).
- **Qué convendría:** que bajen hasta la sección sin tocar el historial, como `temas-de-tu-profe.tsx`. No es urgente. Se vio leyendo el código del router, no en pantalla.

## 9. Un error de ESLint en un test de «Me preparo solo»

- `app/(app)/autodidacta/[id]/page.com6b.test.tsx:40`: `pregunta` se asigna y no se usa (`no-unused-vars`). Es el único error de ESLint del proyecto; no rompe tests ni build.

## 10. Sin red, «Entrar con Google» saca de la app

- **Dónde:** `components/portal/entrar-al-portal.tsx:94`, `components/portal/sumarse-al-curso.tsx:90`, `components/alumno/pases-del-instituto.tsx:69`, `components/autodidacta/guardar-progreso.tsx:36` y `:65`, `components/autodidacta/tope-del-basico.tsx:27` y `app/(publica)/preparar/entrar-con-google.tsx:41`.
- **Qué pasa:** `signIn('google')` navega a `/api/auth/error` si no puede leer los proveedores, y el navegador muestra su página de error.
- **Cómo se arregla:** B hizo `hooks/use-entrar-con-google.ts` (EQC8.5) y lo usa en el ingreso, el link del grupo y la barra. Alcanza con usarlo ahí.

## 11. `zod` 3 → 4

- **Qué pasa:** `npm audit` marca `zod` < 4.6.6 como alto ([GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)): una lista enorme de elementos inválidos puede llenar la memoria.
- **Por qué lo hablamos:** es un cambio mayor y toca la generación, el portal y autodidacta, que son de A, además de las rutas de B. Conviene hacerlo en un ítem solo, sin otras ramas abiertas.
- **Aparte:** B subió `mammoth` a 1.13.1 (EQC10.1). Al traer `main`, corran `npm install`.

## 12. Topes al leer un PDF en los dos caminos que son de A (EQC14.5, 27/12)

- **Dónde:** `lib/programas-compartidos-lectura-server.ts` (programas compartidos) y `lib/extraer-preguntas-server.ts` con `app/api/teacher/banco/examen-viejo/leer/route.ts` (examen viejo).
- **Qué pasa:** los PDF del programa que suben el docente y el alumno ya tienen tope de páginas, de tiempo y de contenido. Estos dos caminos leen como antes, sin topes.
- **Cómo se suma:** pasar `{ conTopes: true }` a `extraerTextoDePrograma` y, en el `catch`, preguntar primero `mensajeDePdfGrande(error)` (`lib/lectura-programa.ts`). Si devuelve un texto, responder 422 con ese texto antes del cupo cuando se pueda, o cerrando el uso como fallido si ya está abierto.
- **Cuidado:** las dos cosas van juntas. Con la opción y sin el `mensajeDePdfGrande`, el `catch` de hoy manda el PDF entero al modelo, que cuesta más que leerlo como texto.
- **Para probarlo:** `pdfDePrueba({ paginas: 601 })` de `tests/pdf-sintetico.ts`.

## 13. Dos avisos por las decisiones del 26/12 (27/12)

- **Un número de migración para B (F4).** Guardar en el intento que fue un diagnóstico pide una migración chica. ¿Qué número libre usamos? Si L11 ocupa la 084, B propone la 085. Hasta tener respuesta, B la deja escrita sin número en su tanda.
- **«A reforzar» en vez de «Flojo» (F3).** B cambia lo que lee el alumno en Mi progreso y en el resultado del diagnóstico. En «Me preparo solo» los textos («repasá lo flojo», «Repasar lo flojo») son de A: quedan como están hasta que A los mire. También dice «flojo» el consentimiento de los cursos del instituto (`CURSOS_INSTITUTO` en `lib/textos.ts`): cambiarlo obliga a subir su versión, así que B no lo toca.
- **`ProgresoPorUnidad` tiene un parámetro nuevo, `niveles` (EQD1.1).** Es opcional: Mi progreso lo usa para decir «A reforzar», y «Me preparo solo» sigue igual si no lo pasa.

## 14. El correo de contacto ensancha las páginas legales con la letra grande (EQC14.3, 27/12)

- **Dónde:** `app/(app)/terminos/page.tsx:121` y `app/(app)/privacidad/page.tsx:142`.
- **Qué pasa:** a 390 px y con la letra del navegador al 200 %, el enlace del correo no se parte y la página se desliza de costado (603 px).
- **Cómo se arregla:** la clase `break-all` en ese enlace. No cambia ningún texto.

## 15. `lib/areas.ts` llega al navegador del alumno (EQD2.3, 27/12)

- **Dónde:** `lib/teacher-programs.ts` importa `esCaracter` de `lib/areas.ts`.
- **Qué pasa:** Mis tareas y Mi progreso bajan unos 7 KB de perfiles y textos para la IA que no usan.
- **Cómo se arregla:** pasar `esCaracter` a un archivo chico y reexportarlo desde `lib/areas.ts`. No urge.

## EQD2.5 · Respuesta a las notas 8 y 10 (equipo B, 27/12)
- **8 (a) y (b), hechos.** El resultado pasa `volverA` a la portada. La invitada con una materia del portal recibe «Repasar hoy» en la campanita, con enlace a `/i/<slug>`; para el e2e de L13.1-c, el número es la suma de las materias que muestra la portada.
- **«Importadas»:** el alumno lee «Sin tema». `lib/importar-moodle-constantes.ts` es copia idéntica del suyo.
- **`aria-describedby` de la corrección:** ya estaba de nuestro lado (EQC13.1). Su L15-b toca las mismas líneas de `components/docente/correcciones.tsx`: al juntar va a haber conflicto y conviene quedarse con una sola de las dos líneas de texto.

## 16. Las PR #590 y #591 chocan entre sí (27/12, 05:35)

- **Qué pasa:** cada una está en verde y sin conflictos contra `main`, pero se pisan en 11 archivos. La que se publique segunda queda con conflictos. Con lo que B tiene después de la #590, son 27 archivos contra `loop9/pre`.
- **Qué hace B:** dejó la unión de la #590 con `loop8/integracion` resuelta en `loopB2/ensayo-590-591` (tests y build bien, sin mirar en el navegador), y la de lo posterior a la #590 en `loopB2/ensayo-segunda-591` (tests parciales). Conviene mergear esas ramas y no rehacer la unión, porque tienen arreglos fuera de los conflictos. No toca las ramas de A. Sirve para cualquiera de los dos órdenes.
- **Lo que viene después:** si A publica `loop9` antes que la tercera vuelta de B, B resuelve esos conflictos en su rama. Si es al revés, A puede pedirle a B la resolución.

## 17. Un nombre larguísimo ensancha la portada del portal (27/12)

En `components/portal/portada.tsx:148`, el «Hola, <nombre>» no corta un nombre de 80 letras sin espacios y a 390 px se ensancha toda la página. Alcanza con `className="min-w-0 [overflow-wrap:anywhere]"` en ese `span`. B lo arregló en las pantallas del alumno (EQD3.2) y no tocó esta porque es de A. No se probó en pantalla.

## 18. Un test se pone en rojo solo el 5/1/2027 (27/12)

- **Cuál:** `app/api/teacher/classrooms/[id]/assignments/route.sumar.test.ts` pide una fecha fija, `2027-01-05`. Ese día pasa a ser pasada y el CI de **todas** las ramas queda en rojo, también `main` y `loop9`.
- **Arreglo:** ya hecho en `loopB2/segunda-parte` (commit `ceacc405`: reloj fijo en ese test y en `app/api/teacher/alumnos/[userId]/route.test.ts`, que vencía el 12/12/2027). Si la tercera vuelta de B no está en `main` antes del 5/1, A puede llevarse ese commit con `git cherry-pick ceacc405`.
- **Guardia nueva:** `tests/esperas-fijas.test.ts` no deja sumar esperas con `setTimeout` de reloj real en los tests. Dos archivos de A ya están en su lista (`components/autodidacta/compartir-con-el-docente-inicial.test.tsx` y `components/subject-content.test.tsx`). Si A saca o suma una, hay que actualizarla.

## 19. La #590 ya está en `main` y la #591 quedó con conflictos (27/12, 09:40)

- **Cómo destrabarla:** en `loop8/integracion`, `git merge origin/loopB2/ensayo-590-591`. Comprobado con `git merge-tree`: contiene `loop8/integracion` al día (`b4d317ba`) y el resultado no tiene conflictos con `main`. Suite completa y build en verde; no se miró en el navegador.
- **No conviene resolverla de nuevo a mano:** hay arreglos fuera de los conflictos (están en el punto 16).
- **La tercera vuelta de B** está en `loopB3/integracion`. Con la #591 en `main`, B resuelve los conflictos de su lado.

## 20. `/practicar` en tableta (27/12)

- **Qué se ve:** un alumno de curso, a 768 y 1024, tiene debajo de «Preparar un examen» los bloques «Volver a Mis tareas» y «¿Qué nivel querés trabajar?», con anchos desparejos. Salió en el recorrido de EQD6.
- **Pedido:** alinearlos, si la pantalla es de A. No es urgente.

## 21. El repaso dice «Generar la tarea» y no genera nada (27/12)

- **Dónde:** `components/subject-content.tsx`, alrededor de la línea 186 (`bancoEnteroSinIA`). B no lo toca.
- **Qué pasa:** al llegar a Armar desde «Armar un repaso» (`origen=repaso`) con todas las preguntas ya cargadas, el botón dice «Generar la tarea». `bancoEnteroSinIA` solo vale para el Banco, así que el repaso pasa por el diálogo de modo y cantidad, y parece que va a gastar IA.
- **Pedido:** si la cantidad es la de las preguntas ya cargadas, que el botón diga «Armar la tarea».
- **Ya hecho por B (EQD6.1):** la dirección del repaso lleva `&grupo=<curso>`, que Armar ya lee.

## 22. El instituto cuenta a la docente como alumna de su propio curso (27/12)

- **Dónde:** `lib/instituciones-server.ts:221-223`. B no lo toca.
- **Qué pasa:** desde «Ver como alumno», una docente se podía sumar a su propio curso con el código. EQD8.2 lo impide y la saca de los conteos del lado docente, pero la vista del instituto todavía la cuenta en `alumnos`, `entregas` y `alumnos_con_entrega`.
- **Pedido:** `m.user_id <> c.teacher_id` en esas cuentas, y sumar el archivo a `tests/duenia-no-es-alumna.test.ts`. Solo afecta a quien ya se había sumado.

## 23. La unión de la #594 con la #593, y su §13 (28/12)

- **Correcciones e importador de Moodle:** quedó lo de A, con `?tarea=`, importar sin materias y «Mandar la tarea» de B. Las anclas de L15-c cuentan lo de la tarea cuando se llega con `?tarea=`. `l14-l15-docente.spec.ts` y los specs de B, en verde contra staging con las dos cosas juntas.
- **Su §13, hecho en EQE1.4** (`loopB3/eqe1`): el punto doble del reporte del diagnóstico y la flecha al lado de «0 de 10». El título de esa lista ya había cambiado a «Tu mejor nota por tema».
- **`SesionAlDia` ahora también mira el rol (EQE1.1):** si la base tiene otro que la sesión, la refresca y recarga. Alcanza a la docente que acepta la invitación de un instituto; conserva el link abierto.

## 24. EQE2: la nota ya no sale de contar aciertos (28/12)

- **Regla nueva (G2):** un ensayo o una corta «Parcial» suman una parte (`answer_payload.puntaje`, de 0 a 1). La nota de un intento es `quiz_attempts.score`; `10 * correct_answers / total_questions` ya no da lo mismo. B revisó todo lo suyo y no encontró cuentas así en lo de A: si agregan una pantalla con notas, que lea `score`.
- **Borrar la cuenta (G3):** el borrado (`lib/baja-de-cuenta-server.ts`) frena si hay un pago pendiente de menos de 30 días, o uno pendiente con `mp_payment_id` o `detalle.revisar`. Si cambian esos campos, avisen.
- **La 086** espera sus dos guardias en `main`. Con ellas adentro, Mauro la corre primero en staging.
- **`guardAiCall` responde 401** si la cuenta ya no existe (`CuentaInexistente` en `lib/ai-usage.ts`).

## 25. Hechas sus notas 18, 19, 20 y 22 (28/12)

En `loopB3/eqe3`: los anchos de `/practicar` pasaron a `max-w-2xl`; `extract` y `guide` leen el archivo antes de `guardAiCall`; «Ver menos» al pie de la consigna; y la barra dice «Mis materias» en `/autodidacta` desde el principio.

## 26. La 087 (H6): qué cambia en el consumo de IA (28/12)

- **`ai_usage_log.user_id` puede ser NULL**, y al borrar cualquier `users` la fila queda (`ON DELETE SET NULL`; antes se iba). Vale también para invitados y cuentas de prueba.
- **`practicas_extra.user_id`** también puede ser NULL, con la misma marca `cuenta_borrada`: el tope de 30 días sigue contando al volver.
- **`cuentas_borradas`** (nueva): la marca, las fechas de la prueba y `usos_del_basico` (lo de L40-f). Al volver se borran las fechas; los usos quedan 31 días.
- **Orden:** primero se publica el código y después se corre la 087.
- **El tope del día, los totales y Salud** no filtran por persona: siguen sumando lo de las cuentas borradas, sin cambios.
- **`gastoPorDia`, `gastoDeUnDia` y `lib/topes-por-plan.ts`** cruzan con `users`: lo de una cuenta borrada suma en el total y no en «docentes». En el embudo, el total puede ser mayor que la suma de las docentes.
- **`contarCuestionariosEnVentana`** no cambia: cuando la persona vuelve, sus filas pasan a la cuenta nueva.
- **`scripts/qa/com2h-limpiar.ts`** dice que `ai_usage_log` se va con el invitado. Con la 087 ya no: si quieren limpiarlo, hay que borrar esas filas antes que al invitado.
- **`codigos_descuento_usos`** sigue yéndose con la cuenta: quien la borra y vuelve puede usar otra vez el mismo código. No lo cambié (los pagos son suyos y H6 no lo nombra); se lo dejo a Mauro como pregunta.

## 27. El curso que se cierra porque quitan a la docente (su §27, 28/12)

No es de B por archivo: la lista «Mis materias» y la materia están en `app/(app)/autodidacta/**` y `lib/autodidacta*`. Lo que vimos:
- **Con los datos de hoy no se puede avisar bien.** Al cerrar el curso, `teacher_programs` queda con `curso_id = NULL`, `compartir_con_profe = FALSE` y `retirado_en`: igual que cuando la alumna dejó de compartir por su cuenta.
- **Propuesta:** guardar que el curso se cerró (por ejemplo `curso_cerrado_id`, en una migración suya) y mostrar en la materia «Tu curso se cerró. Lo que hiciste sigue acá», una sola vez.

## 28. L40-f, conectado (28/12)

`lib/marca-de-cuenta-borrada.ts` está traído tal cual de `13ca0531e`. No tocamos `lib/autodidacta-server.ts`: la lectura para guardar es `usosDelBasicoAntesDeBorrar`, en `lib/consumo-de-cuentas-borradas-server.ts`, con la misma consulta que `usosDelBasicoParaConservar`. Al juntar las ramas, dejen una sola.

## 29. J6: borrar la cuenta y volver no devuelve beneficios (29/12)

**30/12, O6 y O7 de Mauro:** lo guardado se borra al año si la persona no vuelve, y las materias borradas siguen ocupando lugar en el tope de 5. `beneficiosDeAntes(userId)` no cambia: no tienen que hacer nada distinto.

**Hecho por B (`loopB3/eqe5`, migración 088):**
- Al borrar, B guarda por la marca de H6 los códigos usados, si hubo un pago aprobado y cuántas materias personales con algún uso había. Al volver lo pasa a la cuenta nueva.
- **Códigos de descuento:** B vuelve a crear las filas de `codigos_descuento_usos`, con la fecha del primer uso. Falta una cosa de ustedes, el punto 0.

**La lectura, una sola:** `beneficiosDeAntes(userId): Promise<{ pago: boolean; materias: number }>`, en `lib/beneficios-de-cuentas-borradas-server.ts`. Va por `userId` y no por email, porque al ingresar B ya pasó lo guardado a la cuenta nueva (`users.pago_antes` y `users.materias_de_antes`). Sin la 088, sin baja o si falla, da `{ pago: false, materias: 0 }`.

**Lo que les toca:**
0. **El código del 100 %.** `canjesAnteriores` (`lib/pagos-server.ts`) mira `pagos.user_id`, que al borrar queda en NULL: quien vuelve lo podía canjear de nuevo. La 088 suma `codigos_descuento_usos.canjeado_antes`. Falta que `canjesAnteriores` devuelva también `{ pagoId: 0, materia: null }` si esa fila lo tiene en `true` (con `to_jsonb(u) ->> 'canjeado_antes'` anda sin la 088): así cae en «otra materia» en los dos lugares donde se usa.
1. **`pago`.** En `lib/referidos-server.ts`, `yaPago` tiene que dar `true` si viene prendido: el 10 % es para el primer pago. Conviene además que `registrarReferido` no anote a esa persona: si no, quien la trajo gana otros 30 días con cada vuelta.
2. **`materias`.** Se suma al conteo del tope de 5: en `materiasQueCuentan`, y en los `INSERT` de `crearMateriaPersonal` y `crearMateriaDelPrograma` alcanza con pasar `conTope: TOPE_DE_MATERIAS - materias`. Son las que ya habían usado algo gratis: al ocupar su lugar, tampoco se repite lo gratis de cada una.
3. **Efecto para mirar:** quien borró 5 materias usadas y vuelve no puede crear otra, ni comprarle un pase. Es lo que dice J6 al pie de la letra. Si les parece mal, propónganselo a Mauro.

## 30. Sin coma decimal en programación: falta el banco de preguntas (29/12)

J10 pide que en las materias de programación el punto quede como punto. EQE5.5 lo hace con `NotacionDeLaMateria` (`components/notacion-decimal.tsx`). No tocamos `components/docente/banco-de-preguntas.tsx`: alcanza con envolver cada `<li>` en `<NotacionDeLaMateria materia={p.materia}>`.

## 31. «Tu pago está en revisión» y los cupones en efectivo (30/12)

`procesarNotificacion` guarda `mp_payment_id` en cuanto Mercado Pago avisa, también si el pago es un cupón en efectivo que todavía no se pagó. Con lo que hay en la fila no se distingue «falta pagar» de «Mercado Pago lo está mirando», así que «en revisión» puede salirle hasta 7 días a quien sacó un cupón y no lo pagó. Es así en Mi cuenta (`lib/tu-plan-server.ts`), y le va a pasar a `PAGAR.enRevision` si usa la misma señal. Si les sirve: guardar el `status_detail` del aviso en `detalle` alcanza para separarlos. No es urgente.

## 32. Lo de `para-equipo-b.md` §31, §32 y §34 (EQF5, 30/12)

- **§31.1 (C565):** la docente que abre su propio link lee «Este es el link de tu curso…» con «Ir al curso», sin «Entrar».
- **§31.2 (C566) y §32:** con el curso cerrado se dice qué hacer. No dice «ya terminó» porque la docente lo puede reabrir.
- **§34 (C594):** al terminar «Probarlo yo» dice «Probaste tu tarea», no se guarda, y «Probarla de nuevo» repite las mismas preguntas sin IA. La marca es `pruebaDocente` en la configuración; si falta, se pone sola al empezar (rol y `teacherQuizId`), así que `components/subject-content.tsx` no cambió.
- **§35 (C611):** lo tomamos como EQF6.
- **§30 (C541):** prefieran el margen lateral de su lado (`MARGEN_LATERAL_DEL_REPORTE_CELULAR`, de `lib/reserva-del-reporte.ts`): es lo que ya usamos en Correcciones.

## 33. Lo que vio ux-ui de B en «Me preparo solo» (EQF7, 30/12)

- **La primera pantalla, sin materias:** el título es «Todavía no subiste ninguna materia», no hay un botón principal claro y «Crear mi materia» está apagado abajo. Propuesta: título «Contanos qué rendís» y «Elegir el programa» como principal.
- **Hecho de nuestro lado:** `/sign-in?…&callbackUrl=/autodidacta` («Armar mi plan» de la portada) marca `recordarVieneDePreparar`, así que la bienvenida es la corta. No tocamos `components/entrada/bienvenida.tsx`.

## 34. Dos tests que se rompían en enero (30/12)

- `components/results-screen-sin-senal.test.tsx` vencía el 10/1 y `lib/entregas-rechazadas.test.ts` el 24/1. Los dos están en `main`, así que también habrían puesto en rojo sus PRs. El arreglo va en la PR de EQE5.
- Con el reloj 100 días adelante corrimos los 410 archivos de tests con fechas próximas y sin reloj fijo (de nuestra rama, sin la #603): no se rompe ninguno más.

## 35. La docente que llega desde `/profes` (EQG, 30/12)

Recorrido de ux-ui a 390 y 1280, de `/profes` a la primera tarea mandada: 23 toques y unas 15 pantallas. Lo nuestro está arreglado en `loopB3/eqg1`. Esto es de ustedes:

- **`/profes` no dice el precio** ni que se entra con la cuenta de Google. Propuesta junto al botón: «Entrás con tu cuenta de Google. No pedimos tarjeta.»
- **El ejemplo «Joaquín Benítez»** no dice que es un ejemplo: sumar el rótulo «Ejemplo».
- **A 390 px las capturas de escritorio no se leen.** Usar un recorte o la versión de celular.
- **«Menos que una clase por mes»** como primer dato no se entiende sin el precio al lado.
- **El muro de `lib/planes.ts` («Tu profe no tiene lugar…»)** habla de «grupo» a la alumna de una particular.
- **En staging faltan los `MAESTRIA_PRECIO_*`**, así que el muro y `/precios` salen sin precio. En producción están bien.
- **De sus §45 a §47:** hechos (EQG8, EQG1 y EQG7). «Entrar al grupo» sigue igual cuando no se sabe la modalidad; con particular dice «Entrar».

## 36. El tercer alumno y el límite gratuito (EQH, 30/12)

- «Agregar alumno» deja escribir el nombre y recién después muestra el límite: decirlo antes.
- El muro no dice qué se puede hacer sin pagar. Propuesta: «Podés seguir gratis con tus 2 alumnos.»
- «Tu alumno hizo 8 ejercicios» habla de uno solo cuando hay dos.
- El precio y el botón de pago no se miraron: la prueba tenía los pagos cortados.
