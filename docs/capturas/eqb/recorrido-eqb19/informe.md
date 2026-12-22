# Recorrido EQB19 y EQB20 · 22/12 · Laura (curso) y Mónica (particular)

Staging en :3400, entrada por id (`eqb-laura-1`, `eqb-monica-2`), IA simulada. Capturas en `laura/` y `monica/`. No se commiteó nada.

**Resultado: no hay P0. Hay un P1, anterior a EQB19: con el plan Aula «Importar una lista» no deja sumar a nadie y da un motivo falso.** Lo nuevo de EQB19 y EQB20 funciona; quedan «grupo» en dos lugares fuera de la página del grupo.

## Verificación

| # | Qué | Sí / No | Captura |
|---|---|---|---|
| 1a | Laura 1280: cabecera, «Más», cerrar y reabrir, regenerar, las pestañas (también Práctica), Armar diagnóstico, Importar, sin «grupo» | Sí. Regenerar se abrió y se canceló | `laura/01` a `laura/19` |
| 1b | Informe para imprimir sin «grupo» | **Parcial**: el cuerpo sí; el título del documento dice «Imprimir el informe del grupo» (las dos) | `laura/11-imprimir.png` |
| 1c | Mónica 390 dice «materia» o «tus alumnos» en la página del grupo | Sí, salvo el título del documento del informe | `monica/01` a `monica/14` |
| 2a | Revisar a 390: solo contador y «Aprobar y mandar» | Sí. **61 px** | `laura/20-revisar-390.png` |
| 2b | Con un cambio aparecen «Cambios sin guardar» y «Guardar» | Sí. **123 px**. Abrir el editor sin cambiar nada no la agranda | `laura/24-revisar-390-final.png` |
| 2c | Armar con la tarea guardada: «Mandar la tarea» y «Probarlo yo» en el pie | Sí | `laura/27-armar-guardada.png` |
| 3a | Título y X fijos al bajar, 390 y 1280 (Mónica: 390) | Sí, no se mueven | `laura/29-dialogo-*-abajo.png` |
| 3b | Una sola X; Tab no sale; Escape cierra; el foco vuelve al botón | Sí | `laura/31-foco-*.png` |
| 3c | Atajos sin repetir el día | Sí: «Hoy 22/12», «El viernes 25/12», «En una semana 29/12» | `laura/28-dialogo-390.png` |
| 4 | Alumnos a 390: links después del título, visibles mientras carga | Sí. Queda un corrimiento de 56 px (P3) | `monica/20-alumnos-390-cargando.png`, `monica/21-alumnos-390.png` |
| 5 | Ficha: «Todavía no la ve: le aparece en Mis tareas el 29/12 a las 09:00.» | Sí | `monica/37-ficha-programada.png` |
| 6 | Nota con un decimal en Corregir y en las cortas | Sí: «8,6 sobre 10». Respuesta simulada de 8,5714, sin escribir en la base | `*/42-nota-corta.png`, `*/43-nota-ensayo.png` |
| 7a | axe WCAG 2.1 AA, claro y oscuro | Sí, sin violaciones WCAG. Solo `region` (buena práctica) en el menú «Más» del grupo y en `#detalle-probar` de Armar | `*-oscuro.png` |
| 7b | Consola sin errores ni hidratación | Sí | |

## Hallazgos

### P1

**H1 · Laura no puede importar su lista y la app le dice que no tiene lugar** (1280, `laura/18-importar.png`). Anterior a EQB19.
- Ve: con 24 de 35 alumnos, pega 2 nombres y lee «No te queda lugar en tu plan para sumar alumnos. No se crea ninguno. Para sumar los 2 te faltan 2 lugares.» y «Ver cómo sumar más lugares».
- La frena: es falso, tiene 11 lugares. La manda a pagar por algo que no lo resuelve.
- Causa: `lugaresParaImportar` (`lib/planes-server.ts`) devuelve `libres: 0` con motivo `solo_particular` antes de contar; la vista previa lo muestra como falta de cupo. El cálculo `porCurso` de LS1, unas líneas más abajo, no se alcanza en el plan Aula.
- Decisión de producto: ¿el Aula puede importar listas?
  - Si no: ocultar «Importar una lista» y poner en su lugar `En el plan Aula tus alumnos entran con el link del curso: mandáselo y se anotan con su nombre.`
  - Si sí: sacar ese corte para el importar y dejar que mande el tope de 35 por curso.
- Esfuerzo S. Impacto alto.

### P2

**H2 · Laura todavía lee «grupo» en Alumnos y en la ficha** (1280, `laura/44-ficha.png`, `laura/45-quitar.png`).
- Ve: botón «Quitar de mis grupos» (ficha), «Quitar a … de mis grupos» (nombre accesible y ayuda de cada fila de Mis alumnos), «¿Quitar a … de tus grupos?» y «Última actividad en tus grupos».
- Propuesta: pasar esos textos (`lib/textos.ts`, `quitarAlumno`, ~585) por `vocabularioDe`: `Quitar de mis cursos`, `Quitar a ${nombre} de mis cursos`, `¿Quitar a ${nombre} de tus cursos?`, `Última actividad en tus cursos: …`.
- Esfuerzo S. Impacto medio.

**H3 · Al mandar programada desde el diálogo, nada dice que todavía no la ve** (390, `monica/36-mandada.png`).
- Ve: con «Desde» 29/12, «La tarea ya está en la cuenta de Julieta Prueba EQB.» y el mensaje de WhatsApp «te dejo la tarea de…», sin fecha.
- La frena: manda el mensaje hoy y la alumna entra y no encuentra nada. La ficha ya lo resuelve (EQB19.2).
- Propuesta: si `opensAt` es futuro, título `La tarea quedó mandada a ${nombre}.`, línea `Todavía no la ve: le aparece en Mis tareas el ${dia} a las ${hora}.` (ya existe en `ficha.hechoProgramadaDetalle`) y en `armarMensaje` (`lib/compartir-tarea.ts`) sumar ` Se abre ${fechaParaMensaje(desde)}.`
- Esfuerzo S. Impacto medio.

### P3

- **Título del informe para imprimir** (`lib/textos.ts:7597`, `imprimirInforme`): es también el nombre sugerido del PDF. Texto: `Informe para imprimir`. Sirve para las dos. S.
- **Barra de Revisar con cambios** (390, 123 px): «1 de 4 revisadas · 1 editada» se parte en tres renglones. Contador y aviso en el primer renglón, «Guardar» y «Aprobar y mandar» en el segundo, mitad y mitad (`grid grid-cols-2 gap-2`). S.
- **Alumnos a 390** (Mónica): «Ver link de la materia» baja 56 px cuando aparece «Copiar link». Reservar ese botón en el esqueleto. En modo desarrollo se vio además el título desaparecer un instante durante la carga; conviene confirmarlo con build. S.
- **«te dejo la tarea de el cuento»** (`lib/compartir-tarea.ts`, `deQueEs`): texto `te dejo una tarea de «${tema}»`, con el tema como está en el temario. S.
- **Práctica de invitados** dice dos veces lo mismo («pueden practicar el temario de este curso»). Texto activado: `Los alumnos que entraron con su nombre, sin cuenta, pueden practicar el temario hasta 3 veces por día. Si preferís que solo hagan las tareas que mandás, desactivala.` Sin la frase de adelante. S.

## 3 cambios de mejor impacto/esfuerzo
1. H1: que el plan Aula no muestre una falta de lugar que no existe.
2. H3: fecha de apertura en la confirmación y en el mensaje de WhatsApp.
3. H2 y el título del informe: los últimos «grupo» de la docente de curso.

## Datos que toqué en staging
- Creada **1899** `eqb-recorrido19 · armar` (Laura), guardada, sin mandar.
- Creada **1900** `eqb-recorrido19 · programada` (Mónica, copia de 1894), mandada a Julieta y Clara (asignación 1504), abre el 29/12 09:00.
- Creadas y **borradas** 1896, 1897 y 1898, copias que dejó «Duplicar a otro curso» al probarlo.
- Cursos 1275 y 1276: **cerrados y reabiertos**. Quedaron abiertos con el mismo código.
- No guardé la 1892 ni confirmé correcciones (las respuestas se simularon en el navegador). No importé alumnos. No cambié códigos.
