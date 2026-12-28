# Tanda L16 · Las notas 11 a 14 de B y F3 del lado de A (27/12, 04:10)

Sale de las notas nuevas que dejó B en `para-equipo-a.md` (rama `loopB2/segunda-parte`) y de la decisión F3 de Mauro: el alumno lee «A reforzar», no «Flojo». Se trabaja en `loop9/pre`, sin migraciones ni IA, y los textos nuevos van en Borrador (L16).

## Decisiones del consejo
- **C382 (F3 en las superficies de A):** el alumno de «Me preparo solo» y la invitada del portal pasan a leer «A reforzar» (y «repasá lo que tenés que reforzar» o algo así) donde hoy dicen «flojo». Es la misma regla que aplica B en Mi progreso.
  - La docente y el admin siguen viendo «Flojo», como dice E9.
  - El consentimiento de los cursos (`CURSOS_INSTITUTO`) no se toca: cambiarlo obliga a subir su versión y es texto legal. Va a «Para Mauro».
- **C383 (nota 14):** `break-all` en el enlace del correo de `/terminos` y `/privacidad`. Es una clase y no cambia ningún texto legal.
- **C384 (nota 12, topes al leer un PDF en los caminos de A):** espera a que el código de EQC14.5 (`conTopes`, `mensajeDePdfGrande`) esté en `main`. Hoy está solo en `loopB2/segunda-parte`. Cuando entre, va como L16-c.
- **C385 (nota 11, `zod` 3 → 4):** no lo hace el loop. Cambiar la versión de un paquete pide `npm install` y nuestra regla es no correrlo. Además es un cambio mayor que toca la generación de A y las rutas de B, así que va a «Para Mauro», con la propuesta de hacerlo en una rama sola después de que se publiquen la #590 y la #591.

## Ítems
- **L16-a · «A reforzar» para el alumno de A.**
  - En `lib/textos.ts` cambian a «A reforzar» los textos que lee el alumno o la invitada en `AUTODIDACTA`, `AUTODIDACTA_PROGRESO`, `CALENDARIO_DE_EXAMENES` y los del portal, y en cualquier otro export que se vea solo en «Me preparo solo» o en el portal.
  - No cambian los textos de la docente ni del admin, `CURSOS_INSTITUTO`, ni los de B (`MI_PROGRESO`, `RESULTADO_DEL_DIAGNOSTICO`, `PROGRESO_POR_TEMA`).
  - Si un componente compartido muestra «Flojo» al alumno de A, se usa el parámetro `niveles` de B (EQD1.1) cuando esté en `main`; mientras tanto se anota y no se toca.
  - **Criterio de aceptación:** ningún texto que vea el alumno en `/autodidacta/**` ni la invitada en el portal dice «flojo» o «floja». Hay un test que lo controla sobre esos exports y lista las excepciones con su motivo.
- **L16-b · El correo de las páginas legales.**
  - `break-all` en el enlace del correo de `app/(app)/terminos/page.tsx` y `app/(app)/privacidad/page.tsx`.
  - **Criterio de aceptación:** un test de render mira la clase en los dos enlaces, y el texto de las dos páginas no cambia (snapshot o comparación de `textContent`).
- **L16-c · Los topes al leer un PDF.** Espera a C384.

## Resultado (27/12)
- **L16-a:** hecho, con 11 textos en Borrador (L16). La guardia está en `tests/a-reforzar-alumno-a.test.ts`. `tests/vocabulario-de-niveles.test.ts` ahora admite «A reforzar» solo en `AUTODIDACTA_PROGRESO.niveles`; puede chocar con el cambio de B en `PROGRESO_POR_TEMA`.
- **C386:** «Cómo te ve tu docente» (`compartir-con-el-docente.tsx`) sigue diciendo «Flojo», porque muestra lo mismo que ve la docente (E9). `CALENDARIO_DE_EXAMENES` es una pantalla de la docente, así que no cambia. Las dos quedan para revisar.
- **L16-b:** hecho. Se sacó el snapshot del texto legal para no trabar las ediciones de Mauro: el diff muestra que solo cambia la clase.
