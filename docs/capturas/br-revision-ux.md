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

**Para confirmar con quien conoce el código** (no lo verifiqué):
- Qué pasa con los alumnos que ya copiaron al editar o archivar un programa (ítem 15).
- Si el CSV de opiniones lleva nombres de quien no aceptó (22).
- En qué momento se aplica el código de descuento (4).
- Si «Todavía no rendí» vuelve a mostrar el cartel del pase (6).
- Los estados oscuros de `br7` no los miré.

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
