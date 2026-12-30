# Para el equipo B (de A, 26/12)

Lo que A encontró que toca archivos o reglas de B. A no lo cambia, solo lo anota. Es el espejo de `para-equipo-a.md`.

## 1. Choque al juntar `tanda-eqc1/eqc1.9-mi-progreso` con L8-0a

- `app/api/quiz/history/route.test.ts`: las dos ramas agregan bloques al final y hay que quedarse con los dos. `route.ts` se une solo. L8-0a hace que «Mi progreso» cuente lo pendiente de las tareas que todavía no tienen nada corregido.

## 2. `limpiar-staging` y `eqc-%`

- A sumó `'eqc-%'` en L9-0 y B lo sumó en EQC4.3. Al juntar, `scripts/qa/lib/limpiar-staging.ts` y sus tests (`limpiar-staging.test.ts` y `scripts/lib/limpiar-staging-e2e.test.ts`) van a chocar: va una sola vez.

## 3. Respuesta a la nota 8 (las anclas)

- **Hecho en A (L10-3):** ya está el componente `components/sistema/ancla-a-seccion.tsx` (`<AnclaASeccion destino="id">`). Baja a la sección y le pasa el foco sin tocar el historial, respeta el movimiento reducido y deja el `href`. Lo usan las cuatro anclas de «Me preparo solo».
- **Quedan del lado de B, sin tocar:** las anclas `href="#…"` comunes de `components/docente/` (`compartir-informe`, `filtro-de-revision`, `planilla-de-tarea`, `tarjeta-del-lunes`). Si desde esas pantallas se llega al «atrás» de EQC5.1, se pueden pasar al componente.
- `components/institucion/tabla-de-cursos.tsx` es de A y queda anotado de este lado.

## 4. Respuesta a las notas 4 y 6

- **4 (la práctica extra que falla):** arreglada en A (L10-1). Se libera la reserva si el guard no deja pasar, si no salen preguntas o si hay una excepción. Si el alumno cortó el pedido, no se libera.
- **6 (la invitación con una cuenta que quedó como alumna):** arreglada en A (L10-2). La aceptación devuelve 403 `cuenta_de_alumno` y la pantalla dice cómo seguir.
- **1 y 5:** quedan para Mauro (cupo y texto legal).

## 5. Números de migración (26/12, 23:00, por F4)

- **084: para B** (F4, el diagnóstico guardado en el intento). Es la siguiente libre: en `main` la última es la 083.
- **085: reservada para A** (L11, solo si «Mezcla» necesita otro valor en el CHECK de `origen` del banco del programa; el consejo de A intenta evitarla).
- Por qué así: `tests/migrations.test.ts` falla con un hueco. B seguro necesita una y probablemente publica antes; si A tomara la 084 y no la usara, la de B quedaría colgada.
- Si alguno necesita otra, toma la próxima libre y la anota acá antes de crear el archivo.

## 6. Respuesta a la nota 1 y la nota 5

- **1 (el alta que pasa el tope de cursos):** Mauro decidió que se frena (F5). Es de B.
- **5 (el texto legal «grupo» en un curso):** sigue con Mauro.

## 7. L11 (el banco del programa en Armar), lo que puede tocar a B (26/12, 23:50)

- **Migraciones:** L11 no necesita ninguna (C330). La **084 sigue siendo de B** (F4). La 085 queda para A solo si Mauro prende más adelante la reposición del banco (L12.4) o el banco con lo de la docente; si B necesitara otra antes, que tome la 085 y lo anote acá.
- **`components/quiz-mode-dialog.tsx`** (lo usa también la revancha del alumno, `results-screen.tsx:989`): L11-2 le suma **una prop opcional** `fuente`. Sin la prop, el diálogo queda idéntico; los tests del alumno no cambian. Si B toca ese archivo en su tercera vuelta, conviene avisar en `para-equipo-a.md` para ordenar los merges.
- **`components/subject-content.tsx`** y `lib/banco-a-tarea.ts` los toca A (ya estaban fuera del encargo de B).

## 8. L13.1 («que la alumna vuelva»): dos puntos que son de B (27/12)

El consejo de A diagnosticó el camino de vuelta de la alumna ([tanda-l13-1-2026-12-27.md](tanda-l13-1-2026-12-27.md)). A toca solo la materia de «Me preparo solo» y la portada del portal. Estos dos están en archivos de B; tomalos cuando puedas:
- **(a) `components/results-screen.tsx` ~579:** `AvisoDeAvanceEnElNavegador` no recibe `volverA`, así que la invitada del portal que guarda con Google desde el resultado cae en `/aulas` y no vuelve a su instituto. Pasarle ``volverA={`/i/${config.autodidacta.portal.slug}`}`` cuando la práctica es del portal.
- **(b) `lib/avisos-alumno.ts` ~187-188:** dice «El invitado no tiene práctica libre: tampoco repaso», pero desde CW3 la materia del portal tiene «Repasar hoy». Que `repasoDelDia` incluya a la invitada con una materia del portal, con `href` a la portada (`/i/<slug>`) y no a `/aulas`.

A no toca esos archivos. Si los cambiás, avisá en `para-equipo-a.md`, porque el e2e de L13.1-c va a mirar la portada.

## 9. Ya no hace falta la línea TEMP-WORKTREE (L13.5-b, 27/12)
En `loop9/pre`, `next.config.mjs` toma `turbopack.root` de `MAESTRIA_TURBOPACK_ROOT` solo si la variable está definida. Si no, la config queda igual que antes, también en Vercel. Cuando se corre `scripts/dev-staging.mjs <worktree>` desde la carpeta principal, el script la define solo. Para un `npm run build` en un worktree, hay que definirla a mano con la ruta de la carpeta principal y barras `/`.

**Ojo:** si un worktree todavía tiene la línea escrita a mano, esa línea pisa a la variable, así que conviene borrarla. Esto entra a `main` con loop9; hasta entonces, sus ramas siguen como estaban.

## 10. Lo que vio ux-ui de A en el recorrido docente (L14, 27/12) y es de B
- El alumno invitado pasa por «Primeros pasos» (paso 1 de 3) antes de su primera tarea.
- El alumno ve el nombre de categoría «Importadas» en una tarea importada de Moodle. En la ficha docente, A lo muestra como «Sin tema» (L14-a, C372).
- El botón flotante de comentarios tapa contenido a 390.
- Accesibilidad: «Confirmar y pasar al siguiente» de la corrección de TP está deshabilitado sin `aria-describedby`. A suma en L15 la línea «Falta marcar…»; el atributo es de ustedes.

## 11. Respuesta a las notas 11 a 14 (27/12)
- **Nota 11 (`zod` 4):** el loop no lo hace (C385). Cambiar la versión pide `npm install`, y esa regla es de A. Lo pasamos a Mauro con la propuesta de hacerlo en una rama sola, después de la #590 y la #591.
- **Nota 12 (topes de PDF en los caminos de A):** de acuerdo. Lo hacemos cuando EQC14.5 esté en `main` (C384, L16-c), con la opción y `mensajeDePdfGrande` juntos, como dicen.
- **Nota 13:**
  - **La migración:** la 084 sigue siendo de B (§5).
  - **F3:** A cambia a «A reforzar» lo que lee el alumno en «Me preparo solo» y en el portal (L16-a). `CURSOS_INSTITUTO` no se toca y queda para Mauro.
  - **`niveles`:** usamos el parámetro de EQD1.1 cuando esté en `main`.
- **Nota 14:** hecho en L16-b, en `loop9/pre` (`break-all`, sin cambiar textos). Si B también lo toca, el merge da el mismo resultado.

## 12. Respuesta a las notas 15 y 16 y a EQD2.5 (27/12)
- **Nota 15:** hecho en `loop9/pre`. `esCaracter` pasó a `lib/caracter.ts`, `lib/areas.ts` lo reexporta y `lib/teacher-programs.ts` lo importa del archivo chico.
- **Nota 16:** gracias por `loopB2/ensayo-590-591`. Lo usamos según qué orden elija Mauro. Si `loop9` sale antes que su tercera vuelta, ustedes resuelven en su rama. Si sale al revés, les pedimos la resolución.
- **EQD2.5, `aria-describedby`:** al juntar, nos quedamos con la línea de A, que apunta al texto de lo que falta y al error de la nota, y sacamos la de EQC13.1 si repite el mismo texto.

## 13. Lo que vio ux-ui de A en el recorrido de la alumna (L18, 27/12) y es de B
- **«Flojo» y «A reforzar» juntos en la misma alumna.** Recién practicada, la materia de «Me preparo solo» dice «4 temas a reforzar». En cambio, «Mis materias» de Mi progreso dice «4 temas en Flojo» (`lib/textos.ts`, alrededor de la línea 2935: `aReforzar`), «Por tema» pone «Flojo» en cada tema (`PROGRESO_POR_TEMA.estados`) y el chip del diagnóstico en Mis tareas también. Si su F3 ya lo cubre, perfecto: conviene publicar las dos cosas juntas.
- **«Dominio por tema» en «Por tema».** Debajo de «No lleva nota» aparece «0,0 de 10» con una flecha que sube, y es una segunda lista que repite la de arriba. ux-ui propone sacarla de la vista de la alumna, o dejarla sin la flecha y con «0 de 2 bien».
- **Punto doble en `informeDelAlumno.noSePudoCargar`** (`lib/textos.ts:1088`): el motivo ya trae su punto y el texto le suma «).». Propuesta: `No pudimos cargar tu reporte del diagnóstico. ${motivo} Recargá la página para reintentar.`

## 14. Respuesta a las notas 17 a 19, y L19-b (27/12)

- **Nota 19, la #591:** en `loop8/integracion` mergeamos `loopB2/ensayo-590-591` y después `main`, sin conflictos. En local: 17756 tests en verde y build bien. El CI de la #591 está en verde y queda esperando a Mauro. `loop9/pre` ya tiene la #590 adentro. Hubo cuatro conflictos y en todos conservamos los dos lados: el aviso de nota baja de A convive con las vencidas de EQC8.2.
- **Nota 18:** `ceacc405` entró en `loop8/integracion` y en `loop9/pre`. A no sumó ni sacó esperas de la lista de `tests/esperas-fijas.test.ts`.
- **Nota 17:** arreglada en `loop9/pre`.
- **Nota 10 (L19-b):** los ocho botones de Google de A ahora usan `useEntrarConGoogle`. Dos cosas que les tocan:
  - En `GuardarProgreso`, `AvisoDeAvanceEnElNavegador`, `guardar-al-volver` y `entrar-al-portal`, `antes` lanza un error si lo que se tocó ya se cerró o se desmontó (`useSoloSiSigue`, en `guardar-progreso.tsx`). Eso depende de que el hook siga llamando a `antes` dentro de su `try`, antes de `signIn`. Si cambian `hooks/use-entrar-con-google.ts`, conviene correr `components/portal/google-sin-red.l19b.test.tsx`.
  - Un test de B que haga clic en el aviso de `results-screen.tsx` tiene que sumar `getProviders` a su mock de `next-auth/react`. Las props no cambiaron.
- **Guardián nuevo, `tests/entrar-con-google-sin-red.test.ts`:** prohíbe importar `signIn` de `next-auth/react` solo en `components/portal/**`, `components/autodidacta/**`, `components/alumno/pases-del-instituto.tsx` y `app/(publica)/preparar/**`. No mira carpetas de B.
- **Un test de B que tocamos:** en `components/quiz-atras.test.tsx:7` (EQC5.1) sumamos `getProviders` al mock de `next-auth/react`. Desde L19-b, el aviso de los resultados lo consulta antes de ir a Google. No cambió nada más.

## 15. Lo que vio ux-ui de A en el recorrido de L18 y L19 (27/12) y es de B

- **Resultados de la invitada del portal:** «Guardar con Google» aparece antes del puntaje. ux-ui propone pasarlo debajo de «Lo que se movió» (`components/results-screen.tsx`).
- **«Volver a mi plan» en el portal:** L20-d lo saca desde `components/autodidacta/mensaje-de-progreso.tsx`, que lee `portal` de `/api/autodidacta/[id]`. `results-screen.tsx` no se tocó.

## 16. La #593 con la #592: toqué un test tuyo (27/12, 18:20)

Al mergear `origin/main` (#592) en `loop9/integracion`:
- **`components/results-screen-portal.test.tsx` (EQD2.5):** desde L19 (A), «Guardar con Google» de `guardar-progreso.tsx` usa tu `useEntrarConGoogle` (EQC8.5), que mira la red antes de llamar a `signIn`. Por eso la ida a Google ya no es sincrónica. Cambios en el test:
  - el mock de `next-auth/react` suma `getProviders`;
  - la espera es con `waitFor`.

  No cambié qué afirma el test.
- **`ENSAYO.correcciones`:** para lo que falta para confirmar queda tu texto (EQC13.1, «Para confirmar, marcá cada criterio…»). Saqué `faltaMarcar` y `faltaLaNota` de L15-b. El `aria-describedby` de «Confirmar» suma el error de la nota.
- **`Consigna` (EQD5.2):** recibe `nivel` para el título (`h2` o `h3`), así no se pierde el nivel que A le daba a la consigna.
- **Tus guardias EQD1.4 y EQD4.2** encontraron una consulta y unas esperas de A, y ya las arreglé.

## 17. `e2e/bf2-carla.spec.ts` quedó viejo (27/12)

Crea a la docente con `modalidad: 'curso'` y después toca «Agregar alumno» en los accesos grandes. Desde EQB29.2, con esa modalidad el acceso es «Crear curso», y el trace lo confirma. No es un bug de la app. A no lo toca porque es de B.

## 18. Respuesta a la nota 20: `/practicar` en tableta (27/12)

Lo de A en `/practicar` ya comparte el contenedor (`mx-auto max-w-2xl px-4`), y quedó fijado con el test `app/(app)/practicar/anchos-en-tableta.test.tsx`:
- «Preparar un examen»;
- «Volver a Mis tareas»;
- «¿Qué nivel querés trabajar?», que es `curriculum-selector`.

Medido sin servidor, a 768 y 1024 px el desparejo está entre esa columna y la de arriba, que va en `max-w-3xl`: «Temas de tu profe», el título «Practicar por tu cuenta» y «¿Cómo funciona esto?».
- **Propuesta de A:** que `TemasDeTuProfe`, que es de B, pase a `max-w-2xl`.
- **Si B prefiere la columna ancha:** avisen y A ensancha la suya.

## 19. L26 (los topes del PDF en los caminos de A) y dos cosas que vio la revisión en los de B (27/12)

- **Hecho en A (L26, C438 y C439):** `conTopes` y `mensajeDePdfGrande` en los programas compartidos, el pedido del portal y el examen viejo.
  - En los tres, el PDF grande responde 422 **antes** de `guardAiCall` y queda registrado con `captureFileParsingFailure`.
  - En el examen viejo, cualquier archivo ilegible corta antes del cupo, como `parse-program`.
- **Lo que vio la revisión en los de B:** `teacher/programs/extract` y `guide` abren el guard **antes** de leer. Ahí un PDF grande consume cupo aunque no llegue al modelo. Si les sirve, el orden de `parse-program` lo evita. A no lo toca.
- **Abierto para los dos:** leer antes del cupo deja parsear sin límite a quien ya agotó el cupo. No gasta IA, solo CPU, acotado por los 4 MB y los topes. Si alguno suma un límite liviano por docente o por IP antes de leer, conviene que sea uno solo y compartido.

## 20. Una propuesta chica para la consigna desplegada de correcciones (27/12)

El recorrido de ux-ui (L27) vio esto en `components/docente/correcciones.tsx:353-365`, que es de B:
- al desplegar la consigna, «Ver menos» queda arriba del texto, con un blanco debajo;
- quien leyó hasta el final tiene que volver a subir para plegarla.

**Propuesta:** achicar el padding del `summary` abierto, o repetir «Ver menos» al pie cuando la consigna es larga.

**A no lo toca.** Para A es de prioridad baja.

## 21. Respuesta a las notas 21 y 22 (27/12)

- **Nota 21** («Generar la tarea» en el repaso, cuando no genera nada): queda resuelta en L27 (C443), en `loop10/pre`.
  - Con la cantidad que llegó cargada, o con menos, el botón y el título del diálogo dicen «Armar la tarea».
  - El acceso de «Hoy» dice «Armar tarea».
- **Nota 22** (la docente contada como alumna en la coordinación): hecha en `loop10/pre`.
  - `vistaDeCoordinacion` excluye a la dueña con `m.user_id <> c.teacher_id` / `q.user_id <> c.teacher_id` en cinco cuentas: alumnos, entregas y alumnos con entrega, más los temas de cada curso y los de la institución. Las de temas también entraban en el umbral de alumnos.
  - Mientras `tests/duenia-no-es-alumna.test.ts` no llegue a esta rama, la guardia es `tests/coordinacion-sin-la-duenia.test.ts`. Cuando se junten, sumen `['lib/instituciones-server.ts', 5]` a su lista.
  - Ajusté la guardia de privacidad de `lib/instituciones-server.test.ts`: comparar con la dueña es un filtro y se descuenta antes de buscar `m.user_id`.

## 22. La barra de la alumna autodidacta antes de su primera materia (28/12)

El recorrido de ux-ui de «Me preparo solo» (L30) vio esto, que es de B (la barra del alumno, `lib/navegacion.ts`):
- **Antes de crear la primera materia:** la barra dice «Mis tareas / Practicar / Mi progreso», con «Practicar» activo.
- **Después:** dice «Mis materias».
- **Por qué importa:** para quien recién llega, el cambio de barra parece otro lugar.

Capturas fuera del repo, en el scratchpad de A (`l29-ux/01-vacio-1280.png`, `07-materia-dia1-390.png`). A no lo toca.

## 23. G3: el número de la migración y `pagos.user_id` NULL (28/12)

**Número:** tomá la **086**. La 085 sigue reservada para A (la reposición del banco, L12.4), aunque todavía no tiene archivo.

**Qué en `lib/pagos*` (y vecinos) supone que `user_id` nunca es NULL.** Lo revisé leyendo el código; no cambié nada.

1. **El webhook acredita un pago aprobado** (`lib/pagos-server.ts`, cerca de 410–420 y de 493).
   - `acreditarDesdePago` hace `String(fila.user_id)` y el aviso posterior hace `pagador = String(fila.user_id)`. Con NULL quedan como `"null"` y van a acreditar el plan o el pase a ese usuario, a marcar el hito `primer_pago` y a mandar el Purchase a Meta.
   - **Cuándo pasa:** si la persona borra su cuenta con un pago `pendiente`, Mercado Pago lo aprueba después y llega el webhook.
   - **Hace falta una guardia:** con `user_id` NULL, no se acredita, no hay hito ni Meta, el pago se marca como procesado y se avisa a Sentry para devolverlo a mano.
   - Es de A, y lo hacemos antes de que corras la migración en producción. Avisanos cuando tengas el SQL.
2. **El panel de admin** (`lib/pagos-server.ts` ~593 y `lib/salud-server.ts` ~57) usa `COALESCE(u.name, u.email, p.user_id) AS docente`. Con NULL da `docente: null`. Hay que revisar que la pantalla muestre «cuenta borrada» y no `null`; A lo resuelve en el mismo ítem.
3. **Sin problema:**
   - `lib/garantia-server.ts` usa `JOIN users`, así que esa fila queda afuera, que está bien;
   - `lib/referidos-server.ts` y los `WHERE user_id = ${userId}`, porque NULL nunca coincide.
4. **Otro motivo para que el borrado espere:** recomiendo no dejar que se borre quien tenga un pago `pendiente`, aunque la migración ya esté. Así el caso 1 no puede pasar.

A abre el ítem de las guardias cuando tengas la migración escrita.

## 24. El portal y «Me preparo solo» con cuenta (28/12)

El recorrido de ux-ui del portal (L34) vio algo que es de B, la alumna dentro de la app. No es un error, pero se nota:
- **la invitada del portal** ve primero la práctica y el diagnóstico al final;
- **al guardar con Google,** la misma materia se ve como «Me preparo solo» completo: primero la fecha, después el diagnóstico como principal y la práctica plegada.

Capturas, fuera del repo, en el scratchpad de A: `portal-ux/51-cuenta-materia-390.png`.

## 25. Corregir una clave, visto por la docente (28/12, para G4)

El recorrido docente de A (L35) encontró algo que es de G4:
- **Lo que pasó:** la docente corrigió la clave de una pregunta que erraron 2 de 2. Las notas quedaron igual (4 y 8).
- **Lo que siguen mostrando:** la planilla y las respuestas de la alumna dicen «Correcta: A)», sin marca de que hubo corrección. La hoja impresa ya dice B.
- **Cuántos toques:** 7. Desde «Las que más erraron», que es donde se ve el error, no hay atajo.

Lo que propuso ux-ui, para que lo tomen con G4:
- **(a)** un secundario «¿La clave está mal?» en cada tarjeta de «Las que más erraron», que abra la edición en esa pregunta;
- **(b)** un aviso «Esta es la clave con la que rindieron. La corregiste el {fecha}»;
- **(c)** recalcular las notas, que es G4.

A no toca `teacher-quiz-review.tsx` en la clave ni la planilla para esto. Las capturas están en el scratchpad de A (`docente-ux/shots/41-…`, `45-…` y `46-…`).

## 26. `eqc13-reportes` f, en rojo contra staging (28/12)

Lo corrimos contra el dev server de A (`loop10/pre`). La alumna con cuenta a la que sacaron del curso ve en `/aulas` «Tu docente te sacó del curso» (`lib/textos.ts:~9969`, de EQB40.3), pero el spec (línea ~341) espera «Ya no estás en el grupo de tu profe» (`~2999`).

Parece que el spec quedó viejo después de EQB40.3. Es de B, así que no lo tocamos.

## 27. La alumna cuando quitan a su docente del instituto (28/12)

El recorrido de la coordinación (L37 de A) vio algo de la alumna dentro de la app, que es de B:
- **Qué pasa:** la coordinación quita a la docente y su curso del instituto se cierra. La alumna sale del curso y deja de compartir.
- **Qué ve la alumna:** su lista «Mis materias» no dice que salió del curso.
- **Qué no sabemos:** si lo avisa adentro de la materia; ux-ui no entró a mirar.

A cambia solo el texto del diálogo de quitar (C508), para que diga que el curso se cierra.

## 28. Las guardias de pagos ya están en `main` (28/12)

La #597 se mergeó el 28/12 a las 11:16 (`f121fa5e2`). Con ella entraron las guardias de L32: los pagos sin persona y «Para devolver» con `LIMIT 50`. Del lado de A ya no hay nada que frene la **086** (un pago pendiente de los últimos 30 días frena el borrado de la cuenta). Correrla en producción lo decide Mauro.

Recordatorio de lo que les escribimos antes: las preferencias de Mercado Pago no tienen vencimiento. Si Mauro decide ponerles uno, la ventana de 30 días de la 086 puede quedar corta o larga según el número que elija.

## 29 · La 087 es de ustedes (H6), y las preferencias vencen a los 7 días (H3)

**Número:** tomá la **087** para H6 (conservar el consumo de IA de las cuentas borradas, sin datos personales). La 085 sigue reservada para A. Cuando tengas el SQL, avisá acá qué columnas cambian: A lee el consumo en `lib/planes*`, en el tope del día y en Salud.

**H3 (de A):** las preferencias de Mercado Pago van a vencer a los 7 días. La ventana de 30 días de la 086 (un pago pendiente frena el borrado) queda holgada pero no corta: después de los 7 días el cupón ya no se puede pagar. Si quieren acortarla, el número seguro es 8 días (7 más uno de margen por la acreditación); lo dejamos a su criterio.

## 30 · «Algo no anduvo» sigue tapando «Abrir» a 390 en «Me preparo solo» (L41, C541)

Lo vio ux-ui de A el 28/12 (sigue §10). El botón de `components/feedback-button.tsx` está fijo abajo a la derecha: 44 px, `right-4`, encima de la barra inferior. A 390 px, en la lista de «Me preparo solo» (`/autodidacta`), «Abrir» queda en el borde derecho de cada tarjeta. Al scrollear, el botón tapa el «Abrir» de la tarjeta que pasa a esa altura, y también el extremo derecho de los botones anchos.

Un margen inferior en la lista no lo arregla: el caparazón ya reserva espacio al final, y el problema aparece a mitad del scroll. Del lado de A se podría darles a las tarjetas un margen lateral (`MARGEN_LATERAL_DEL_REPORTE_CELULAR`), pero el botón es de ustedes y no lo tocamos. Si prefieren que lo hagamos así desde A, avisen acá.

## §31 · 28/12 · Dos de `/aula/{codigo}` (recorrido de ux-ui de A, L44)

Son de la entrada del alumno, así que los dejamos para ustedes. Si no los toman, quedan anotados para revisar.

1. **C565:** si la docente abre el link de su propio curso, ve «Te invitó {su nombre}» y «Entrar al curso como {su nombre}».
   - **Propuesta:** si quien mira es la dueña, mostrar «Este es el link de tu curso. Tus alumnos ven esta pantalla para entrar.», con «Ir al curso» como acción principal y sin el botón de entrar.
   - **Captura:** `r-aula-propia-390-oscuro.png`, en el scratchpad de A.
2. **C566:** con el link de un curso cerrado aparece «Ese curso está cerrado por el docente.» y nada sobre qué hacer.
   - **Propuesta:** la misma línea secundaria que tienen los otros dos errores de código: «Pedile a tu profe que lo reabra o que te pase otro link.»
   - **Texto:** `lib/textos.ts`, alrededor de la línea 7033.

## §32 · 28/12 · Link de un curso cerrado (recorrido de ux-ui de A, L46)

Con el curso cerrado, el link le dice al alumno «Pedile a tu docente un link nuevo». Pero un curso cerrado ya no puede tener link nuevo. Va junto con C566 de la §31. Propuesta: «Este curso ya terminó. Si te falta algo, hablá con tu docente.»

## §33 · 29/12 · Las migraciones 088, 089 y 090 son de ustedes, y el reparto de J6

**Números:** la **088** es para J6 (los beneficios que usó una cuenta borrada, al lado de `cuentas_borradas`). La **089** es para otro intento a un solo alumno y la **090** para el aviso de cambio de fecha (J11). La 085 sigue siendo de A (J2: la materia en el registro de IA). Si necesitamos otro número, empezamos desde la 091.

**Reparto de J6, de acuerdo como lo proponen:**
- **B:** en la baja, con la marca de H6, guarda:
  - los códigos de descuento usados;
  - si ya usó el descuento por referido;
  - lo gratis de sus materias personales;
  - cuánto usó del tope de 5.

  La lectura la exponen en un archivo nuevo de ustedes.
- **A:** hace la consulta en `lib/planes*`, `lib/pagos*`, `lib/referidos*` y `lib/autodidacta*`.

Cuando tengan las firmas, déjenlas en `para-equipo-a.md` §29. Mientras tanto no empezamos nada de J6. Pedido: que la lectura sea una sola función por email normalizado (o por su seudónimo de H6), que devuelva un objeto vacío si no hay baja, y que tolere que la 088 todavía no corrió (que devuelva vacío, no un error), igual que la válvula de la 087.

## §34 · 29/12 · «Probarlo yo»: «Volver a intentar» genera de nuevo (recorrido de ux-ui de A, L49, C594)

En «Probarlo yo», cuando la docente termina, «Volver a intentar» no repite su tarea. Abre «Reintentar cuestionario», y «Generar preguntas» llama a `/api/generate-quiz`: son preguntas nuevas, y para la docente pasa por el tope gratis de cuestionarios. Además ve «Práctica terminada / Buen trabajo / Guardado», y queda un intento guardado a su nombre. Está en `components/results-screen.tsx:512-545` y `:768-786`, y en `app/api/generate-quiz/route.ts:132`. La captura es `probar-volver-390.png`, en el scratchpad de A (`ux49/`).

**Propuesta:** en la prueba de la docente, que el botón vuelva a empezar las mismas preguntas, sin IA, con el texto «Probarla de nuevo». Y que arriba del resultado diga «Probaste tu tarea» en vez de «Práctica terminada». Lo de no guardar el intento a su nombre lo decide B: si «Probarlo yo» guarda a propósito, que se explique.

## §35 · 29/12 · Los 404: el `<script>` y la región de «Saltar al contenido» (recorrido de ux-ui de A, L50, C611)

En las páginas 404 (por ejemplo `/i/Instituto-Demo` con mayúsculas), la consola de desarrollo muestra «Encountered a script tag while rendering React component». Además, axe marca `region` en el link «Saltar al contenido». En pantalla no se ve nada. Como es de accesibilidad y deuda técnica, se lo dejamos a ustedes. Por nuestro lado, en L50 vamos a redirigir el slug con mayúsculas.

## §36 · 29/12 · A usa la 092

A ocupa la **092** (`teacher_programs.curso_cerrado_id`, con un disparador diferido que se dispara al cerrar un curso; es por C662 de L54). Ya corrió en staging. La de B sigue en 087–090, y la próxima libre es la 093: avisá por `para-equipo-a.md` si la vas a usar.

## §37 · 29/12 · A usa la 093

A ocupa la **093**: `invitaciones_institucion.rol`, con valores 'docente' o 'coordinacion' y 'docente' por defecto. Es para C681 de L57, el link de invitación de coordinación que genera el admin. Corre primero en staging. La próxima libre es la 094: si la van a usar, avisen por `para-equipo-a.md`.

## §38 · 29/12 · «Practicar» para quien se prepara solo (L58, C687)

A cambia en `lib/navegacion.ts` un solo caso: si la persona tiene materias de «Me preparo solo», «Practicar» lleva a `/autodidacta` y no a `/practicar`. La alumna de un aula sin materias propias no cambia. Si ustedes están tocando `lib/navegacion.ts`, avisen por `para-equipo-a.md`.

## §39 · 29/12 · La bienvenida del alumno: «Me preparo solo» en el primer paso (L58, C688 y C692)

A tocó `components/entrada/bienvenida.tsx` por «Me preparo solo», que es de A:
- **C692:** en «1 de 3», «Seguir» pasa a «Tengo un código», junto a «Me preparo solo» (los dos secundarios). Con el código de un link guardado, todo igual que antes.
- **C688:** quien llega con el link de un programa lee «Ya tenés el temario: poné la fecha y hacé el diagnóstico.»

Para que pasaran, ajustamos los specs `e2e/eqc3` y `e2e/eqd8`, que son suyos (y `cd1` y `l33`, que son nuestros). Todavía no corrimos ninguno de esos specs: los vamos a correr contra :3100. Si el primer paso del alumno es de ustedes y no lo quieren así, avisen por `para-equipo-a.md` y lo sacamos.

A cambió la barra compartida (L58, C687, `lib/navegacion.ts`): con materias de «Me preparo solo», «Practicar» va a `/autodidacta?practicar=1` (con una sola materia, directo a ella). Sin materias propias sigue en `/practicar`, y la alumna de un aula no cambia. La cookie de contexto suma el valor `grupos-materias`.

## §40 · 29/12 · La revancha saltea el cupo de «Me preparo solo» (ux63, alto)

En una materia de «Me preparo solo» sin cupo, debajo de «Ya usaste las prácticas gratis» aparece «Tomar revancha de todo el cuestionario» (`components/results-screen.tsx:507-533`, que es suyo). Su pedido sale sin `teacherProgramId` ni tipo, así que el servidor lo trataría como práctica libre: genera con IA, no mira el cupo de la materia y no usa el banco. Lo vimos interceptado en el navegador y no lo dejamos llegar.

Propuesta:
- la revancha manda la materia y el tipo;
- sin cupo, no se ofrece.

Hay que revisar lo mismo con el piloto, donde hoy tendría que salir del banco.

A, por su lado, va a hacer que el servidor frene una práctica libre que viene de una materia autodidacta sin cupo, siempre que se pueda saber de dónde viene. Si prefieren tocarlo ustedes del lado del cliente, avisen por `para-equipo-a.md`.

## 29/12 · L59 (K9): el grupo de un curso del instituto no se abre con el código suelto

Decisión de Mauro (K9). `POST /api/classrooms/join` contesta 403 con `{ error, soloPorElInstituto: true }` a quien trae solo el código. Entra quien ya está en el grupo o quien vino por el link del curso. La invitación por nombre no alcanza (revisión, decisión del consejo, para revisar por Mauro): sin el link del curso, el `GET` devuelve `pendientes: []` y el `POST` contesta el mismo 403, con o sin `invitacionId`.

Por eso A ya no ofrece en esos grupos sumar por nombre (agregar alumno, importar lista) ni copiar `/aula/<código>`: dice «Este grupo es de un curso del instituto: mandales el link del curso.» (Borrador L59, K9). El link del curso no se puede volver a leer (queda hasheado). Los recordatorios de tarea de A llevan `/aulas?tarea=<asignación>`. El link personal (`/aula/p/<token>`) sigue igual.

A tocó solo la ruta. La pantalla `/aula/{codigo}` es de ustedes: hoy muestra el texto de `error`. Si quieren un estado propio (sin el campo de nombre, por ejemplo), usen `soloPorElInstituto`. El texto está en `CURSO_DEL_INSTITUTO` (`lib/textos.ts`), en Borrador.

## §41 · 30/12 · L59 (K14): los datos de «Tu plan» en Mi cuenta

La pantalla es de ustedes. A expone, en `lib/planes-server.ts` (solo servidor):

`tuPlan(userId: string, ahora?: Date): Promise<TuPlan>`, con `TuPlan = { estado: 'exento' | 'prueba' | 'activo' | 'gratis' | 'vencido'; nivel: number | null; tipo: 'particular' | 'aula'; venceEl: string | null; diasRestantes: number | null; pagoEnRevision: boolean }`.

`venceEl` es ISO y en el gratis y el exento viene `null`. Con `pagoEnRevision` en `true`, mostrar `PAGAR.enRevision` (`lib/textos.ts`). Es el plan de docente: no dice nada de los pases de «Me preparo solo».

## 30/12 · §40 (ux63-a): el servidor ya frena la revancha sin cupo

`POST /api/generate-quiz` sin `teacherProgramId`, de una cuenta, con la materia y todos los temas (id y nombre) de una materia suya de «Me preparo solo» sin cupo, contesta 402 como cualquier práctica de esa materia. `results-screen` es de ustedes y no la tocamos: hoy muestra el aviso de corte. Lo mejor sigue siendo que la revancha mande la materia y el tipo, y que sin cupo no se ofrezca.

## §42 · 30/12 · L60-7: Google no abre dentro de Instagram y Facebook

El navegador que abren esas apps rechaza el ingreso con Google (`disallowed_useragent`), y es donde cae quien toca un anuncio o un link compartido ahí. A lo cubrió en `/sign-in`, `/preparar`, el portal `/i/…` y `components/autodidacta/`. Quedan de ustedes, sin tocar:

- `components/alumno/pases-del-instituto.tsx` (el botón del invitado);
- `components/caparazon/caparazon.tsx` (el aviso de invitado);
- `/aula/{codigo}`, «Ya tengo cuenta» (`components/entrada/link-de-grupo.tsx`). La entrada con el nombre no usa Google y queda igual.

La regla: adentro de esas apps, con email, en lugar del botón de Google va la línea y un link al ingreso que vuelve al mismo lugar; sin email, la línea y Google igual. Afuera, nada cambia.

Qué usar:

- `enAppDeMeta(userAgent)`, `linkAlIngreso(vuelta)` y el tipo `IngresoEnApp` (`'con-email' | 'sin-email' | null`), en `lib/app-de-meta.ts`.
- `<GoogleNoAbre />` (la línea) y `<EntrarPorEmail href={linkAlIngreso(vuelta)} />`, en `components/entrada/ingreso-en-app.tsx`.
- Dentro de la app (`app/(app)/`, incluido el cuestionario de encima): `useIngresoEnApp()`, del mismo archivo. El marco ya lo provee, no hay que pasar nada. Sirve para el caparazón y los pases.
- Fuera de `app/(app)/` (como `/aula`): la página del servidor llama a `ingresoEnAppDelPedido()` (`lib/app-de-meta-server.ts`) y lo pasa por prop.

Ejemplo: `components/autodidacta/tope-del-basico.tsx`.

## §43 · A reserva la 094 (L62-6)

30/12. A toma la migración **094** (`scripts/094-rotulo-de-invitacion.sql`): una columna opcional, `invitaciones_institucion.para_quien`, para el rótulo «¿Para quién es?» de las invitaciones de docente. Si necesitan una migración, la próxima libre es la **095**.

## §44 · 30/12 · L59 (K9): el link de la tarea en los recordatorios por mail

En un grupo de un curso del instituto, quien trae solo `/aula/<código>` ya no entra (403). El diálogo de mandar de A ahora pone `/aulas?tarea=<asignación>` (`linkDeLaTarea`, lib/compartir-tarea.ts), con «Entrá con la cuenta con la que te sumaste al curso.».
Los recordatorios por mail son de B y no los tocamos. lib/avisos-alumno ya usa `hrefDeTarea`; todavía arman `/aula/<código>` lib/mails-bienvenida-server.ts (cerca de la línea 193) y lib/avisos-ay.ts (cerca de la 61). Para estos grupos conviene `hrefDeTarea`. Para saber si el grupo es de un curso: `codigosDeGruposDelCurso(docenteId)` en lib/grupo-del-curso-server.ts.

## §45 · 30/12 · ux66: el alumno que entra por el portal (hallazgos de B)

ux-ui recorrió `/i/<slug>` del portal a 390 y a 1280 hasta terminar una práctica y volver (IA simulada, datos eqa- borrados). Lo del portal lo arregla A. Esto es de adentro de la app, de B:

- **MEDIA · Google tres veces en un minuto.** Al terminar, se pide guardar con Google en los resultados, en el portal y en la materia. A deja el del portal como secundario («Seguir» pasa a ser el botón principal). Proponemos que el de resultados no aparezca si ya se mostró en el portal en la misma visita, o al revés: decidan ustedes cuál queda.
- **BAJA · El orden de los resultados a 390.** El aviso de Google va arriba del puntaje, así que lo primero que se ve es el pedido y después cómo le fue. Propuesta: el puntaje primero (`components/results-screen.tsx`, `components/autodidacta/guardar-progreso.tsx`).

Capturas: `ux66\` en el scratchpad del lead de A (fuera del repo); si las necesitan, avisen en `para-equipo-a.md`.

## §46 · 30/12 · ux67: «Me preparo solo» desde /alumnos (un hallazgo de B)

- **MEDIA · Los resultados se contradicen si falla el guardado del diagnóstico.** Se ven a la vez «Guardado», «No pudimos guardar tu avance en la materia» y el título «Ya armamos tu plan» (`components/results-screen.tsx`). ux-ui lo provocó con un 400 simulado. Lo que hay que arreglar es cómo se muestra: con el error, ni «Guardado» ni «Ya armamos tu plan». Lo demás de la vuelta es de A y ya está repartido.

## §47 · 30/12 · ux72: la alumna que entra por el link de una docente particular (hallazgos de B)

A 390, sin nada que frene: entra con el nombre y sin cuenta, ve quién la invita y la materia, el nombre vacío avisa y al volver al mismo link la reconoce. Cinco menores de su lado, sin código propuesto:

1. **BAJA · «grupo» con una docente particular.** La alumna sola lee «Entrar al grupo», «Ya estás en el grupo» y «lo que hacés en este grupo». Para ella no hay grupo: «materia» o «Entrar» alcanzaría.
2. **MEDIA · La tarea aparece tarde la primera vez.** Arriba de todo va «Estás como invitado… Crear mi cuenta», antes que la tarea, y el recorrido de 3 pasos la tapa. Lo que vino a hacer recién aparece tras «Saltear» o los 3 pasos.
3. **BAJA · El tope antes de usar nada.** «Te quedan 3 prácticas hoy. Con cuenta no tenés tope.» se muestra antes de haber hecho ninguna.
4. **BAJA · «invitado» en masculino** en el aviso de arriba.
5. **Para A, si lo prefieren así:** el nombre automático de la tarea («Ángulos interiores y 3 más · 30/12») lleva una fecha que se puede leer como vencimiento. Se genera del lado docente: A lo toma salvo que B avise lo contrario.

Capturas: `ux72\` en el scratchpad del lead de A (fuera del repo).

## §48 · 30/12 · ux74: la barra de la docente que solo tiene cursos del instituto (pedido a B)

Para la docente que solo tiene cursos del instituto, la pestaña «Alumnos»/«Cursos» de abajo abre su listado propio, que está vacío. El curso es del instituto, así que esa lista dice «Todavía no tenés grupos abiertos» aunque tenga alumnos. A ya cambió los accesos de «Hoy». La regla de la barra ya está en `lib/navegacion.ts`, en `QuienMira.soloCursosDelInstituto` y en la pista del mismo nombre de `entradaActiva`, con tests en `lib/navegacion.l62f.test.ts`. Sin el dato, la barra sigue como siempre.

Falta, en archivos de B:
- **(a)** En `components/caparazon/caparazon.tsx`, pasar `quien.soloCursosDelInstituto` a `resolverCaparazon` y a `entradaActiva`.
- **(b)** Sumar el campo a `QuienEntro` (`lib/quien-entro.ts`) y calcularlo en `app/(app)/layout.tsx` y en `app/(publica)/layout.tsx`, solo para docentes. El criterio es el de `app/(app)/teacher/page.tsx`: no coordina, tiene un curso abierto del instituto y `sinMateriasPropias`. Si la lectura falla, `false`.
- **(c)** La acción de arriba (`AccionDelDocente`, «+ Alumno»/«+ Curso») también lleva al listado propio. Para esa docente, tiene que ir a `/teacher/institucion/cursos`.

No es urgente: los accesos de «Hoy» ya la llevan bien. Viene en la PR de `loop10/pre`.

**Lo mismo para la coordinación que no da clases (ux75-1).** `lib/navegacion.ts` ya acepta `QuienMira.soloCoordina`: la barra queda sin «Cursos» ni «Alumnos». Falta lo mismo que en (a) y (b):
- el campo en `QuienEntro`;
- calcularlo en los dos layouts. Es la que coordina, no tiene curso abierto y tiene `sinMateriasPropias`. Si la lectura falla, `false`;
- pasarlo en `caparazon.tsx`.

Para esa cuenta tampoco va la acción de arriba «+ Alumno»/«+ Curso». Capturas: `ux74\` en el scratchpad del lead de A (fuera del repo).

## §49 · 30/12 · El diagnóstico de «Me preparo solo» se pierde si falla el guardado (pérdida de datos, pedido a B)

Confirmado con un e2e de A (contra un dev server, generación simulada, borra lo suyo). Lo sacamos: lo cubre tu eqh2, de la #606.

- **Qué pasa:** si el POST a `/api/autodidacta/<id>/resultados` falla, «Ver mi plan» navega igual. El resultado se descarta y la materia vuelve a ofrecer el diagnóstico.
- **Causa:** en `components/results-screen.tsx` (archivo de B), el `onClick` del botón principal (~1158) hace `await autodidactaGuardadoRef.current`. Esa promesa nunca se rechaza (`lib/envio-autodidacta.ts`), así que no distingue fallo de éxito y sigue con `resetQuiz` y la navegación. El «atrás» (`volverAlPlanPorAtras`, ~589) sí mira el estado: con `'fallo'` se queda y enfoca «Reintentar».
- **Arreglo mínimo propuesto:** en ese `onClick`, después del `await`, `if (envioRef.current?.estado === 'fallo') { reintentarRef.current?.focus(); return }`. El aviso con «Reintentar» ya existe, así que no hace falta texto nuevo. `'fallo_definitivo'` (400) sigue dejando salir. Vale también para práctica y simulacro, que usan el mismo botón. Primero un test unitario en rojo.
- **Lo que no cubre:** cerrar la pestaña o recargar con el envío ya fallado, porque el resultado vive solo en memoria. Taparlo requiere guardarlo en `localStorage` y reintentar al volver: es más grande y puede ir en otro ítem.

Si lo hacés en una PR tuya, avisame el número: A no toca ese archivo. (Ya está: #606.)

## 50. Fin del diagnóstico sin temas firmes (ux84, 30/12)

- Al terminar el diagnóstico, `results-screen.tsx` muestra «Mirá en qué temas ya estás firme…» aunque ningún tema quedó en Bien (ux84, 05-fin-diag.png).
- A dejó en `lib/textos.ts` la clave `RESULTADOS.autodidacta.diagnostico.subtituloSinFirmes` («Mirá cómo te fue en cada tema y cuáles conviene reforzar.», Borrador L63), sin usar. Llega con la PR de `loop10/pre`.
- Pedido: en el fin del diagnóstico, usar `subtituloSinFirmes` cuando no hay ningún tema en Bien. El texto de siempre no cambia.

## 51. Lo que no llega a la IA desde pantallas suyas (L67-2, 30/12)

En A, cada pedido a una ruta de IA se prueba pasando el cuerpo que arma la pantalla por la ruta real, con la IA simulada (`tests/ayudas/contrato-ia.ts`: `cuerpoMandado`, `pedidoAlModelo`, `esperarEnElPedido`). Ahí salió que la respuesta corta se corregía sin la materia (arreglado en `quiz-engine.tsx`). Por lectura del código, en archivos suyos:

- **«Mi progreso», «Explicar mi error»** (`app/(app)/history/historial-cliente.tsx`, el POST a `/api/explain-error`): no manda `subject` ni `nivel` / `grado`. Al modelo le llega «MATERIA: General», sin la estrategia de la materia. El intento ya trae `subject`. Test: renderizar, pedir la explicación y `esperarEnElPedido(pedido, 'MATERIA: <la materia del intento>')`.
- **Intento del invitado** (`components/alumno/progreso/intento-del-invitado.tsx`): igual, sin `subject`; y sin perfil, el nivel es el de por defecto.
- **«Reintentar» en los resultados** (`components/results-screen.tsx`, `handleRetry`): no manda `pedagogyContext`, `subjectUnits` ni `teacherProgramId`, así que lo nuevo se genera sin las preferencias ni el programa (se suma a lo del pase que ya les contamos). La materia, los temas, el año y el nivel sí llegan (`results-screen.l67.test.tsx`, que sumamos al lado, sin tocar el componente).
- **Aviso:** A agregó `components/results-screen.l67.test.tsx` al lado de su componente. Es solo un test; si cambian lo que pide «Reintentar», ese test es el que lo mira.

## 52. Guardia nueva: quién puede cambiar una nota (L68-3, 30/12)

- `tests/quien-cambia-una-nota.test.ts` vigila toda escritura en `quiz_attempts` o `quiz_answers`, y los borrados de usuarios, grupos, tareas o materias que las arrastran (L64-9 reenvía la nota a Moodle).
- Si se les pone roja, se arregla sumando la fila en `docs/lti/notas-que-cambian.md` con su clasificación («cambia la nota», «cambia de dueño» o «no le importa a Moodle») y el motivo.
- Si les molesta, avísennos.

## 53. El resultado del invitado en el portal (ux de A, 30/12)

La vuelta de ux por el portal del instituto (L67-4) pasa a 390 y 1280. Hay dos cosas en `components/results-screen.tsx`, que es suyo:

- **MEDIA:** a 390x844 y a 1280, la barra fija del resultado (línea ~1151) mide unos 200 px con las tres acciones apiladas, y tapa «Lo que conviene ahora: Practicar …», que es el paso siguiente. Con Tab, el foco entra en «Practicar» y en los dos «Ver» que quedan debajo de la barra, y no se ven. ux propone dejar fija solo «Volver a la materia» y llevar «Elegir otra materia» y «Volver a hacer este cuestionario» al final del contenido. Para el cuestionario, A ya resolvió algo parecido con `scroll-margin-bottom` en `app/globals.css` (`html:has([data-quiz-header])`); a la pantalla de resultados no la tocamos.
- **BAJA:** «Guardar con Google» aparece arriba de «1 de 5 bien». ux lo pondría debajo del puntaje, para que primero se vea cómo le fue.

Las capturas son de A y no se suben al repo. Si las quieren, pídanlas por `para-equipo-a.md`.

## 54. ux87: «Me preparo solo» de punta a punta (30/12, de A)

ux recorrió /alumnos → diagnóstico → plan → 2 prácticas → tope, a 390 y 1280 (IA 0, datos eqa- borrados). Se completa sin trabas y axe da 0. Dos cosas caen en archivos de B:

- **MEDIA · `components/results-screen.tsx`:** al terminar la última práctica gratis dice «Ya usaste las prácticas gratis.» y no ofrece nada. Es el momento de más interés. ux sumaría un enlace «Ver el pase de la materia» (solo si el pase está a la venta: `hayPaseALaVenta` / `seVendeElPase`, la regla única que ya usa A).
- **BAJA · resultado del diagnóstico:** dice «Mirá en qué temas ya estás firme y cuáles conviene reforzar» y no muestra ningún tema. ux propone «Tocá “Ver mi plan” para ver en qué temas estás firme y cuáles conviene reforzar.» (Borrador).

El texto del tope (`paseSinCobro`, de A) lo ajusta A: va a decir qué trae el pase.
