# Borrador del cuerpo de la PR loop9/integracion → main

`loop9/integracion` sale de `main` (con la #591 ya publicada) más `loop9/pre`. Este cuerpo se completa al cerrar la rama: la verificación de abajo es la de `loop9/pre`.

## loop9: el banco del programa en Armar para la docente del instituto, el banco confiable, que la alumna vuelva y la segunda etapa del instituto

**Sin migraciones nuevas.** Una variable nueva, opcional: `MAESTRIA_BANCO_EN_ARMAR=1`.

### Pasos para publicar, en orden

1. **Respaldo:** el de siempre, antes del merge ([docs/backups.md](../backups.md)). Esta PR no cambia el esquema.
2. **Variables en Vercel Production** (antes del merge, para que el deploy las tome):
   - `MAESTRIA_BANCO_EN_ARMAR=1` prende el banco del programa en Armar para la docente del instituto (L11), el puente «Armar una tarea con este programa» desde «Mis cursos» y el botón del seguimiento (L13.2-a). Necesita también `MAESTRIA_BANCO_DEL_PROGRAMA=1`, que ya está. Sin ella, la docente no ve nada nuevo y la práctica de las alumnas queda igual que hoy (C335).
   - Ninguna otra. `MAESTRIA_BANCO_REPOSICION` (L12.4) queda apagada: para prenderla hace falta la migración 085, que no está en esta PR.
3. **Merge** y esperar el deploy READY.
4. **Scripts para correr después** (desde la carpeta con los `.env`):
   - **F2, las filas `pending` viejas de `ai_usage_log`:** primero `npx tsx scripts/cerrar-pending-ai-usage.ts --env=production` (en seco, solo cuenta) y después, si el número cierra, con `--aplicar`. Cerrar las `pending` de `quiz_generation` devuelve cupo del plan gratis a quien las tenga (`lib/planes-server.ts` cuenta `status <> 'error'`).
   - **F8, la muestra de calidad del banco (la corre Claude, hasta USD 2), después de este merge:** `npx tsx scripts/medir-banco-del-programa.ts --env=production --estimar` y después `--correr --tope-usd=2`. Solo lee. Toma 80 servibles más 10 marcadas por las reglas, que van aparte (C366). En staging, el estimado da USD 1,67 para las 80. El JSON con el detalle va a la carpeta temporal del sistema, nunca al repo. Se corre después del merge para que las reglas nuevas de clave (L13.3-a) sean las mismas que sirve producción.
5. **Comprobar** (solo lectura): con la variable prendida, una docente de un curso del instituto ve «Mis cursos» → «Armar una tarea con este programa», y en Armar el bloque «De dónde salen las preguntas» con «Mezcla» elegida.

### Qué entra

| Ítem | Qué cambia |
|---|---|
| F1 | La invitada del portal genera con el año del programa (L9-5 opción a) |
| F2 | Script para cerrar las filas `pending` viejas de `ai_usage_log`: staging por defecto, en seco sin `--aplicar` |
| F8 / L12.3 | Script de la muestra de calidad del banco, solo lectura, con tope de gasto |
| L12.1 | El estimador del banco calibra con los lotes reales (el de producción subestimaba unas 2,5 veces) y el diálogo muestra el pozo de 24 h |
| L12.2 | En el admin del banco: filtros por tipo y tema, «Ver completa» y retirar varias a la vez |
| L12.4 | La reposición del banco, escrita y apagada (necesita la 085) |
| L11 | El banco del programa en Armar: «Mezcla» por defecto, «Solo del banco» y «Con IA»; el puente desde «Mis cursos»; la práctica de las alumnas no repite lo que ya respondieron en tareas (solo con la llave) |
| L13.1 | Que la alumna vuelva: «¿Cuándo rendís?» en la materia con cuenta y sin fecha (con la mesa del instituto como pista), «Que no se te pierda lo que practicaste» en la portada del portal, el link del portal con el nombre del instituto y «Pasale el link» |
| L13.2 | El instituto, segunda etapa: la fila de la alumna muestra sus temas aunque solo haya hecho el diagnóstico, «Armar una tarea con estos temas» desde el seguimiento, y el Corte 7 de los supuestos con sus guardias |
| L13.3 | El banco, más confiable: dos reglas de clave sin IA (corta con dos números aceptados distintos; la explicación llega a otro número), descartar antes de pagar el verificador (solo en el banco) y contar lo que se tira, y la lectura de F8 con reglas fijadas antes de medir |
| L13.4 | Lo que encontró ux-ui: Armar abre en la fuente marcada (no se corre en pantallas bajas), «Reintentar» si falla la lectura del banco, el seguimiento explica de dónde salen los temas sin prácticas, «Guardá tu materia» en la portada, «Cambiar la fecha» sin duplicar «¿Cuándo rendís?», el foco del retiro de varias |
| L13.5 | Deuda de A: la pista no regala la clave escrita con separador de miles, invisible o como fracción; `next.config.mjs` toma `turbopack.root` de `MAESTRIA_TURBOPACK_ROOT` solo si está definida (en Vercel no cambia nada) |
| L14 | El lado docente: el repaso de un alumno se manda sin elegir tema cuando el Banco alcanza; «Subir programa» ofrece el plan oficial o escribirlo; lo que erró se ve con fórmulas; «falta corregir» lleva a corregir; una nota baja de la semana aparece en «Para hoy» (mejor intento, como la planilla) |
| L15 | Corregir más rápido: `/teacher/correcciones?alumno=` filtra lo de un alumno; «Todo logrado» y «Falta marcar…» en la corrección del TP; la pantalla sin el bloque de largas cuando no hay, y con anclas cuando hay de las dos |
| L16 | F3 del lado de A: el alumno de «Me preparo solo» y del portal lee «A reforzar» (textos en Borrador); el correo de las páginas legales corta de línea en el celular |
| L17 | Segunda vuelta docente: aviso de nota parcial si al alumno le quedan respuestas en la tarea, con «Volver a la ficha»; el plan oficial avisa cuando la materia no está; «Lo que erró» agrupa por pregunta («La erró N veces»); el repaso desde el Banco no pide tema; nombre por defecto al importar con materia y fecha |
| L18 | La alumna de «Me preparo solo» y del portal: la semana del final sin temas a reforzar manda a practicar todo; «Para hoy» siempre con una acción o su motivo; los ajustes de la materia en «Ajustes y calendario»; los temas escritos se leen al salir del campo; sin conexión se dice; «Qué cambió» en una línea con su práctica |
| L19 | El portal y el admin del instituto: la portada dice «Abriendo…» en la materia tocada y su error junto a ella; «Pedí tu materia» no confunde el tope de la conexión con el suyo; entrar con Google sin red no saca de la app (ocho botones); el editor del instituto dice qué ve quien abre el link; el programa dice en qué portal está |
| B, #590 | Lo de la segunda vuelta del equipo B (ya en `main` con la #590), unido con la resolución de B; el reloj fijo en dos tests que vencían el 5/1/2027 |
| Nota 9 de B | El único error de ESLint del proyecto |

### Verificación local (las ramas de integración no tienen CI)

- **Regresión e2e sin IA de las pantallas de A** (`93e651c3e`): 134 specs y 570 tests, con 542 en verde. Sus fallas se arreglaron: una era de L17-b (la materia del plan elegida se perdía al retocar el nombre) y dos eran specs viejos. Las demás eran del entorno o intermitentes y pasaron al repetirlas, entre ellas com4d y com5, que corrieron con sus variables (15/15).
- **Suite completa con L16** (`f56d4914`): 17673 en verde y ninguno en rojo. e2e del lado docente (`e2e/l14-l15-docente.spec.ts`): 17 de 17 a 390 y 1280, sin IA.
- **Suite completa sobre `loop9/pre` con L14 y L15** (`a8b0a9cf`): 17668 en verde y ninguno en rojo (1495 archivos). Build en verde sobre el mismo commit.
- **Antes, con L13 completo,** (`1b579360`, con L11, L12 y L13.1 a L13.5): 17597 tests en verde y ninguno en rojo (1492 archivos).
- **Build** en verde sobre el mismo commit, con el chequeo de tipos incluido. En un worktree corre con `MAESTRIA_TURBOPACK_ROOT`; en Vercel la variable no está y la config no cambia.
- **e2e sin IA en staging:** un solo dev server en :3100, levantado con el `dev-staging.mjs` nuevo y sin tocar `next.config.mjs`. Dieron L11 7/7, L12.2 2/2, L13.1-c 9/9 y L13.2-c 8/8: **26/26**, sin ningún pedido a la IA y con la limpieza de sus datos `eqa-`.

### Para Mauro

- **Textos en Borrador** para aprobar: `BANCO_EN_ARMAR`, `pozo`, «Borrador (L12)» y «Borrador (L13.3/L13.4)» del admin del banco, `AUTODIDACTA_SIN_FECHA`, `PORTAL_VUELTA`, `SEGUIMIENTO_CURSO.armar`, `soloOtras` y `reforzarConPocos`, y `AVISOS_DE_CLAVE` (L13.3).
- Textos en Borrador de L18 y L19: los de `AUTODIDACTA` marcados «Borrador L18» (`semanaDelFinal`, `repasoDeHoy`, `sinCupoHoy`, `ajustesYCalendario`, `escribirTemas.tocaUsar`, `sinRed`), `AUTODIDACTA_PROGRESO.cambioParaReforzar` y `practicarEstos`, `PORTAL.portada.abriendo` y `abriendoMateria`, `CURSOS_INSTITUTO.sumarse.verTusCursos`, `ADMIN_INSTITUCIONES.resumen` y las variantes de portal de `PROGRAMAS_ADMIN`.
- Textos en Borrador de L14 y L15: `INICIO_DOCENTE.notaBaja`, `SUBIR_PROGRAMA` (¿No tenés archivo?), `NOTA_PARCIAL.corregirlas`, `REVISION_DEL_ALUMNO` (filtro por alumno), `ANCLAS_DE_CORRECCIONES`, `ENSAYO.correcciones` (`todoLogrado`, `faltaMarcar`, `faltaLaNota`, `faltanDelAlumno`), `WIZARD_TEMARIO.plan` (`noEsta`, `sinEjes`), `SUBIR_PROGRAMA.primeroNivelYAnio`, `ARMAR_TAREA.conLasDelBanco`, `IMPORTAR_MOODLE` (`tituloPorDefecto`, `formatoDeCriterios`) y las frases del repaso de un alumno.
- **C375:** «Sin tema» para temas fuera del temario quedó afuera: mezclaba errores distintos. Antes de mostrarlo hace falta una clave de tema estable.
- **C357:** las guardadas que marcan las reglas nuevas dejan de servirse pero siguen contando como stock del programa.
- Las decisiones abiertas de L11, L13.1 y L13.2 están en «Para Mauro» del [informe](loop-2026-12-19.md).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
