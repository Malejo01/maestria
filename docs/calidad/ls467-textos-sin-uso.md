# LS467 · Textos sin uso en `lib/textos.ts`

## Cómo se midió

`tests/ayudas/textos-sin-uso.ts` lee `lib/textos.ts` con el compilador de TypeScript y arma el árbol de claves de cada `export const X = { … }` (4.229 hojas, anidadas incluidas: `OBJETO.sub.clave`). Después recorre `app/`, `components/`, `lib/`, `hooks/` y `scripts/` (sin tests) y marca una clave como usada si:

- se la alcanza por la cadena desde el import (`T.sub.clave`, `T['sub']`, con `as` en el import);
- se la alcanza por un alias (`const P = T.sub` y después `P.clave`) o desestructurada (`const { clave } = T.sub`);
- otra clave del propio `textos.ts` la arma (`PREGUNTAS_DE_LA_ENCUESTA` entra en `ENCUESTA`, por ejemplo);
- se usa un hijo (`T.lista.map(...)` cuenta para `T.lista`).

Cuando un objeto **se escapa** (se pasa entero como argumento, `Object.keys(T.x)`, `{ ...T.x }`, `T.x[variable]`, `export const TR = T.a.b`), todo lo que tiene adentro se da por usado y se anota como **dinámico**: no se borra. Un mismo nombre que vale dos cosas en un archivo (`T` del import y `const T = CV.meta` más abajo) se resuelve con las dos: se marca de más antes que de menos. Los objetos dinámicos (121) están al final.

## Qué se borró (41 claves y un objeto que quedó vacío, sin uso en ningún archivo ni test)

`PANEL_DOCENTE.tareas.guardadas`, `ONBOARDING_DOCENTE.link.*` (6), `AGREGAR_ALUMNO.contexto` (3, y quedó vacío) y `.materia.grupoCoincide/grupoOtras`, `FICHA_ALUMNO.temas.verTodos/verMenos`, `DIAGNOSTICO.dialogo.temas`, `.aprobar.sinAprobar/ayuda/cargando`, `.impreso.imprimir/imprimirAria/cargar/cargarAria`, `WIZARD_TEMARIO.avisos.errorTitulo/errorDesconocido`, `LECTURA_DE_ARCHIVO.avisos.revisarFormato`, `MIS_GRUPOS.seguimiento.titulo`, `.cerrar.listo`, `.alumnos.acierto`, `ERRORES_DE_RUTA.generico`, `PAGINA_DEL_GRUPO.planilla.copiarDe/copiarBoton`, `.tareas.entregaron`, `ADMIN.docentes.columnas.docente/plan`, `ENSAYO.correcciones.alumno`, `REPARTO.cargando`, `MAILS_DOCENTE.baja.listo/irAMiCuenta`, `ESPERANDO.preparandoExplicacion`, `INSTITUCION.coordinacion.columnas` (6) y `.pocosAlumnos`.


La seguridad extra: `lib/textos.ts` es `as const`, así que `tsc` falla si algún archivo usa una clave borrada. `tsc` da exit 0, la suite da 0 rojos (abajo).

## Qué quedó (lista de excepciones con motivo, que solo se achica)

- **`VOCABULARIO.*` (7 claves):** el glosario del producto (qué palabra va y cuál no, con comentarios). Nadie lo consume, pero documenta el vocabulario del que habla `CLAUDE.md`. Se mantiene.
- **18 claves que solo lee algún test** (la pantalla ya no las muestra): `PRIMEROS_PASOS.progreso`, `PAGINA_DEL_GRUPO.planilla.verFicha`, `.tareas.pendientes`, `.tareas.sinCuenta`, `MI_PROGRESO.temasDeLaMateria`, `AUTODIDACTA.guardado`, `PREPARAR.programa.entrar`, `BANCO_GUARDADAS.guardarAria`, `REPARTO.sinActualizar`, `PRACTICA_SIN_CUENTA.invitado.practicaDetalle/crearCuenta` y `.muestra.nivelInvalido`, `ERRORES.guardarCuestionario.detalle`, `ERRORES.leerArchivo`, `ERRORES.guiarLectura.titulo/detalle`, `COMO_HAGO.menu` (un test comprueba que el ítem ya no esté), `TITULOS.progresoPorTema`. Borrarlas obliga a tocar esos tests; es una decisión para después de mirarlas (algunas pueden ser el texto de una pantalla que se dejó de mostrar por error).
- **Exportaciones enteras sin importar:** ninguna fuera de `VOCABULARIO`.

## Guardia

`tests/textos-sin-uso.test.ts` (5 pruebas, con autotest sobre un proyecto de juguete que ejercita acceso directo, alias, desestructurado, prefijos y escapes): ninguna clave de `lib/textos.ts` queda sin uso fuera de `EXCEPCIONES`, y cada excepción tiene que seguir sin uso (sin sobrantes). La lista (25 entradas) solo se puede achicar. Tarda unos segundos: lee `app`, `components`, `lib`, `hooks` y `scripts`.

## Dudosos (no se tocan): objetos dinámicos

Se arman por tipo, estado o nivel (`T.tipos[x]`, `Object.keys`, `.map`) o se pasan enteros a otro componente, así que sus claves no se pueden dar por muertas con el compilador. Si hay alguna sin uso, solo se ve a ojo:

ACCIONES_DE_CUESTIONARIO (aria, nombre) · ADMIN (docentes.estado, secciones) · AGREGAR_ALUMNO (preparacion.*) · ALUMNOS_DEL_PROGRAMA (nivel, resultadoValor) · AREA_DE_LA_MATERIA (caracter, caracterAyuda, complejidad) · AUTODIDACTA_PROGRESO.niveles · AVISOS.grupos · AVISOS_ALUMNO/AVISOS_DOCENTE.vacioAccion · BANCO.valoraciones · BUZON (estado, filtros, marcarComo, rol) · CALENDARIO_DE_EXAMENES (agrupar, vista) · CAMINOS_TEMARIO · CHIP_TEMA · CODIGOS_ADMIN (aplica, forma) · CORTAS_REVISADAS.valoraciones · CRITERIO_DE_VERIFICACION.columnas · CUENTA (cambiar.*, estasComo) · DIAGNOSTICO (dialogo.integral/porUnidad/tituloAyuda, impreso.marcas, resultado.estado) · EMBUDO (mails.tipos, pasos) · EMBUDO_HITOS.hitos · ENCUESTA (postExamen, segundaPractica) · ENSAYO.correcciones.niveles · ENTRADA · ETIQUETAS_ACCESIBLES.rangoDeVariable · EXAMEN_VIEJO (errores, revisar, tipos) · FICHA_PEDAGOGICA.campos · IMPORTAR_ALUMNOS.estados · IMPORTAR_MOODLE (banco.motivos, destino, formato, tipoDeMoodle) · INFORME_IMPRESO (columnas, filtro) · INGRESO · INICIO_DOCENTE.sinPracticar · INSTITUCION (coordinacion.columnasAgregadas, enCuenta) · MAILS_DOCENTE.avisos.interruptores · MATERIA_DE_EJEMPLO.areas · MIS_ALUMNOS (orden, primerAlumno, sinMateria, vacio, vista) · MIS_GRUPOS.seguimiento (estado, tipo, alumnos.estadoTema) · MIS_TAREAS (modo, tipos) · MIS_TAREAS_ALUMNO (sinGrupo, sinTareas) · MI_CUENTA (admin, comoDasClases, mails, novedades) · MI_INICIO.opciones · MI_PROGRESO (modos, revisadaValoracion) · MODALIDAD (dialogo.queCambia, lasDos, opciones) · NOVEDADES.para · OPINIONES_ADMIN (momento, recomendariaOpciones) · PAGAR.admin.estado · PAGINA_DEL_GRUPO (pestanas, tareas.enVivo.estado, tareas.enVivo.respuesta) · PANEL_DOCENTE.tareas.pestanas · PORTADA.caminos · PRACTICA_SIN_CUENTA.muestra.niveles · PRIMEROS_PASOS.pasos · PROFES (ejemplo.niveles, pantallas) · PROGRAMAS_ADMIN (compartir.codigoEstado, errores, estados) · PROGRAMA_PENDIENTE.sinTareas · PROGRESO_POR_TEMA (estados, explicacion) · RESULTADOS.autodidacta · SALUD.pagos.motivo · TECLADO_MATEMATICO · TIPOS_PEDIDOS · TIPO_INCOHERENTE.detalle · TITULOS_PESTANAS_DEL_GRUPO · TOPES_POR_PLAN.plan · TRABAJO_PRACTICO.tipos · VALORACIONES.motivos · WIZARD_TEMARIO.pasos.

## Límites

- Una clave que se lee desde un `.js`/`.mjs` fuera de las carpetas recorridas, desde `content/*.md` o desde un string armado a mano (`'T.' + nombre`) no se ve. El `tsc` y la suite lo cubren para lo tipado.
- Si un archivo importa el objeto con `import * as`, se resuelve por el prefijo del namespace; hoy ningún archivo lo hace.
