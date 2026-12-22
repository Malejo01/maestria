# Textos para aprobar · tanda COM, DE, P3-16 y P3-17 (22/12/2026)

Todos los textos de interfaz nuevos o cambiados en `lib/textos.ts` desde que se publicó `loop6`. Fuente: `git diff origin/loop6/integracion -- lib/textos.ts` en el worktree `p316` (rama con P3-16/P3-17 sobre `loop7/pre`), más el `git log` de cada commit para saber de qué ítem sale cada texto. Si un texto se cambió después en otro ítem (por ejemplo, COM2g y después COM9a), va en el ítem del último cambio.

Para aprobar, marcá la casilla. Si querés otro texto, escribilo al lado: se cambia solo en `lib/textos.ts`.

## Para mirar primero (resumen)

1. **172 textos para aprobar, 34 con ⚠.** Además hay 4 que ya son tuyos y no llevan casilla: el beneficio del instituto (COM3) y los tres botones de «¿Cómo te fue?» del portal (COM6b).
2. **⚠ = roza una decisión tuya:** precios y cobros (COM3, COM4c, COM4d), el piloto gratis (COM4c), el tope del básico gratis (COM5), la privacidad del email y del informe (COM7, COM8a, COM8b) y las promesas pedagógicas (P3-16, P3-17).
3. **Lo más sensible:**
   - el mail que se manda a quien pidió una materia (COM8b), que promete «No te vamos a volver a escribir por esto»;
   - la casilla del email, que promete borrarlo (COM8a);
   - «Esta materia es gratis durante el piloto» (COM4c);
   - el texto del pago en efectivo, «en uno o dos días hábiles» (COM4d);
   - lo que se lee en Mercado Pago (COM4c, `descripcionDelCobro`).
4. **Sin textos nuevos:** COM1, COM2a–COM2f, COM2h, COM2i, COM4a, COM9e, COM9f, COM9g y DE1–DE7 no tocaron `lib/textos.ts`. En sus componentes tampoco aparecen textos escritos a mano. «Seguimiento de tus cursos» (DE4) ya estaba en `lib/textos.ts`.
5. **Voseo:** todo lo nuevo está en voseo («Tildá», «Agregá», «Esperá», «destildá», «Avisame»). No encontré tuteo.
6. **Vocabulario:** no aparece «aula» ni «cuestionario» donde debería decir «grupo» o «tarea». La única excepción, `CUESTIONARIO_A_PANTALLA.etiqueta`, ya figura como permitida en `tests/vocabulario-tarea.test.ts`. Lo que sí roza una decisión abierta es «Tu avance» (P3-17), que usa los nombres de los niveles: lo detallo en la sección 18.
7. **Nombres reales:** ningún texto nuevo nombra a una persona ni a un instituto real. Los nombres llegan como parámetros (`{instituto}`, `{materia}`).
8. **Solo para el admin:** COM2g, COM4b, COM7, COM9a y COM9d (banco, calendario e informe). Los ves vos, no las alumnas.
9. **Nada de esto toca la base:** son solo textos. Aprobarlos o cambiarlos no requiere migración. La excepción es `PEDIR_MATERIA.avisameVersion`: ver la sección 10.

---

## 1. COM2g · Banco de preguntas del programa (admin)

`/admin/programas/[clave]`, sección «Banco de preguntas». Solo aparece con un programa de un instituto, la 080 y `MAESTRIA_BANCO_DEL_PROGRAMA=1`. Los montos llegan ya calculados: acá no hay precios. Lo que cambió COM9a (detalle, meta, diálogo y retirar) está en la sección 12.

- [ ] `BANCO_DEL_PROGRAMA.titulo`: «Banco de preguntas»
  - Dónde: título de la sección en la ficha del programa.
- [ ] `BANCO_DEL_PROGRAMA.sinTope`: «El armado desde acá está apagado: falta la variable del tope de gasto por lote. Podés ver el stock y retirar preguntas.»
  - Dónde: aviso de la sección cuando no está `MAESTRIA_BANCO_TOPE_USD_POR_LOTE`.
- [ ] `BANCO_DEL_PROGRAMA.unidad`: «Unidad 2 · Funciones»
  - Dónde: encabezado de cada unidad del banco.
- [ ] `BANCO_DEL_PROGRAMA.stock`: «24 activas · 1 retirada»
  - Dónde: debajo de cada unidad o tema.
- [ ] `BANCO_DEL_PROGRAMA.completa`: «La unidad está completa.»
  - Dónde: en la unidad que ya llegó a la meta.
- [ ] `BANCO_DEL_PROGRAMA.sinTemas`: «Esta unidad no tiene temas.»
  - Dónde: unidad vacía.
- [ ] `BANCO_DEL_PROGRAMA.sinTemaTitulo`: «Sin tema en el temario»
  - Dónde: grupo de preguntas huérfanas.
- [ ] `BANCO_DEL_PROGRAMA.sinTemaDetalle`: «Preguntas de un tema que se renombró o se quitó del temario. No se sirven, pero siguen guardadas.»
  - Dónde: debajo de «Sin tema en el temario».
- [ ] `BANCO_DEL_PROGRAMA.armar`: «Armar banco»
  - Dónde: botón de cada unidad.
- [ ] `BANCO_DEL_PROGRAMA.armarUnidad`: «Armar banco de la unidad 2»
  - Dónde: nombre accesible del botón (lector de pantalla).
- [ ] `BANCO_DEL_PROGRAMA.dialogo.titulo`: «¿Armar el banco de la unidad 2 · Funciones?»
  - Dónde: título del diálogo de confirmación.
- [ ] `BANCO_DEL_PROGRAMA.dialogo.estimadoMediana`: «Estimado, caso típico: US$ 0,12»
  - Dónde: diálogo de armar.
- [ ] `BANCO_DEL_PROGRAMA.dialogo.estimadoP90`: «Estimado, caso caro: US$ 0,30»
  - Dónde: diálogo de armar.
- [ ] `BANCO_DEL_PROGRAMA.dialogo.sinMedir`: «Todavía no hay uso medido: el estimado sale de la tarifa con tokens supuestos.»
  - Dónde: diálogo de armar, sin historial de gasto.
- [ ] `BANCO_DEL_PROGRAMA.dialogo.gastadoHoy`: «Gastado hoy en todo el proyecto: US$ 1,40.»
  - Dónde: diálogo de armar.
- [ ] `BANCO_DEL_PROGRAMA.dialogo.confirmar`: «Confirmar y armar»
  - Dónde: botón principal del diálogo.
- [ ] `BANCO_DEL_PROGRAMA.dialogo.cancelar`: «Cancelar»
  - Dónde: diálogo de armar.
- [ ] `BANCO_DEL_PROGRAMA.dialogo.armando`: «Armando…»
  - Dónde: botón mientras corre el lote.
- [ ] `BANCO_DEL_PROGRAMA.resultado.terminado`: «Lote terminado: 6 preguntas nuevas. Gastado: US$ 0,11.»
  - Dónde: aviso al terminar el lote.
- [ ] `BANCO_DEL_PROGRAMA.resultado.cortado`: «El lote se cortó: 4 preguntas nuevas. Gastado: US$ 0,30. Faltan 2 preguntas: podés volver a armar la unidad.»
  - Dónde: aviso cuando el lote llega al tope.
- [ ] `BANCO_DEL_PROGRAMA.resultado.fallido`: «El lote falló. Lo que ya entró quedó guardado; revisá el stock antes de volver a armar.»
  - Dónde: aviso cuando el lote falla.
- [ ] `BANCO_DEL_PROGRAMA.errores.generico`: «No se pudo armar el banco. No se confirmó ningún gasto.»
  - Dónde: error del diálogo.
- [ ] `BANCO_DEL_PROGRAMA.errores.yaCorriendo`: «Ya hay un lote corriendo para este programa. Esperá a que termine.»
  - Dónde: error del diálogo (409).
- [ ] `BANCO_DEL_PROGRAMA.errores.estimadoCambio`: «El estimado cambió: ahora es US$ 0,35 en el caso caro. Volvé a abrir el armado para verlo antes de confirmar.»
  - Dónde: error del diálogo (409 estimado_cambio).
- [ ] `BANCO_DEL_PROGRAMA.errores.sinPermiso`: «Solo el admin puede armar el banco.»
  - Dónde: respuesta de la API.
- [ ] `BANCO_DEL_PROGRAMA.errores.apagado`: «El armado del banco está apagado en este entorno.»
  - Dónde: respuesta de la API.
- [ ] `BANCO_DEL_PROGRAMA.errores.proveedor`: «El banco no se arma con el modelo configurado. Revisá los modelos de IA.»
  - Dónde: respuesta de la API.
- [ ] `BANCO_DEL_PROGRAMA.errores.retirar`: «No se pudo retirar la pregunta.»
  - Dónde: error al retirar.
- [ ] `BANCO_DEL_PROGRAMA.retirar.boton`: «Retirar»
  - Dónde: botón de cada pregunta.
- [ ] `BANCO_DEL_PROGRAMA.retirar.botonDe`: «Retirar la pregunta #812 · a3f9c021»
  - Dónde: nombre accesible del botón.
- [ ] `BANCO_DEL_PROGRAMA.retirar.detalle`: «Deja de servirse a las alumnas. No se borra: queda guardada como retirada.»
  - Dónde: diálogo de retirar.
- [ ] `BANCO_DEL_PROGRAMA.retirar.confirmar`: «Sí, retirar»
  - Dónde: diálogo de retirar.
- [ ] `BANCO_DEL_PROGRAMA.retirar.cancelar`: «Cancelar»
  - Dónde: diálogo de retirar.
- [ ] `BANCO_DEL_PROGRAMA.retirar.retirando`: «Retirando…»
  - Dónde: botón mientras retira.
- [ ] `BANCO_DEL_PROGRAMA.retirar.retirada`: «Pregunta retirada.»
  - Dónde: aviso al retirar.
- [ ] `BANCO_DEL_PROGRAMA.preguntas.resumen`: «Ver 12 preguntas»
  - Dónde: plegable de cada tema.
- [ ] `BANCO_DEL_PROGRAMA.preguntas.clave`: «#812 · a3f9c021»
  - Dónde: identificador de cada pregunta en la lista.
- [ ] `BANCO_DEL_PROGRAMA.preguntas.vacia`: «Este tema no tiene preguntas activas.»
  - Dónde: tema sin preguntas.
- [ ] `BANCO_DEL_PROGRAMA.preguntas.primeras`: «Se ven las primeras 50.»
  - Dónde: al pie de una lista larga.

## 2. COM3 · Descuento automático del instituto

`/pagar`, el resumen del pago.

- Ya es tuyo (21/12), sin casilla: `PAGAR.beneficioDelInstituto`, «Beneficio para estudiantes de tu instituto: 15 % off».
- [ ] ⚠ `PAGAR.codigoNoHaceFalta`: «No hace falta: tu beneficio es mayor.»
  - Dónde: debajo del código de descuento cuando el del instituto es mayor (no se suman).
- [ ] ⚠ `PAGAR.montoCambio`: «El monto cambió. Revisá el total nuevo y volvé a tocar Pagar.»
  - Dónde: resumen del pago, si el monto cambió antes de cobrar (409).

## 3. COM4b · Calendario del instituto (admin)

`/admin/instituciones/[id]`, sección «Calendario». Lo que cambió COM9a está en la sección 12.

- [ ] `ADMIN_INSTITUCIONES.calendario.titulo`: «Calendario»
  - Dónde: título de la sección.
- [ ] `ADMIN_INSTITUCIONES.calendario.faltaMigracion`: «Falta correr la migración 081 en esta base.»
  - Dónde: en lugar de la sección, sin la 081.
- [ ] `ADMIN_INSTITUCIONES.calendario.tipos`: «Mesa de examen» / «Cuatrimestre»
  - Dónde: opciones del tipo de turno.
- [ ] `ADMIN_INSTITUCIONES.calendario.turno`: «Turno 3»
  - Dónde: encabezado de cada fila.
- [ ] `ADMIN_INSTITUCIONES.calendario.tipo`: «Tipo»
  - Dónde: etiqueta del campo.
- [ ] `ADMIN_INSTITUCIONES.calendario.nombre`: «Nombre»
  - Dónde: etiqueta del campo.
- [ ] `ADMIN_INSTITUCIONES.calendario.nombreAyuda`: «Por ejemplo: Mesa de febrero. De 2 a 60 letras.»
  - Dónde: ayuda del campo nombre.
- [ ] `ADMIN_INSTITUCIONES.calendario.desde`: «Desde»
  - Dónde: etiqueta de fecha.
- [ ] `ADMIN_INSTITUCIONES.calendario.hasta`: «Hasta»
  - Dónde: etiqueta de fecha.
- [ ] `ADMIN_INSTITUCIONES.calendario.agregar`: «Agregar turno»
  - Dónde: botón al pie.
- [ ] `ADMIN_INSTITUCIONES.calendario.quitar`: «Quitar Mesa de febrero»
  - Dónde: botón de cada fila.
- [ ] `ADMIN_INSTITUCIONES.calendario.sinNombre`: «Sin nombre»
  - Dónde: en «Quitar…» si la fila no tiene nombre.
- [ ] `ADMIN_INSTITUCIONES.calendario.guardar`: «Guardar calendario»
  - Dónde: botón principal.
- [ ] `ADMIN_INSTITUCIONES.calendario.guardando`: «Guardando…»
  - Dónde: botón mientras guarda.
- [ ] `ADMIN_INSTITUCIONES.calendario.guardado`: «Calendario guardado.»
  - Dónde: aviso al guardar.
- [ ] `ADMIN_INSTITUCIONES.calendario.errores.forma`: «Revisá este turno: falta el tipo o algún dato.»
  - Dónde: error de la fila.
- [ ] `ADMIN_INSTITUCIONES.calendario.errores.nombre`: «El nombre lleva de 2 a 60 letras.»
  - Dónde: error del campo nombre.
- [ ] `ADMIN_INSTITUCIONES.calendario.errores.orden`: «La fecha «Desde» no puede ser después de «Hasta».»
  - Dónde: error de fechas.
- [ ] `ADMIN_INSTITUCIONES.calendario.errores.pisa`: «Este turno se pisa con otro del mismo tipo.»
  - Dónde: error de la fila.
- [ ] `ADMIN_INSTITUCIONES.calendario.errores.tope`: «Hay demasiados turnos: el máximo es 12.»
  - Dónde: error del servidor.

## 4. COM4c · Los tres pases del instituto

Los nombres son tuyos (21/12), pero el código los marca «para revisar»: confirmalos o cambialos.

- [ ] ⚠ `PASES_DEL_INSTITUTO.nombres.mesa_materia`: «Una materia por mesa»
  - Dónde: caja de pases de la materia, resumen del pago y Mercado Pago.
- [ ] ⚠ `PASES_DEL_INSTITUTO.nombres.mesa_todas`: «Todas mis materias de esta mesa»
  - Dónde: ídem.
- [ ] ⚠ `PASES_DEL_INSTITUTO.nombres.cuatrimestral`: «Cuatrimestral»
  - Dónde: ídem (el paréntesis «todas, todo el cuatrimestre» pasó a la descripción).
- [ ] ⚠ `PASES_DEL_INSTITUTO.descripciones.mesa_materia`: «Esta materia, hasta que termine la mesa.»
  - Dónde: debajo del nombre, en la caja de pases.
- [ ] ⚠ `PASES_DEL_INSTITUTO.descripciones.mesa_todas`: «Todas tus materias del instituto, hasta que termine la mesa.»
  - Dónde: ídem.
- [ ] ⚠ `PASES_DEL_INSTITUTO.descripciones.cuatrimestral`: «Todas tus materias del instituto, durante todo el cuatrimestre.»
  - Dónde: ídem.
- [ ] ⚠ `PASES_DEL_INSTITUTO.descripcionDelCobro`: «Pase · Todas mis materias de esta mesa · hasta el 12/3/2027»
  - Dónde: lo que se lee en Mercado Pago y en el resumen del pago.
- [ ] ⚠ `PASES_DEL_INSTITUTO.hastaElExamen`: «examen + 7 días»
  - Dónde: en lugar de la fecha cuando la materia no tiene mesa en el calendario («Pase · Una materia por mesa · hasta el examen + 7 días»).
- [ ] ⚠ `PAGAR.yaEsGratis`: «Esta materia es gratis durante el piloto. No hace falta pagar.»
  - Dónde: error al intentar pagar un pase durante el piloto.
- [ ] ⚠ `PAGAR.yaTenesElPase`: «Ya tenés un pase que cubre este período. No hace falta pagar de nuevo.»
  - Dónde: error al intentar pagar un pase que ya está cubierto.

## 5. COM4d · La caja de pases en la materia del instituto

`/autodidacta/[id]`, en la materia de un instituto (alumna con cuenta o invitada del portal).

- [ ] `PASES_DEL_INSTITUTO.caja.titulo`: «Pases de tu instituto»
  - Dónde: título de la caja.
- [ ] ⚠ `PASES_DEL_INSTITUTO.caja.vale`: «Vale hasta el 12 de marzo de 2027»
  - Dónde: en cada oferta.
- [ ] `PASES_DEL_INSTITUTO.caja.sacar`: «Sacar este pase»
  - Dónde: botón de cada oferta.
- [ ] `PASES_DEL_INSTITUTO.caja.sacarAria`: «Sacar este pase: Una materia por mesa»
  - Dónde: nombre accesible del botón.
- [ ] `PASES_DEL_INSTITUTO.caja.precioDeLista`: «Precio de lista»
  - Dónde: solo lector de pantalla, en el precio tachado.
- [ ] `PASES_DEL_INSTITUTO.caja.precioConBeneficio`: «Precio con el beneficio»
  - Dónde: solo lector de pantalla, en el precio final.
- [ ] ⚠ `PASES_DEL_INSTITUTO.caja.invitado`: «Para sacar el pase, entrá con tu cuenta de Google. Lo que practicaste viene con vos.»
  - Dónde: en la caja, para la invitada sin cuenta.
- [ ] `PASES_DEL_INSTITUTO.caja.entrar`: «Entrar con Google»
  - Dónde: botón de la invitada.
- [ ] ⚠ `PASES_DEL_INSTITUTO.caja.efectivo`: «Si pagás en efectivo, el pase se activa cuando se acredita el pago, en uno o dos días hábiles.»
  - Dónde: debajo del botón de pagar.
- [ ] ⚠ `PASES_DEL_INSTITUTO.caja.vigente.mesa_todas`: «Tenés el pase de todas tus materias de esta mesa hasta el 12 de marzo de 2027.»
  - Dónde: en lugar de la caja, con el pase vigente.
- [ ] ⚠ `PASES_DEL_INSTITUTO.caja.vigente.cuatrimestral`: «Tenés el pase de todas tus materias del cuatrimestre hasta el 31 de julio de 2027.»
  - Dónde: ídem.

## 6. COM5 · Tope mensual del básico gratis

Hoy está apagado (`MAESTRIA_BASICO_TOPE`). Se usa en la materia del instituto, sin pase y con el piloto terminado. Los ejemplos usan los cupos de fábrica: 1 diagnóstico y 4 prácticas.

- [ ] ⚠ `AUTODIDACTA.topeDelBasico.practica`: «Ya hiciste 4 prácticas gratis de este mes en esta materia. Tenés 4 más el 1 de febrero, o seguí ahora con un pase.»
  - Dónde: caja del tope en la materia y respuesta 402 al pedir una práctica.
- [ ] ⚠ `AUTODIDACTA.topeDelBasico.diagnostico`: «Ya hiciste 1 diagnóstico gratis de este mes en esta materia. Podés hacer 1 más el 1 de febrero, o seguí ahora con un pase.»
  - Dónde: caja del tope y respuesta 402 al pedir el diagnóstico.
- [ ] ⚠ `AUTODIDACTA.topeDelBasico.trabajoPractico`: «El trabajo práctico viene con el pase. Con el pase lo hacés ahora, junto con todo lo demás.»
  - Dónde: respuesta 402 del trabajo práctico (solo a la invitada del portal; para revisar).
- [ ] ⚠ `AUTODIDACTA.topeDelBasico.quedan`: «Este mes te quedan 3 prácticas gratis y 1 diagnóstico. El 1 de febrero se renuevan.» (sin cupos: «El 1 de febrero se renuevan tus prácticas gratis.»)
  - Dónde: pantalla de la materia, con cupo todavía.
- [ ] ⚠ `AUTODIDACTA.topeDelBasico.paraElPase`: «Para sacar un pase tenés que entrar con Google. Tu avance de acá pasa a tu cuenta.»
  - Dónde: caja del tope, solo para quien practica sin cuenta.
- [ ] `AUTODIDACTA.topeDelBasico.entrar`: «Entrar con Google»
  - Dónde: botón de la caja del tope.
- [ ] `AUTODIDACTA.topeDelBasico.regionDelTope`: «Tope del mes»
  - Dónde: nombre de la región para el lector de pantalla.

## 7. COM6a · «¿Cómo te fue?»: la respuesta guardada, vista desde el admin

No tienen la marca «Borrador», pero son nuevos.

- [ ] `ALUMNOS_DEL_PROGRAMA.resultadoValor.no_aprobo`: «No aprobó»
  - Dónde: `/admin`, alumnos del programa, columna «Resultado del examen».
- [ ] `ALUMNOS_DEL_PROGRAMA.resultadoValor.no_rindio`: «No rindió»
  - Dónde: ídem.

## 8. COM6b · «¿Cómo te fue?» en el portal

Aparece en la materia de la invitada del portal, después de la última mesa terminada.

- Ya son tuyos, sin casilla: `AUTODIDACTA.comoTeFue.portal.aprobe`, `.noAprobe` y `.noRendi` («Aprobé», «No aprobé», «No rendí»).
- [ ] `AUTODIDACTA.comoTeFue.portal.gracias`: «Gracias por contarnos.»
  - Dónde: aviso al guardar la respuesta.
- [ ] `AUTODIDACTA.comoTeFue.portal.noSePudo`: «No pudimos guardar tu respuesta. Probá de nuevo.»
  - Dónde: error al guardar.

## 9. COM7 · Informe del piloto para el instituto (admin)

`/admin/instituciones/[id]/informe`: solo conteos, imprimible. Se le puede dar al instituto, así que lo que dice sobre privacidad es para afuera.

- [ ] `TITULOS.adminInformeDelPiloto`: «Informe del piloto»
  - Dónde: título de la pestaña («Informe del piloto · Administración»).
- [ ] `INFORME_DEL_PILOTO.enlace`: «Informe del piloto»
  - Dónde: enlace en la ficha del instituto.
- [ ] `INFORME_DEL_PILOTO.de`: «Informe del piloto de Instituto Ejemplo»
  - Dónde: título del informe.
- [ ] ⚠ `INFORME_DEL_PILOTO.nota`: «Datos agregados, sin nombres. Un número de 1 a 4 se muestra como <5.»
  - Dónde: debajo del título.
- [ ] `INFORME_DEL_PILOTO.volver`: «Volver al instituto»
  - Dónde: enlace arriba.
- [ ] `INFORME_DEL_PILOTO.imprimir`: «Imprimir o guardar en PDF»
  - Dónde: botón.
- [ ] `INFORME_DEL_PILOTO.ayudaImprimir`: «Se abre la ventana de impresión del navegador: elegí «Guardar como PDF».»
  - Dónde: debajo del botón.
- [ ] `INFORME_DEL_PILOTO.generado`: «Generado el 22 de diciembre de 2026»
  - Dónde: encabezado (también en lo impreso).
- [ ] `INFORME_DEL_PILOTO.periodo.piloto`: «Todo el piloto, del 1 de marzo al 22 de diciembre»
  - Dónde: el período del informe.
- [ ] `INFORME_DEL_PILOTO.periodo.turno`: «Mesa de febrero, del 9 al 27 de febrero»
  - Dónde: ídem, con un turno elegido.
- [ ] `INFORME_DEL_PILOTO.periodo.ultimosDias`: «Los últimos 90 días, del 23 de septiembre al 22 de diciembre. El instituto no tiene calendario todavía.»
  - Dónde: ídem, sin calendario.
- [ ] `INFORME_DEL_PILOTO.periodo.elegir`: «Ver un turno»
  - Dónde: selector de período.
- [ ] `INFORME_DEL_PILOTO.periodo.todo`: «Todo el piloto»
  - Dónde: opción del selector.
- [ ] `INFORME_DEL_PILOTO.faltaMigracion`: «Falta correr la migración 071 para armar el informe.»
  - Dónde: en lugar del informe, sin la migración.
- [ ] `INFORME_DEL_PILOTO.vacio`: «Ninguna materia de este instituto empezó en este período.»
  - Dónde: informe vacío.
- [ ] `INFORME_DEL_PILOTO.materias`: «Materias»
  - Dónde: título de la tabla.
- [ ] `INFORME_DEL_PILOTO.columnas.entraron`: «Entraron»
  - Dónde: columna de la tabla.
- [ ] `INFORME_DEL_PILOTO.columnas.practicaron`: «Practicaron»
  - Dónde: columna.
- [ ] `INFORME_DEL_PILOTO.columnas.dosOMas`: «Practicaron 2 o más veces»
  - Dónde: columna.
- [ ] `INFORME_DEL_PILOTO.columnas.practicasPorAlumno`: «Prácticas por alumno»
  - Dónde: columna.
- [ ] `INFORME_DEL_PILOTO.columnas.tp`: «Entregaron el trabajo práctico»
  - Dónde: columna.
- [ ] ⚠ `INFORME_DEL_PILOTO.practicasAyuda`: «Mediana entre quienes practicaron; se muestra con 5 o más.»
  - Dónde: nota de la columna «Prácticas por alumno».
- [ ] `INFORME_DEL_PILOTO.sinPracticas`: «Nadie practicó todavía»
  - Dónde: celda sin dato.
- [ ] `INFORME_DEL_PILOTO.temasFlojos`: «Los temas más flojos»
  - Dónde: título de sección.
- [ ] ⚠ `INFORME_DEL_PILOTO.temasAyuda`: «Solo temas que contestaron 5 o más personas distintas.»
  - Dónde: debajo del título.
- [ ] `INFORME_DEL_PILOTO.sinTemas`: «Ningún tema llegó todavía a 5 personas.»
  - Dónde: sección vacía.
- [ ] `INFORME_DEL_PILOTO.tema`: «Funciones lineales: 48% de aciertos en 37 respuestas»
  - Dónde: cada fila de temas flojos.
- [ ] `INFORME_DEL_PILOTO.opinion`: «La opinión»
  - Dónde: título de sección.
- [ ] ⚠ `INFORME_DEL_PILOTO.opinionAyuda`: «Promedio de 1 a 5, con 3 respuestas o más. Sin comentarios.»
  - Dónde: debajo del título.
- [ ] `INFORME_DEL_PILOTO.segundaPractica`: «Después de la segunda práctica»
  - Dónde: fila de la opinión.
- [ ] `INFORME_DEL_PILOTO.postExamen`: «Después del examen»
  - Dónde: fila de la opinión.
- [ ] `INFORME_DEL_PILOTO.respuestas`: «12 respuestas» (suprimido: «<5 respuestas»)
  - Dónde: en cada fila de la opinión.
- [ ] `INFORME_DEL_PILOTO.promedio`: «promedio 4,2»
  - Dónde: ídem.
- [ ] `INFORME_DEL_PILOTO.pocasRespuestas`: «pocas respuestas para promediar»
  - Dónde: ídem, con menos de 3.
- [ ] `INFORME_DEL_PILOTO.aprobados`: «Resultado del examen»
  - Dónde: título de sección.
- [ ] `INFORME_DEL_PILOTO.aprobe`: «Aprobaron»
  - Dónde: fila.
- [ ] `INFORME_DEL_PILOTO.noAprobe`: «No aprobaron»
  - Dónde: fila.
- [ ] `INFORME_DEL_PILOTO.noRendi`: «No rindieron»
  - Dónde: fila.

## 10. COM8a · La casilla para que avisemos por mail

Portal del instituto, «Pedir una materia».

- [ ] ⚠ `PEDIR_MATERIA.emailAyudaConCasilla`: «Solo lo guardamos si tildás la casilla de abajo.»
  - Dónde: ayuda del campo email con la 083 (sin ella sigue la de antes, «Solo para avisarte cuando esté lista…»).
- [ ] ⚠ `PEDIR_MATERIA.avisame`: «Avisame por mail cuando esté lista»
  - Dónde: la casilla, sin tildar; deshabilitada hasta que se escribe un email.
- [ ] ⚠ `PEDIR_MATERIA.avisameAyuda`: «Te escribimos una sola vez, cuando la materia esté lista. Después borramos tu email. Si no la publicamos, lo borramos a los 90 días.»
  - Dónde: debajo de la casilla.
- [ ] `PEDIR_MATERIA.errores.avisameSinEmail`: «Escribí tu email para que te avisemos, o destildá la casilla.»
  - Dónde: error del formulario.
- Sin casilla, pero para decidir al aprobar: `PEDIR_MATERIA.avisameVersion = 'com8-borrador-1'` no se ve en pantalla. Se guarda junto con cada consentimiento. Cuando apruebes `avisame` y `avisameAyuda`, conviene cambiarla a una versión final, así queda claro qué texto aceptó cada persona.

## 11. COM8b · El mail cuando se publica la materia pedida

Hoy está apagado (`MAESTRIA_AVISO_MATERIA_PUBLICADA`). Sin nombre de la persona, sin link personal y sin seguimiento.

- [ ] `PEDIR_MATERIA.mailPublicada.asunto`: «Ya está Análisis Matemático I para practicar»
  - Dónde: asunto del mail.
- [ ] ⚠ `PEDIR_MATERIA.mailPublicada.cuerpo`: «Pediste Análisis Matemático I en Instituto Ejemplo y ya la podés practicar.»
  - Dónde: cuerpo del mail.
- [ ] `PEDIR_MATERIA.mailPublicada.boton`: «Practicar»
  - Dónde: botón del mail.
- [ ] ⚠ `PEDIR_MATERIA.mailPublicada.pie`: «Te escribimos porque lo pediste. No te vamos a volver a escribir por esto.»
  - Dónde: pie del mail.

## 12. COM9a · Arreglos de UX del admin (banco y calendario)

Textos de COM2g y COM4b que reescribió COM9a. El título de «Retirar» lo volvió a tocar la integración.

- [ ] `BANCO_DEL_PROGRAMA.detalle`: «Preguntas ya verificadas que se muestran a las alumnas sin usar IA.»
  - Dónde: debajo del título del banco.
- [ ] `BANCO_DEL_PROGRAMA.faltan`: «Tiene 24 de 30 preguntas. Faltan 6.»
  - Dónde: en cada unidad incompleta.
- [ ] `BANCO_DEL_PROGRAMA.dialogo.detalle`: «Se piden 6 preguntas nuevas para completar la unidad. Esto llama a la IA y gasta. No se gasta nada hasta que confirmes.»
  - Dónde: diálogo de armar.
- [ ] `BANCO_DEL_PROGRAMA.dialogo.tope`: «Tope de este lote: US$ 0,50. Cuando se llegue a ese monto, se frena: las preguntas que ya se generaron quedan guardadas.»
  - Dónde: diálogo de armar.
- [ ] `BANCO_DEL_PROGRAMA.retirar.titulo`: «¿Retirar «¿Cuál es la pendiente de la recta y = 3x + 2?»?» (si pasa de 60 caracteres, se corta con «…»)
  - Dónde: título del diálogo de retirar.
- [ ] `BANCO_DEL_PROGRAMA.preguntas.tipos`: «Opción múltiple», «Verdadero o falso», «Numérica», «Respuesta corta»
  - Dónde: el tipo de cada pregunta de la lista.
- [ ] `ADMIN_INSTITUCIONES.calendario.detalle`: «Cada pase vence en la fecha “Hasta” del turno que cubre.»
  - Dónde: debajo del título del calendario.
- [ ] `ADMIN_INSTITUCIONES.calendario.vacio`: «Sin calendario, los pases del instituto no se ofrecen. Agregá un turno para ofrecerlos.»
  - Dónde: calendario vacío.
- [ ] `ADMIN_INSTITUCIONES.calendario.fechaAyuda`: «“Hasta” incluye ese día.»
  - Dónde: ayuda de las fechas.
- [ ] `ADMIN_INSTITUCIONES.calendario.tope`: «Llegaste al máximo de turnos (12).»
  - Dónde: en lugar de «Agregar turno», con 12 turnos.
- [ ] `ADMIN_INSTITUCIONES.calendario.errores.fecha`: «Elegí una fecha válida.»
  - Dónde: error del campo de fecha.

## 13. COM9b · UX de la alumna: el cuestionario como diálogo y la portada con cuenta

- [ ] `PORTAL.portada.irAMisMaterias`: «Ir a mis materias»
  - Dónde: portada del portal del instituto, solo para quien entró con cuenta de alumno.
- [ ] `CUESTIONARIO_A_PANTALLA.etiqueta`: «Cuestionario»
  - Dónde: nombre del diálogo a pantalla completa donde se resuelve (solo lector de pantalla).

## 14. COM9c · El contador de materias

- [ ] `AUTODIDACTA.contadorDeMaterias`: «4 de 5 materias»; si ya se pasó del tope (datos viejos), «7 materias»
  - Dónde: «Me preparo solo», lista de materias, desde la 4.ª.

## 15. COM9d · Respuesta correcta y retiradas que se reactivan (admin)

- [ ] `BANCO_DEL_PROGRAMA.errores.reactivar`: «No se pudo reactivar la pregunta.»
  - Dónde: error al reactivar.
- [ ] `BANCO_DEL_PROGRAMA.errores.pedidoInvalido`: «El pedido no es válido.»
  - Dónde: respuesta de la API con una acción desconocida.
- [ ] `BANCO_DEL_PROGRAMA.preguntas.respuesta`: «Respuesta correcta: 3»
  - Dónde: debajo del enunciado de cada pregunta.
- [ ] `BANCO_DEL_PROGRAMA.preguntas.sinRespuesta`: «Respuesta correcta: no se puede mostrar para este tipo.»
  - Dónde: ídem, en un tipo sin respuesta mostrable.
- [ ] `BANCO_DEL_PROGRAMA.preguntas.verdadero`: «Verdadero»
  - Dónde: respuesta de una pregunta de verdadero o falso.
- [ ] `BANCO_DEL_PROGRAMA.preguntas.falso`: «Falso»
  - Dónde: ídem.
- [ ] `BANCO_DEL_PROGRAMA.retiradas.resumen`: «Ver 2 retiradas»
  - Dónde: plegable de las retiradas de cada tema.
- [ ] `BANCO_DEL_PROGRAMA.retiradas.reactivar`: «Reactivar»
  - Dónde: botón de cada retirada.
- [ ] `BANCO_DEL_PROGRAMA.retiradas.reactivarDe`: «Reactivar la pregunta #812 · a3f9c021»
  - Dónde: nombre accesible del botón.
- [ ] `BANCO_DEL_PROGRAMA.retiradas.reactivando`: «Reactivando…»
  - Dónde: botón mientras reactiva.
- [ ] `BANCO_DEL_PROGRAMA.retiradas.reactivada`: «Pregunta reactivada: se sirve otra vez a las alumnas.»
  - Dónde: aviso al reactivar (la integración lo cambió desde «Vuelve a servirse…»).
- [ ] `BANCO_DEL_PROGRAMA.retiradas.primeras`: «Se ven las primeras 50.»
  - Dónde: al pie de la lista de retiradas.

## 16. P3-16 (C298) · «Elegí qué practicar» sin resultados todavía

`components/autodidacta/practicar-a-medida.tsx`. Con datos sigue el texto de siempre, «Tildá las unidades o los temas, cuántas preguntas y de qué tipo. Empezamos por los temas que más te cuestan.» (`AUTODIDACTA.practicar.detalle`). Sin datos, ese texto prometería algo que todavía no podemos cumplir, y por eso existen estos dos. «Todo el programa» (`practicar.todoElPrograma`) ya existía; P3-16 solo cambió cómo se comporta.

- [ ] ⚠ `AUTODIDACTA.practicar.detalleSinDatos`: «Tildá las unidades o los temas, cuántas preguntas y de qué tipo. Repartimos las preguntas entre lo que elijas.»
  - Dónde: ayuda de «Elegí qué practicar» en la cuenta, sin resultados (arranca sin nada tildado).
- [ ] ⚠ `AUTODIDACTA.practicar.detalleSinDatosPortal`: «Viene todo el programa; sacá lo que no quieras o elegí solo una unidad. Después elegí cuántas preguntas y de qué tipo.»
  - Dónde: ídem en el portal, donde viene todo el programa tildado.

## 17. P3-17 (C299) · La tarjeta «Tu avance»

`components/autodidacta/resumen-de-avance.tsx`, en la materia. La cifra principal reutiliza `resumen` («5 de 12 temas en Bien») y `resumenSinDatos` («3 temas sin datos»), que ya existían. Ejemplo armado: «Tu avance · 5 de 12 temas en Bien · 2 para reforzar · 2 en Regular · 3 temas sin datos».

- [ ] `AUTODIDACTA_PROGRESO.avance.titulo`: «Tu avance»
  - Dónde: título de la tarjeta.
- [ ] `AUTODIDACTA_PROGRESO.avance.aReforzar`: «2 para reforzar»
  - Dónde: en la tarjeta; cuenta los temas en «Flojo».
- [ ] `AUTODIDACTA_PROGRESO.avance.enRegular`: «2 en Regular»
  - Dónde: en la tarjeta.
- [ ] ⚠ `AUTODIDACTA_PROGRESO.avance.todoEnBien`: «Todos los temas están en Bien. Con repasos cortos se mantienen.»
  - Dónde: en lugar de la cifra, cuando todo está en Bien. La segunda frase es una promesa: el código pide que la mires vos.
- [ ] `AUTODIDACTA_PROGRESO.avance.verPorUnidad`: «Ver cómo vas en cada unidad»
  - Dónde: enlace al pie de la tarjeta.

---

## 18. Para decidir (lo que encontré al leerlos)

- **Vocabulario de los niveles (CU3, `tests/vocabulario-de-niveles.test.ts`):** «Tu avance» dice «2 para reforzar» para los temas que el mapa `AUTODIDACTA_PROGRESO.niveles` llama «Flojo». En la misma tarjeta usa «en Regular» y «en Bien», que sí son los nombres del mapa. El test no falla (no es un mapa nuevo), pero mezcla los dos vocabularios abiertos: «Flojo» y «A reforzar». Lo que decidas en CU3 cambia estos textos.
- **Dos formas de decir lo mismo a la invitada:** COM5 `topeDelBasico.paraElPase` («Para sacar un pase tenés que entrar con Google. Tu avance de acá pasa a tu cuenta.») y COM4d `caja.invitado` («Para sacar el pase, entrá con tu cuenta de Google. Lo que practicaste viene con vos.»). Conviene elegir una.
- **«No rendí» y «Todavía no rendí»:** el portal (COM6b), la vista del admin (COM6a) y el informe (COM7) dicen «No rendí» / «No rindió» / «No rindieron». La cuenta (`comoTeFue.todaviaNoRendi`) sigue diciendo «Todavía no rendí». Si es a propósito (en el portal la mesa ya terminó), está bien así.
- **COM5, «Tenés 4 más el 1 de febrero»:** se puede leer raro («4 más el 1»). Además el diagnóstico dice «Podés hacer 1 más». Una opción para los dos: «El 1 de febrero tenés 4 más».
- **Género:** el banco (admin) dice «las alumnas» y el informe del piloto, «Prácticas por alumno». Los dos son del admin; el informe además lo puede leer el instituto.
- **Pasivo en los errores del banco:** «No se pudo armar el banco», «No se pudo retirar…», «No se pudo reactivar…» y «El pedido no es válido.» no siguen la norma de LS408 («No pudimos…», «No pudimos entender el pedido…»). Solo los ve el admin.
- **«Falta correr la migración 081/071»:** para la API, LS408 los cambió por «Esta función todavía no está disponible». Estos los ve solo el admin, así que pueden quedar así.
- **Comillas mezcladas en el calendario:** `detalle` y `fechaAyuda` usan “Hasta” (comillas inglesas); `errores.orden` usa «Desde» y «Hasta».
- **El máximo de turnos:** `calendario.tope` recibe el número (12), pero `calendario.errores.tope` lo tiene escrito a mano: «el máximo es 12».
- **El signo %:** el informe dice «48% de aciertos» (pegado) y el pago, «15 % off» y «Descuento (15 %)» (con espacio).
- **`hastaElExamen`:** en Mercado Pago queda «Pase · Una materia por mesa · hasta el examen + 7 días». Se entiende, pero es el único cobro sin fecha.
