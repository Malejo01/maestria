# Revisión de ux-ui de las pantallas BR (LS196)

Fecha: 11/12/2026. Solo lectura de capturas y de `lib/textos.ts`; no se implementó nada.

**Qué miré.** Capturas de `br1/`, `br2/` y `br3/` (en `loop4`) y de `br7/` (en la rama `br/br7-correr`, todavía no en `loop4`; vi las de modo claro, no las oscuras). Las de `br7` son las más nuevas y las más completas, así que las tomé como base. Textos de `PROGRAMAS_ADMIN`, `PREPARAR.programa` y `programaLineas`, `COMPARTIR_PROGRESO`, `ENCUESTA`, `ALUMNOS_DEL_PROGRAMA` y `OPINIONES_ADMIN`.

**Dos personas.**
- **Mauro-admin:** sube el programa, lo revisa, lo publica, pasa el link por WhatsApp y después mira cómo les va.
- **Agus (20 años, celular):** recibe el link por WhatsApp, entra con Google, pone la fecha del examen, practica y contesta una encuesta.

**Límite de esta revisión.** Son capturas fijas. No pude comprobar estados que no se ven (por ejemplo si «Todavía no sé» queda marcado) ni qué pasa en la base al archivar o editar un programa publicado. Donde el comportamiento real cambia la propuesta, lo marco como «confirmar».

Prioridades: **P1** confunde o estorba al punto de frenar la tarea o de hacer algo que la persona no quiso. **P2** se entiende con esfuerzo o se malinterpreta. **P3** pulido.

---

## Agus (celular)

### Qué se entiende bien
- El título con la materia y la carrera («Didáctica General… · 2.º año») le dice enseguida que el link es de SU materia.
- «¿Cuándo rendís?» con fecha y «Todavía no sé» es claro y corto. La casilla de compartir no viene marcada y dice que entra igual si no la marca.
- «Empezar con el diagnóstico» dice qué viene después.
- «Compartir con tu profe» en la materia explica qué ve el profe y qué no, con Sí y No. Los avisos «Listo: dejaste de compartir» confirman el cambio.
- «Este link ya no está activo» es honesto y no culpa a Agus.

### P1
**1. En su materia, lo primero que ve Agus son dos tarjetas de trámite y no la práctica.** En `agus-su-materia-compartir-390` y `agus-post-examen-390`, «Compartir con tu profe» y la encuesta («¿Te sirvió?» o «¿MaestrIA te ayudó…?») ocupan toda la primera pantalla. «Para hoy» y «Práctica de hoy» quedan debajo, a unos 1.060 px. Después del examen hay tres tarjetas seguidas: «¿Cómo te fue?», «Compartir con tu profe» y la encuesta.
Propuesta:
- La práctica va primero.
- «Compartir con tu profe» se achica a una línea de estado: «Compartís tu progreso con tu profe · Cambiar». Al tocar «Cambiar» se abren Sí y No. La explicación larga queda dentro de ese «Cambiar».
- La encuesta va después de «Para hoy», o como tarjeta de una línea («¿Te sirvió? Contanos en 10 segundos») que se abre al tocarla.
- En ningún caso más de una tarjeta de pedido arriba de la práctica.

**2. Una vez adentro, Agus vuelve a ver el folleto del link.** En `agus-cuando-rendis-*` el título y las tres líneas de «qué es MaestrIA» siguen arriba, y recién abajo aparece «¿Cuándo rendís?». Agus ya entró: lo que tiene que hacer es contestar la fecha, y la fecha queda a media pantalla. A 320 px el botón «Empezar con el diagnóstico» queda casi en el borde.
Propuesta: ya con sesión, mostrar solo el título de la materia y «¿Cuándo rendís?». Dejar las tres líneas únicamente para quien llega sin sesión.

### P2
**3. El texto de arriba se repite.** «Armamos el temario de X: practicás con preguntas de esos temas, sin nota y a tu ritmo» y, justo debajo, «Practicás con preguntas armadas sólo con los temas de la materia, sin nota y a tu ritmo» dicen lo mismo con las mismas palabras. Son `paraEstaMateria` y la segunda de `programaLineas`.
Propuesta: sacar `paraEstaMateria` cuando se muestran las tres líneas, o reemplazarla por una frase corta: «El temario ya está cargado. Vos solo elegís cuándo rendís.»

**4. «Tenés el código NOVALE-27: se aplica solo cuando subas tu materia» está mal para este link.** La materia ya viene cargada, Agus no sube nada. Además no dice qué descuento es.
Propuesta: «Tenés el código NOVALE-27. Se aplica solo cuando saques el pase.» Mejor aún, con el beneficio si se conoce: «27 % de descuento en el pase». Confirmar el momento real en que se aplica.

**5. «¿Te sirvió?» y «¿La recomendarías a un compañero?» no dicen de qué hablan.** El «la» no tiene antecedente en la pantalla. «1 es poco y 5 es mucho» queda separado de los números.
Propuesta: «¿Te sirvieron estas prácticas?» y «¿Recomendarías MaestrIA a un compañero?». Poner «1 = poco · 5 = mucho» en una sola línea justo arriba de los botones. Las mismas preguntas se leen en el panel de opiniones y conviene que digan lo mismo.

**6. Después del examen sigue el cartel del pase: «Gratis: el diagnóstico y 2 prácticas. El pase habilita todo hasta tu examen».** En `agus-post-examen` el examen ya pasó. Es publicidad desactualizada y confunde.
Propuesta: después de la fecha del examen reemplazarlo por «Si vas a rendir otra materia, armá otra» o directamente no mostrarlo. Confirmar si «Todavía no rendí» lo vuelve a habilitar.

**7. «Cómo te fue» tiene dos significados.** En la casilla del link, «y cómo te fue» está al final de una lista de datos que ve el profe y no se entiende que es la respuesta que Agus dé después del examen. En la encuesta y en el admin la misma frase es una pregunta.
Propuesta: «y si aprobaste el examen (cuando lo cuentes)». En `COMPARTIR_PROGRESO.queVe` y en `compartirDetalle` usar una sola redacción. Hoy tienen distinto orden y distinto sujeto («MaestrIA le muestra…» y «Le mostramos…»).

**8. El link inactivo no tiene salida.** `agus-link-inactivo`: un título y nada más. «Pedile uno nuevo a tu profe»: si Agus recibió el link de alguien que no es «profe», no sabe a quién.
Propuesta: «Este link ya no está activo. Pedile uno nuevo a quien te lo pasó.» y un botón «Preparar mi materia por mi cuenta» que lleve a `/preparar`.

### P3
**9.** Los párrafos de la bajada del link están en negrita; todo pesa igual y no hay jerarquía. Propuesta: peso normal para las tres líneas y negrita solo para el título.
**10.** «Entrá con Google» aparece sin decir por qué hace falta cuenta. Propuesta: una línea debajo, «Para guardar tu avance».
**11.** «Cambiar la fecha» y «Cambiar el nombre» son enlaces chicos pegados entre sí. Propuesta: confirmar que miden 44 px de alto como mínimo.
**12.** «Dejaste de compartir. Tu profe ya no ve tu detalle»: «tu detalle» es raro. Propuesta: «ya no ve tu progreso».
**13.** Los números del encuesta («1 de 5») deben leerse bien con lector de pantalla. Ya hay `puntaje(n)`; solo verificar que el grupo tenga nombre.

---

## Mauro-admin

### Qué se entiende bien
- `/admin/programas`: «Subir programas», «Programas cargados» y el estado de cada uno (Borrador, Publicado, Archivado) se leen solos.
- El editor es directo: datos, unidades y temas, flechas, tachito, «Sumar tema».
- «Alumnos y números» separa «De todos, sin nombre» de «De los que aceptaron compartir», y dice «2 de 5 aceptaron compartir…». Es la mejor pantalla del conjunto.
- Opiniones: promedio por pregunta, por materia y comentarios, con la regla de menos de 3 respuestas.

### P1
**14. Después de publicar, el link está al fondo de una página de 1.700 px.** En `admin-editor-publicado-con-link-1280`, «Link para compartir» y «Copiar mensaje para WhatsApp» quedan debajo de todo el editor. Es lo único que Mauro viene a buscar tras publicar.
Propuesta: con el programa publicado, poner «Link para compartir» arriba del temario, justo debajo del título. Para un borrador, mantener el orden de hoy.

**15. «Guardar cambios» y «Archivar» comparten tarjeta «Estado: Publicado», y no se sabe qué hace cada uno con quien ya entró.** «Guardar cambios» es del editor, no del estado. Y el texto «Lo que publiques es lo que copia cada alumno» no dice qué pasa con quien ya copió: ¿se actualiza su materia o queda como estaba? Archivar muestra «El link muestra “Este link ya no está activo”», pero no si los alumnos que ya entraron conservan su materia.
Propuesta:
- «Guardar cambios» va abajo del temario, solo para el editor.
- Debajo de «Guardar cambios», un aviso cuando el programa está publicado: «Los alumnos que ya entraron conservan su copia; los cambios valen para quienes entren desde ahora.»
- Un diálogo de confirmación en «Archivar»: «El link deja de funcionar. Quienes ya entraron siguen con su materia.»
- **Confirmar con prog-b el comportamiento real antes de escribir esos textos**; si es otro, la frase cambia.

### P2
**16. «Alumnos y números» es un enlace suelto bajo el título.** Es la acción más importante después de publicar y parece un enlace secundario. En el celular casi no se distingue.
Propuesta: botón secundario «Ver cómo les va a los alumnos» en la cabecera del editor, o una pestaña junto a «Datos».

**17. La lista no muestra qué hacer con cada fila.** En `admin-programas-lista` no se ve «Revisar» (existe `lista.abrir`); no queda claro que la fila entera es un enlace. Tampoco se ve cuántos alumnos entraron, que es lo que Mauro quiere ver al volver.
Propuesta: flecha o «Revisar →» a la derecha, y debajo del nombre «5 alumnos entraron» solo para los publicados.

**18. El código de descuento no se valida al escribirlo.** «Si no es válido, no se suma al link» significa que Mauro puede copiar un link sin descuento sin saberlo. Mauro no ve si el código existe, de qué porcentaje es ni cuántos usos le quedan.
Propuesta: al escribir, una línea de estado: «Código válido: 27 % por 3 meses» o «Ese código no existe: el link va sin descuento». Un enlace a `/admin/codigos`.

**19. En «Alumnos y números», «¿Cómo te fue?» es el título de una columna de admin.** Está escrito como la pregunta que se le hace a Agus. El valor es «—» (en `comoTeFueValor` hay «Sin respuesta», que acá no aparece).
Propuesta: «Resultado del examen» con «Aprobó», «No aprobó», «Todavía no rindió», «Sin respuesta». Mismo criterio para el CSV.

**20. «Rindieron 1» y nadie del detalle muestra resultado.** Es coherente (el número cuenta a todos y el detalle solo a quien aceptó), pero Mauro puede creer que falta un dato.
Propuesta: «Rindieron 1 (el detalle solo muestra a quienes aceptaron compartir)». O una aclaración a pie de las tarjetas.

**21. Opiniones: «Respuestas: 3» no dice de qué pregunta.** En `admin-opiniones` el promedio «¿Te ayudó?» muestra 3,0 y no se ve cuántas personas lo contestaron; con una sola respuesta rompería la regla de las 3 respuestas.
Propuesta: en cada promedio, «3,5 · 2 respuestas» (o «Pocas respuestas» si son menos de 3). Debajo de «Sí: 1 · Tal vez: 0 · No: 1», el total.

**22. ¿El CSV respeta el anonimato?** La página dice que el nombre solo aparece si aceptó compartir. No dice lo mismo del botón «Exportar CSV». Propuesta: confirmar con prog-b y escribirlo debajo del botón: «El archivo tampoco lleva nombre si la persona no aceptó compartir.»

### P3
**23.** «Cada alumno recibe su propia copia» (detalle de Programas): ¿copia de qué? Propuesta: «su propia copia del temario».
**24.** El mensaje de WhatsApp empieza «Hola. Para preparar X armé esto…». Está en primera persona de Mauro (si lo manda otra persona, falla) y no dice que empezar es gratis. Propuesta: «Hola. Armé el temario de X en MaestrIA para que practiques: sin nota y a tu ritmo. Empezás gratis. Entrá con tu cuenta de Google desde acá: <link>».
**25.** El campo de archivos muestra el selector del navegador sin estilo. Propuesta: usar el botón del sistema que ya existe para elegir archivos y listar los nombres elegidos antes de «Leer programas».
**26.** «Prácticas y TP» en cada alumno usa una sigla. Propuesta: «Prácticas y trabajos prácticos».
**27.** Cada alumno en el detalle es una línea larga («Unidad 1: El aula: Bien · El vínculo pedagógico (Bien), La planificación (Sin datos)»). En el celular se parte en seis líneas. Propuesta: una lista por unidad, con el nivel como etiqueta; y orden: primero los que se frenaron (Flojo).
**28.** Con la barra del panel en el celular, las pestañas se cortan («Planes» a medias) y no hay indicio de que se pueda desplazar. Propuesta: degradé en el borde o menú «Más». Es poco urgente: Mauro usa el panel desde la compu.
**29.** «Opiniones» dice «los alumnos de “Me preparo solo”». El nombre del modo no es un término que Mauro vea en otra parte. Propuesta: «los alumnos que se preparan por su cuenta».

---

## Resumen

| Prioridad | Cantidad | Ítems |
|---|---|---|
| P1 | 4 | 1, 2, 14, 15 |
| P2 | 13 | 3, 4, 5, 6, 7, 8, 16, 17, 18, 19, 20, 21, 22 |
| P3 | 12 | 9 a 13 y 23 a 29 |

Si hubiera que elegir tres: **(1)** la práctica primero en la materia de Agus, **(14)** el link arriba tras publicar y **(15)** decir qué pasa con quien ya entró al editar o archivar. Las demás son textos.

## Confirmado en el código (BR8)

**Qué pasa con «Todavía no rendí» y el cartel del pase (ítem 6).** El cartel nunca se va: la tarjeta del pase (`data-pase` en `app/(app)/autodidacta/[id]/page.tsx`) se dibuja siempre que la materia no tenga pase vigente, antes y después del examen. No depende de la fecha. «Todavía no rendí» (y «No aprobé») solo abre el formulario de la fecha nueva; al guardarla se relee el plan y el examen vuelve a quedar en el futuro, con la misma tarjeta de antes. Entonces el problema del ítem 6 es más amplio que «Todavía no rendí»: con el examen ya pasado y sin responder «¿Cómo te fue?», la tarjeta sigue diciendo que el pase sirve «hasta tu examen». La propuesta no cambia: con el examen vencido, esa tarjeta se esconde o cambia de texto hasta que la alumna conteste. No se tocó en BR8.

**Si el CSV de opiniones lleva nombres (ítem 22).** No lleva el nombre de quien no aceptó compartir: `opinionesACsv` (`lib/opiniones.ts`) pasa cada fila por `nombreVisible(f, decide)`, y la ruta (`app/api/admin/opiniones/route.ts`) le da el `decide` del consentimiento de BR3 (dato confirmado por el lead). El ítem 22 queda resuelto en cuanto al comportamiento; solo sigue pendiente, si se quiere, la línea de aviso debajo de «Exportar CSV» («El archivo tampoco lleva nombre si la persona no aceptó compartir»).

**Cuándo se aplica el código de descuento (ítem 4).** No se aplica «cuando subas tu materia». El código se guarda en el navegador de quien entra por el link (almacenamiento de la sesión y local, `lib/codigo-del-link.ts`) y se valida recién cuando la alumna abre su materia: la tarjeta del pase (`components/alumno/pase-con-codigo.tsx`) le pregunta al servidor (`/api/pagos/resumen`) si el código cubre el pase. Recién ahí ve «Tu código te cubre el N % del pase» con «Ver el pago con mi código», o, si es un código de instituto del 100 %, «Tu instituto te regala el pase» con «Activar mi pase». Un código inválido o vencido muestra el motivo y no frena nada. Consecuencias:
- El texto de la entrada («se aplica solo cuando subas tu materia») es incorrecto. Propuesta: «Tenés el código NOVALE-27. Lo vas a ver aplicado cuando saques el pase.»
- Si la alumna abre el link en otro navegador o dispositivo, el código no la sigue: solo viaja dentro de la dirección. Para que el código se conserve, el link que pasa Mauro tiene que traerlo siempre.
- Solo se ve mientras la materia no tiene pase.

---

## Qué se implementó (BR8)

- **Ítem 1:** en la materia de la alumna, «Para hoy» y la práctica de hoy van antes de lo que pide algo. «Compartir con tu profe» es una línea con su estado y «Cambiar» para quien ya contestó (se sabe porque marcó o retiró alguna vez: el GET de `/api/autodidacta/[id]/compartir` suma `respondio`); quien nunca contestó lo ve completo, debajo de la práctica. La encuesta de la 2.ª práctica viene después. Sin diagnóstico hecho, ese bloque queda debajo del botón del diagnóstico. Después del examen, «¿Cómo te fue?» y la encuesta del examen son un solo bloque. Los textos legales de la casilla no cambiaron.
- **Ítem 2:** el folleto del link (`/preparar?programa=…`) solo se ve sin sesión. Con sesión, título, carrera y «¿Cuándo rendís?».
- Siguen sin hacerse: los demás ítems de esta revisión.

**Para confirmar con quien conoce el código** (lo que queda abierto):
- ~~Qué pasa con los alumnos que ya copiaron al editar o archivar un programa (ítem 15).~~ **Confirmado en el código (BR9).** La materia del alumno es una copia (`crearMateriaDelPrograma` en `lib/materia-del-programa-server.ts`): guarda el temario en `teacher_programs` y solo el id del programa para saber de dónde salió, no para seguirlo. Editar un programa publicado no cambia las materias ya creadas; archivarlo apaga el link (`obtenerPublicadoPorSlug` solo devuelve programas publicados) pero quienes ya entraron conservan su materia. Si se publica de nuevo, el slug es el mismo. Los textos del editor (`PROGRAMAS_ADMIN.estado`) dicen exactamente eso.
- Los estados oscuros de `br7` no los miré.

---

## Textos nuevos para aprobar (BR9 y BR11)

Todos viven en `PROGRAMAS_ADMIN` (`lib/textos.ts`). «Viejo» es lo que había; «nuevo», lo que quedó escrito en el código. Si alguno no te convence, se cambia en un solo lugar.

### BR9 · Editor de un programa publicado (P1 14 y 15)

| Dónde | Viejo | Nuevo |
|---|---|---|
| Bajo «Guardar cambios», solo con el programa publicado (`estado.guardarPublicado`) | (no existía) | Los alumnos que ya entraron conservan su copia del temario. Los cambios valen para quienes entren desde ahora. |
| Diálogo de «Archivar», título (`estado.archivarTitulo`) | (archivaba directo, sin diálogo) | ¿Archivar este programa? |
| Diálogo de «Archivar», detalle (`estado.archivarDetalle`) | (no existía) | El link deja de funcionar: quien lo abra va a ver «Este link ya no está activo». Quienes ya entraron siguen con su materia y su propia copia del temario. Si lo publicás de nuevo, el link es el mismo. |
| Diálogo de «Archivar», botones | (no existían) | Cancelar · Archivar |
| Diálogo de «Archivar», solo si hay lo escrito sin guardar (`estado.archivarSinGuardar`) | (no existía: archivar descartaba en silencio lo editado) | Tenés cambios sin guardar: se pierden si archivás. Guardalos antes. |

### BR11 · Lista, ficha y link (P2 16, 17, 18 y P3 23, 24, 25)

| Ítem | Dónde | Viejo | Nuevo |
|---|---|---|---|
| 16 | Botón en la ficha del programa publicado (`editor.alumnosYNumeros`) | Alumnos y números (enlace suelto) | Ver cómo les va a los alumnos (botón secundario) |
| 17 | Lista, junto al estado (`lista.abrir`, ya existía y no se veía) | (la fila no decía qué hacer) | Revisar → |
| 17 | Lista, debajo del nombre, solo programas publicados (`lista.alumnos`, `lista.sinAlumnos`) | (no existía) | 5 alumnos entraron · 1 alumno entró · Todavía no entró nadie |
| 18 | Ayuda del campo de código (`compartir.codigoAyuda`) | Letras, números y guiones. Si no es válido, no se suma al link. | Letras, números y guiones. Si el formato no es válido, no se suma al link. |
| 18 | Enlace bajo el campo (`compartir.codigoVer`) | (no existía) | Ver los códigos (lleva a /admin/codigos) |
| 18 | Línea de estado, código válido (`codigoEstado.ok`) | (no existía) | Código válido: 27 % por 3 meses. Quedan 3 usos. (o «sin límite de tiempo»; «Queda 1 uso») |
| 18 | Formato inválido | (no existía) | Ese código no tiene un formato válido: el link va sin descuento. |
| 18 | No existe | (no existía) | Ese código no está entre los códigos de descuento: el alumno no tendría descuento. |
| 18 | Desactivado / vencido / agotado | (no existía) | Ese código está desactivado… · Ese código venció… · Ese código ya se usó todas las veces que se podía… (todos terminan en «: el alumno no tendría descuento.») |
| 18 | No vale para el pase del alumno | (no existía) | Ese código no vale para el pase del alumno: no tendría descuento. |
| 23 | Detalle de Programas (`detalle`) | …Cada alumno recibe su propia copia. | …Cada alumno recibe su propia copia del temario. |
| 24 | Mensaje de WhatsApp (`mensajeWhatsApp`) **(para aprobar)** | Hola. Para preparar <materia> armé esto en MaestrIA: practicás con el temario de la materia, sin nota y a tu ritmo. Entrá con tu cuenta de Google desde acá: <link> | Hola. Armé el temario de <materia> en MaestrIA para que practiques: sin nota y a tu ritmo. Empezás gratis. Entrá con tu cuenta de Google desde acá: <link> |
| 25 | Selector de archivos de «Subir programas» (`subir.elegir`, `subir.ningunoElegido`) | (selector nativo del navegador, en el idioma del navegador) | Elegir archivos · Todavía no elegiste ningún archivo. (después, los nombres elegidos separados por coma) |
| 28 | Pestañas del panel en el celular, indicio de la flecha (`ADMIN.hayMasSecciones`, es el `title` de la flecha, no se ve escrito) | (sin indicio de que se desplazan) | Hay más secciones a la derecha |

### Cómo funciona el ítem 18 (para revisar)

- La validación usa la misma función del pago (`validarCodigo`), para el **pase de un alumno que usa el código por primera vez**. No hay reglas nuevas ni se tocan precios o cupos.
- Los códigos se leen una vez, al abrir la ficha (`listarCodigos`), y solo viajan al navegador los datos del código, **no** los nombres de quienes lo usaron. No hay ruta nueva.
- Un código de referido de un docente (el de «validarCodigoDeReferido») **no está en esa lista**: acá aparecería como «no está entre los códigos de descuento». Para un link de programa no se usan, pero conviene saberlo.
- «Quedan N usos» es `usosMaximos − usosHechos`: lo que el código tiene ahora, no una reserva para este link.

### Lo que no se hizo de este grupo

P3 26 y 27 (prog-c, BR10) y 29 (opiniones, prog-c) no son de esta rama. El 28 se hizo en BR11b con la flecha del sistema (`Desplazable`), sin degradé.

---

## Textos nuevos para aprobar (BR8 y BR12)

Todos están en `lib/textos.ts`. Cada uno con el texto de antes y el de ahora; nada de lo legal de la casilla cambió.

| Ítem | Dónde | Antes | Ahora |
|---|---|---|---|
| BR8 | `COMPARTIR_PROGRESO.lineaSi` (nuevo) | — | Compartís tu progreso con tu profe. |
| BR8 | `COMPARTIR_PROGRESO.lineaNo` (nuevo) | — | No compartís tu progreso con tu profe. |
| BR8 | `COMPARTIR_PROGRESO.cambiar` (nuevo) | — | Cambiar |
| 3 | `PREPARAR.programa.paraEstaMateria` | Armamos el temario de {materia}: practicás con preguntas de esos temas, sin nota y a tu ritmo. | El temario ya está cargado: vos solo elegís cuándo rendís. (ya no lleva el nombre de la materia, que está en el título) |
| 4 | `PREPARAR.programa.conCodigo` (nuevo, solo para el link de un programa) | Tenés el código {código}: se aplica solo cuando subas tu materia. | Tenés el código {código}. Lo vas a ver aplicado cuando saques el pase. (sin porcentaje: la página no valida el código, solo la tarjeta del pase) |
| 5 | `PREGUNTAS_DE_LA_ENCUESTA.sirvio` (nuevo; la usan la tarjeta y `/admin/opiniones`) | ¿Te sirvió? | ¿Te sirvieron estas prácticas? |
| 5 | `PREGUNTAS_DE_LA_ENCUESTA.recomendaria` (nuevo; ídem) | ¿La recomendarías a un compañero? | ¿Recomendarías MaestrIA a un compañero? |
| 5 | `ENCUESTA.puntajeAyuda` | 1 es poco y 5 es mucho | 1 = poco · 5 = mucho |
| 6 | `AUTODIDACTA.paseExplicadoExamenVencido` (nuevo; solo con el examen vencido) | El pase habilita todo hasta tu examen: el plan completo y los simulacros. | El pase habilita todo: el plan completo y los simulacros. |
| 8 | `PREPARAR.programa.linkInactivo` | Este link ya no está activo. Pedile uno nuevo a tu profe. | Este link ya no está activo. Pedile uno nuevo a quien te lo pasó. |
| 8 | `PREPARAR.programa.prepararPorMiCuenta` (nuevo, botón a `/preparar`) | — | Preparar mi materia por mi cuenta |
| 10 | `PREPARAR.programa.paraGuardar` (nuevo, debajo de «Entrá con Google») | — | Para guardar tu avance. |
| 12 | `COMPARTIR_PROGRESO.avisoNo` | Listo: dejaste de compartir. Tu profe ya no ve tu detalle. | Listo: dejaste de compartir. Tu profe ya no ve tu progreso. |
| 29 | `OPINIONES_ADMIN.detalle` | Lo que contestan los alumnos de «Me preparo solo». El nombre solo aparece si el alumno aceptó compartir. | Lo que contestan los alumnos que se preparan por su cuenta. El nombre solo aparece si el alumno aceptó compartir. |
| 29 | `ADMIN.tarjetas.opiniones` (tarjeta del inicio del panel) | Lo que opinan los alumnos de «Me preparo solo» | Lo que opinan los alumnos que se preparan por su cuenta |

Sin texto nuevo, solo estilo: el ítem 9 (las tres líneas del folleto pasan de negrita a peso normal con `font-normal`).

El título de la tarjeta del admin «Promedio por pregunta» y los títulos de columna («¿Te sirvió?», «¿Te ayudó?») no se tocaron: son de `OPINIONES_ADMIN` (BR10). Si prog-c quiere que digan lo mismo que la pregunta, puede usar `PREGUNTAS_DE_LA_ENCUESTA`.

### Propuesta para Mauro: unificar el texto de la casilla (ítem 7)

No se cambió: es texto legal. La casilla (`PREPARAR.programa.compartirDetalle`) y la pantalla de la materia (`COMPARTIR_PROGRESO.queVe`) dicen lo mismo con distinto orden y sujeto, y las dos terminan en «y cómo te fue», que no se entiende como «si aprobaste el examen».

- Casilla hoy: «MaestrIA le muestra tu nombre, la fecha de tu examen, cuántas prácticas hiciste, cuándo la usaste por última vez, en qué temas vas bien y en cuáles te cuesta (sin notas), y cómo te fue. No ve tus respuestas ni tus preguntas.»
- Materia hoy: «Le mostramos tu nombre, la fecha de tu examen, cuántas prácticas hiciste, en qué temas vas bien y en cuáles te cuesta (sin notas), cuándo lo usaste por última vez y cómo te fue.»
- Propuesta, para las dos: «MaestrIA le muestra a tu profe: tu nombre, la fecha de tu examen, cuántas prácticas hiciste, cuándo usaste MaestrIA por última vez, en qué temas vas bien y en cuáles te cuesta (sin notas), y si aprobaste el examen cuando lo cuentes. No ve tus respuestas ni tus preguntas.»

Cambios de la propuesta: el mismo orden y sujeto en los dos lugares, «cuándo la usaste» pasa a «cuándo usaste MaestrIA» (el «la» no tenía antecedente), y «cómo te fue» pasa a «si aprobaste el examen cuando lo cuentes». Hay que revisar que el panel del admin siga mostrando exactamente eso (la columna «¿Cómo te fue?» → «Resultado del examen», ítem 19).


---

## Textos nuevos para aprobar (BR10)

Puntos 19, 20, 21, 22, 26 y 27. Los textos están en `lib/textos.ts` (`ALUMNOS_DEL_PROGRAMA` y `OPINIONES_ADMIN`).

| Punto | Dónde | Antes | Ahora |
|---|---|---|---|
| 19 | Detalle de cada alumno | `¿Cómo te fue?: —` | `Resultado del examen: Todavía no rindió` (los otros valores siguen: `Aprobó`, `Sin respuesta`) |
| 20 | Bajo las tarjetas de números, cuando se cuenta a todos y alguien rindió | (nada) | `«Rindieron» cuenta a todos; el detalle de abajo solo muestra a quienes aceptaron compartir.` |
| 21 | Promedio de «¿Te sirvió?» y de «¿Te ayudó?» | `3,0` | `3,3 · 3 respuestas`; con menos de 3: `Pocas respuestas (1)` y no se muestra el promedio |
| 21 | Debajo de «Sí · Tal vez · No» | (nada) | `En total: 3 respuestas` |
| 21 | Columna de la tabla por materia | `Respuestas` | `Respuestas (en total)` |
| 22 | Debajo de «Exportar CSV» | (nada) | `El archivo tampoco lleva nombre si la persona no aceptó compartir.` |
| 26 | Detalle de cada alumno | `Prácticas y TP: 3` | `Prácticas y trabajos prácticos: 3` |
| 27 | Progreso de cada alumno | Una línea: `Unidad 1: Bien · El aula (Bien), …` | Una lista por unidad con el nivel como etiqueta y los temas debajo; primero las unidades flojas (Flojo, Regular, Bien, Sin datos). Los textos de los niveles no cambian. |

Notas:
- El punto 19 pedía también «No aprobó», pero el dato no existe: hoy el sistema solo distingue «Aprobó» (materia archivada), «Sin respuesta» (la fecha pasó) y «Todavía no rindió». No lo inventé.
- El punto 19 pedía el mismo criterio para el CSV; el CSV de `/admin/opiniones` no tiene esa columna, así que no hay nada que cambiar.
- Punto 21: la regla de mínimo 3 ya existía por materia (`MINIMO_PARA_PROMEDIO`). Se aplicó la misma cifra al promedio por pregunta, que antes se mostraba con cualquier cantidad.
