# Informe general · Cadena AE → AL (29/11/2026)

Encargo: paso 0 (secretos fuera del repo) → [AE](../tandas/tanda-ae-2026-11-28.md) → [AD](../tandas/tanda-ad-2026-11-28.md) (AD5 se saltea, lo cubre AF) → [AF](../tandas/tanda-af-2026-11-29.md) → [AG](../tandas/tanda-ag-2026-11-29.md) → [AH](../tandas/tanda-ah-2026-11-29.md) → [AI](../tandas/tanda-ai-2026-11-30.md) → [AJ](../tandas/tanda-aj-2026-11-30.md) → [AK](../tandas/tanda-ak-2026-11-30.md) → [AL](../tandas/tanda-al-2026-11-30.md), sin parar entre tandas. Base: `main` en `f4d8f8e` (AA + AB + AC, #180; la 050 en producción). Reglas: [reglas-equipo.md](../tandas/reglas-equipo.md) y las de cada tanda; ningún merge a `main`. Un equipo nuevo de 3 teammates por tanda; la base de cada tanda es la integración de la anterior; una rama y una PR por ítem; la PR final de integración junta AE a AL. El encargo de AI, AJ, AK y AL se commitea en la primera rama de su tanda (solo ese archivo). Mails solo a direcciones de prueba.

Staging: proyecto Neon `noisy-smoke-23995229`, branch `staging` (`br-winter-hall-ambi8pet`), `deployment_env = staging`, última migración 050 al arrancar.

Reemplaza a `cadena-ae-af-2026-11-29.md` y a `cadena-ae-ah-2026-11-29.md` (la cadena sumó AG, AH y después AI a AL).

Dependencias a tener en cuenta: AI necesita Resend andando (AH1); AJ usa `lib/modelos-ia.ts` (AH2) y el crédito promocional de Anthropic que vence el 4/12/2026; AK no rehace lo de AG8.

## Avance (se actualiza al cerrar cada ítem; si la sesión se corta, se retoma desde la primera fila sin PR)

| Tanda | Ítem | Rama | PR | Estado |
|---|---|---|---|---|
| — | Paso 0 · secretos fuera del repo (cubre AH5) | `cadena/paso0-secretos` | [#181](https://github.com/Malejo01/maestria/pull/181) | mergeada (`589625a`, autorizado por Mauro) |
| AE | AE1 · datos (051) | `tanda-ae/ae1-datos` | [#182](https://github.com/Malejo01/maestria/pull/182) | PR abierta; 051 corrida en staging; revisor sin bloqueantes |
| AE | AE2 · el modal nuevo | `tanda-ae/ae2-modal` (sobre AE1) | [#183](https://github.com/Malejo01/maestria/pull/183) | PR abierta; revisor sin bloqueantes; ux-ui: 2 bloqueantes resueltos |
| AE | AE3 · materia nueva: subir el programa o después | `tanda-ae/ae3-materia-nueva` (sobre AE2) | [#184](https://github.com/Malejo01/maestria/pull/184) | PR abierta; 1 bloqueante del revisor resuelto (generate-quiz filtraba nombres de materias ajenas); ux-ui: flujo completo con subida real |
| AE | AE4 · fecha y qué prepara a la vista | `tanda-ae/ae4-a-la-vista` (sobre AE3) | [#185](https://github.com/Malejo01/maestria/pull/185) | PR abierta; revisor sin bloqueantes (se corrigió que la ficha pisaba la preparación de todos los grupos); ux-ui sin bloqueantes |
| AE | AE5 · recorrido | `tanda-ae/ae5-recorrido` (sobre AE4) | [#186](https://github.com/Malejo01/maestria/pull/186) | PR abierta; corrida real en verde |
| AE | Cierre · informe y roadmap (= integración de AE) | `tanda-ae/integracion` | [#187](https://github.com/Malejo01/maestria/pull/187) | PR abierta. **AE cerrada.** |
| AD | AD0 · estado real de los cuatro pasos | — | — | hecho (tabla en el informe de AD) |
| AD | AD1 + AD3a · el diagnóstico de punta a punta y tareas para varios (052) | `tanda-ad/ad1-diagnostico` (sobre `tanda-ae/integracion`) | [#188](https://github.com/Malejo01/maestria/pull/188) | PR abierta; revisores: AD1 sin bloqueantes, AD3a 2 bloqueantes resueltos; ux-ui terminando el recorrido |
| AD | AD2 · nivelar | — | — | fusionado en AD3 (decisión de Mauro) |
| AD | AD3 · nivelar y mandar la práctica por resultado (053) + arreglos de AD1 | `tanda-ad/ad3-reparto` (sobre AD1) | [#190](https://github.com/Malejo01/maestria/pull/190) | PR abierta; revisores: sin bloqueantes en AD3, 1 bloqueante final resuelto (autodidacta) |
| AD | AD4 · una docente nueva lo hace sola (e2e) | `tanda-ad/ad4-recorrido` (sobre AD3) | [#191](https://github.com/Malejo01/maestria/pull/191) | PR abierta; en verde (5,1 min, 30 clics, sin terminal) |
| AD | Cierre · informe y roadmap (= integración de AD) | `tanda-ad/integracion` | (esta PR) | **AD cerrada** |
| AD | AD5 · limpieza del rediseño | — | — | se saltea: la cubre AF |
| AF | AF0 · qué de los pendientes del rediseño sigue pendiente | `tanda-af/af0-pendientes` (el encargo) | — | hecho: tabla en el informe de AF (27 pendientes: 9 resueltos en AF, 7 ya resueltos, 1 parcial, 10 siguen) |
| AF | AF1 · Mis grupos con la vista nueva | `tanda-af/af1-mis-grupos` (sobre `tanda-ad/integracion`) | [#193](https://github.com/Malejo01/maestria/pull/193) | PR abierta; recorrida en el navegador |
| AF | AF2 · el interior del armado del temario | `tanda-af/af2-temario` (sobre AF1) | [#194](https://github.com/Malejo01/maestria/pull/194) | PR abierta; recorrida en el navegador |
| AF | AF3 · Mis materias accesibles | `tanda-af/af3-mis-materias` (sobre AF2) | [#195](https://github.com/Malejo01/maestria/pull/195) | PR abierta; probada con Tab |
| AF | AF4 · lo visual viejo (math-background fuera, /history; tw-animate-css se queda) | `tanda-af/af4-visual-viejo` (sobre AF3) | [#196](https://github.com/Malejo01/maestria/pull/196) | PR abierta; «Correctas»/«Incorrectas» de resultados sin mirar en el navegador |
| AF | AF5 · capturas de diálogos y la ayuda | `tanda-af/af5-ayuda` (sobre AF4) | [#197](https://github.com/Malejo01/maestria/pull/197) | PR abierta |
| AF | AF6 · el temario desde Word y desde una foto | — | — | **hecho, sin PR**: nada que arreglar por el formato |
| AF | AF7 + cierre · recorrido visual, informe y roadmap (= integración de AF) | `tanda-af/integracion` | (esta PR) | **AF cerrada**: AF7 en verde, un solo resto viejo (arreglado en #196) |

Equipo de AF: `programador-af`, `qa-af`, `ux-ui-af`. Equipo de AD (cerrado): `programador-ad`, `programador-ad-2`, `qa-ad`, `ux-ui-ad`. Equipo de AE (cerrado): `programador-ae`, `qa-ae`, `ux-ui-ae` (definiciones de `.claude/agents/`); el lead coordina, commitea y abre las PR. En AE3 se sumó `programador-ae-2` (rutas y vista del alumno), con archivos que no se pisan con los de `programador-ae` (pantallas del docente).

## Paso 0 · secretos fuera del repo

- `.mcp.json` lee la clave de Neon de `NEON_API_KEY`; `.vscode/mcp.json` la pide con un input de contraseña.
- `scripts/lib/staging-branch.test.ts` tenía la connection string de **producción con su contraseña**: ahora es ficticia.
- `.env.local.example`: el marcador de Gemini ya no parece una clave.
- `tests/sin-secretos.test.ts` falla si un archivo versionado vuelve a tener una clave (`napi_`, `npg_`, `sk-ant-`, `AIza`, `re_`) o una connection string de Neon con contraseña. Nunca imprime el valor.
- Las claves viejas **siguen en el historial de git**: hay que rotarlas (ver pasos de Mauro).

## Migraciones nuevas (para producción, en orden)

1. **051** · preparación del alumno (AE1): `npx tsx scripts/run-migration-051.ts` (después de la 050). Corrida en staging el 29/11.
2. **052** · tareas con varios destinatarios (AD3a): `npx tsx scripts/run-migration-052.ts` (después de la 051). Corrida en staging el 29/11.
3. **053** · reparto de prácticas por diagnóstico (AD3): `npx tsx scripts/run-migration-053.ts` (después de la 052; depende de la 027 y la 052). Corrida en staging el 29/11.

## Gasto de modelos (topes: Gemini USD 0,20 entre AE, AD y AF · AG USD 0 · AH USD 0,50 · AI USD 0 · AJ USD 15 en Claude + USD 0,50 en Gemini · AK USD 0,30 · AL USD 0)

| Hora | Tanda · ítem | Llamadas | USD |
|---|---|---|---|
| 19:03 (AR) | AE · AE3 (ux-ui sube `10-fya-mate-3ro.docx`, `program_extraction`, gemini-3.1-flash-lite) | 1 | 0,0012 |
| 19:06 (AR) | AE · AE3 (misma subida, esta vez hasta guardar: autorizada por el lead) | 1 | 0,0012 |
| 19:56 (AR) | AE · AE5 (recorrido de Playwright con lectura real de `05-milagro-myd1-2024.pdf`) | 1 | 0,0030 |
| 19:59 (AR) | AE · AE5 (recorrido de nuevo tras corregir dos capturas que pasaban en falso) | 1 | 0,0032 |
| | **Acumulado AE** | 4 | **0,0085** de 0,05 |
| 23:16 (AR) | AD · AD1 (ux-ui genera un diagnóstico integral de 3 temas, `quiz_generation`) | 1 | 0,0015 |
| 23:42 (AR) | AD · AD4, 2.ª corrida (diagnóstico; cortó en un selector) | 1 | 0,0026 |
| 23:44 (AR) | AD · AD4, 3.ª corrida (diagnóstico; cortó por el `<main>` doble) | 1 | 0,0025 |
| 23:46 (AR) | AD · AD4, 4.ª corrida, en verde (diagnóstico + 3 prácticas) | — | — |
| 23:48 (AR) | AD · AD3 (ux-ui arma 1 práctica tras un pedido cortado que no gastó) | — | — |
| 00:00 (AR) | AD · AD4, 5.ª corrida (final), en verde | — | — |
| | **Total AD** (`ai_usage_log` de staging desde 23:10) | 12 | **0,0299** de 0,10 |
| 00:35 (AR) | AF · AF6: `02-piaget-myd-2026.docx` (5 u., 42 t.), `03-milagro-mate1-2026.docx` (7 u., 32 t.), `16-foto-celular-piaget.jpg` (4 u., 11 t.) | 3 | **0,0059** de 0,05 |
| | **Total AF** (sólo AF6; AF7 no gasta: generación simulada) | 3 | **0,0059** de 0,05 |

## Decisiones de Mauro durante la cadena

- **AD2 se fusiona con AD3 (29/11).** AD0 mostró que `scripts/fix-perfiles-diagnostico-2026-08-10.ts` no nivelaba por resultado: corregía `users.nivel/grado` mal cargados (todos a Superior 1.er año), y dentro de un grupo la práctica usa el nivel de la materia, no el del alumno. «Nivelar» pasa a ser: según el diagnóstico, a cada alumno se le manda la práctica de las unidades donde le fue mal; la docente ve la propuesta, destilda y confirma; «Deshacer» por 24 h retira esas tareas. No se toca `users.nivel`.
- **Umbral:** un tema con **menos del 60 %** de aciertos en el diagnóstico entra en la práctica del alumno.
- **Destinatarios:** tabla nueva `classroom_assignment_alumnos` (**migración 052**, con válvula) para que una tarea vaya a un subconjunto del grupo.

## Decisiones tomadas por el lead — para revisar

Desde el 29/11 (durante AD) Mauro no está hasta el final de la cola: ante una decisión de producto, el lead elige la opción más conservadora (no borra datos, no cambia precios ni planes, se puede deshacer), la anota acá con la alternativa descartada y sigue. Un ítem riesgoso que dependa de una decisión así queda [BLOQUEADO].


- **Privacidad del reporte del 10/08 (hoy en producción):** además de ir en #188, se abrió [#189](https://github.com/Malejo01/maestria/pull/189) contra `main` con sólo ese arreglo, **sin mergear**, para que Mauro pueda llevarlo a producción antes de la integración. *Descartado:* mergearlo (la regla de la cadena es ningún merge).
- **AD3 · una práctica a un subconjunto cuenta como «tarea individual»** para el plan (`bloqueoIndividual`: el Aula vigente no tiene tareas individuales). *Descartado:* tratarla como tarea del grupo, que la dejaría pasar en el Aula.
- **AD3 · deshacer el reparto:** dentro de las 24 h, una práctica sin intentos se borra; con intentos se **cierra** (no se borra nada que un alumno haya hecho). *Descartado:* borrar todo.
- **AD3 · el reparto necesita la 053** (`repartos_de_practica` y `reparto_practicas`), con válvula: sin ella, «Mandar la práctica» no aparece.
- **AD3a · mandar «al grupo» una tarea que ya era para varios** responde 409 y no toca nada. *Descartado:* convertirla en tarea del grupo en silencio.
- **AF · `tw-animate-css` se queda:** lo usan 26 primitivos de `components/ui/` (diálogos, menús, tooltips) y algunos componentes propios para la animación de entrada y salida. Sacarlo rompería esas animaciones. *Descartado:* reemplazarlo por Framer Motion en cada primitivo (tarea grande, fuera de AF).
- **AD3 · un reparto en pie por diagnóstico:** mientras haya un reparto sin deshacer, no se puede armar otro desde el mismo diagnóstico (evita prácticas duplicadas por doble clic o dos pestañas). *Alternativa:* permitir varios repartos y detectar duplicados por alumno y unidad.
- **AD3 · detalles del reparto (programador, aprobados por el lead):** una práctica de temas sin unidad se arma como integral; la nota del prompt de la práctica vive en `lib/reparto-practica-server.ts` (no es texto de interfaz); cada práctica cuenta 1 cuestionario del tope del plan aunque después se regenere una pregunta.
- **AD1 · cerrar un diagnóstico con todo por aprobar no recuerda el cierre:** lo que se apruebe después nace abierto. Queda fijado en un test. *Alternativa:* guardar el cierre en el diagnóstico (columna nueva).
- **AD1 · asignar a mano un diagnóstico sin aprobar.** La ruta genérica de asignar (`classrooms/[id]/assignments`) sigue pudiendo asignar un cuestionario `pending_share` (lo pasa a `saved`): es una acción explícita de la docente, no una fuga. Queda así.
- **AD1 · margen al cerrar.** Un diagnóstico cerrado acepta durante 2 h la entrega de quien ya lo estaba rindiendo; empezarlo queda bloqueado al cerrar.
- **Deuda AD1:** diagnóstico o práctica se distingue por el título (`tipoDeDiagnostico`); renombrar el título cambia la etiqueta. Guardarlo en una columna cuando se pueda.
- **AE4 · dos fechas de examen.** La 027 ya guarda `fichas_alumno.fecha_examen` (y Mis alumnos la mostraba desde J2); AE1 sumó `fecha_examen` en la membresía y la invitación. Con la 051 **manda la de la preparación**; si es null, se lee la de la ficha pedagógica. En la ficha hay un solo campo (el editor de qué prepara); el de la ficha pedagógica se oculta con la 051 y su valor viejo sirve de inicial. No se migra ni se borra nada.

- **AF5 · La materia de ejemplo sin entrada para el docente nuevo.** «Probar con una materia de ejemplo» vive solo en `HitosOnboarding`, y el arranque guiado (AB) lo reemplazó: un docente nuevo no tiene cómo llegar al ejemplo. Decidí lo conservador: sacar esa promesa de la guía `cargar-el-programa` y no tocar la app. Alternativa descartada: rehabilitar el botón dentro del arranque (cambio de producto, chico y reversible: si lo querés, es un ítem de AG).
- **AF2 · El tono de error del paso del armado queda tras un intento.** Si la persona intentó saltar de paso sin completar, la indicación siguiente del mismo paso ya sale en tono de error. Lo dejé así. Alternativa descartada: apagarlo apenas el paso queda completo (una línea).

## Hallazgos para Mauro (fuera del encargo)
- **AF5 · Staging tiene un invitado con un nombre que parece real** (creado hace más de 10 días, sin mail, en un grupo de Irina). `anonymize-staging.ts` reescribe `users.name` y `classroom_members.display_name`, así que entró después de la última anonimización. No lo borré. Conviene correr de nuevo la anonimización o quitarlo a mano. Las capturas de ayuda no lo muestran.
- **AF5 · Ficha del alumno de ejemplo:** dice «Diagnóstico: Todavía no le armaste un diagnóstico» aunque en «Sus prácticas» figura un «Diagnóstico integral». Para AK.

- **Para AK (evaluación vs. práctica):** el resultado de un diagnóstico sigue visible para el alumno por otros caminos: el historial (`/api/quiz/history`: score, aprobado, correctas), el detalle de un intento (`/api/quiz/attempt/[id]`), Mi progreso (`topic_mastery`) y «a reforzar» (`lib/a-reforzar-server.ts`). La pantalla final ya no lo muestra (AD1). Ocultarlo del todo es una decisión de producto que cae en AK.
- **Deuda para AK:** un diagnóstico aprobado sube `topic_mastery` (el bloque de `save-result`). No se tocó porque el roadmap decidió «`topic_mastery` no se toca» en el trabajo de evaluación vs. práctica, que es de AK. La racha sí deja de contar los diagnósticos (AD1).
- **Para AL (accesibilidad):** hay componentes anteriores a la cadena en `components/` que dibujan su propio `<main>`; si se montan dentro de otra página quedan dos `<main>` (pasó con la pantalla final del diagnóstico en AD1, ya corregida). Revisarlos en AL2.
- **Calidad de una pregunta generada (para AJ):** en el diagnóstico de prueba de AD1, «¿cuál es el sustantivo común?» tenía dos opciones correctas (parque y niño) y la clave sólo marcaba una. Nada avisa a la docente en «Revisá y aprobá». Es justo lo que mide la tanda AJ.
- **Las respuestas correctas viajan al alumno (anterior a esta cadena).** `GET /api/student/assignments/[id]` devuelve `questions` con `correctAnswer`: cualquier alumno puede verlas con las herramientas del navegador antes de responder. Lo encontró el spec de AD4, que las usa para responder a propósito. Arreglarlo es corregir en el servidor (no mandar la respuesta y validar en `save-result`), un cambio grande: queda para AL (salud) o una tanda propia. No se tocó.

## Pendientes de UX (no bloqueantes)

- AE2: con una materia existente elegida, el primer error puede ser «Materia» aunque nivel y año estén vacíos.
- AE2: sombra leve sobre el pie fijo del modal en 390.
- AE3: banda de cupo «Particulares 0 de 2 · Curso 1 de 35» en una docente particular tras entrar su alumno (de AC1, no de esta tanda).
- AE3: con un invitado, `/aulas` ya no ve la espera tras subir el programa, pero la práctica de invitado recién vuelve con AG8.
- AE4: el encabezado de la ficha no repite la etiqueta de qué prepara (hay que mirar el formulario).
- AE4: la ficha pedagógica (027) sigue teniendo «Qué rinde > Materia», que con la 051 se superpone con la materia de cada grupo.
- AE4: si el docente borra a propósito la fecha nueva, al recargar vuelve la de la ficha pedagógica (consecuencia de la regla de respaldo).
- AE4: el aviso «Esa fecha ya pasó. ¿Es la correcta?» va en texto normal y pasa casi inadvertido (sumar peso o un ícono).
- AE4: al llegar a la ficha desde «Cargar qué prepara y para cuándo», el foco queda en el body; llevarlo al selector «Qué prepara».
- AF0 (ux-ui): Mis grupos no tiene búsqueda, filtro ni plegado; con muchos grupos (60 en staging, por E2E) cuesta encontrar uno. Para AG.
- AF0 (ux-ui): el panel docente tarda varios segundos en cargar Mis grupos («Buscando tus grupos…»). Para AL3 (rendimiento).
- AF0 (ux-ui): «Esta semana» ocupa casi toda la primera pantalla en 390 y repite la lista de alumnos que está debajo. Para AG3.
- AD4: «Esta semana» dice «Tus 8 alumnos practicaron esta semana» cuando lo que hicieron fue el diagnóstico: cuenta el diagnóstico como práctica.
- AD4: el diálogo «Armar diagnóstico» tiene dos botones con nombre accesible «Cerrar» (el del pie y la X): un lector de pantalla oye dos iguales. Renombrar la X («Cerrar sin generar») o el del pie.
- AD4: en «Crear un grupo», con una sola materia, la materia no viene elegida: hay que tocarla igual (si no, «Elegí la materia del grupo»). Preseleccionarla si es la única.
- AD1 (ux-ui): en «Revisá y aprobá», «Aprobar todas y mandar» aprueba aunque diga «0 de 3 revisadas»; la pantalla previa del diagnóstico y la pestaña del grupo a 390 quedaron sin recorrer en el flujo de aprobar.
- AE2: la barra se entera de la 051 al cargar Mis alumnos (vista por defecto de `/teacher`); entrando directo a otra pantalla, sin materias, sigue ofreciendo «+ Materia» hasta pasar por Mis alumnos.

## Pasos manuales de Mauro

1. **Rotar la contraseña de `neondb_owner` del proyecto de producción** (Neon → Roles → Reset password) y actualizar `DATABASE_URL` y `DATABASE_URL_UNPOOLED` en Vercel y en `.env.local`. Estuvo versionada en `scripts/lib/staging-branch.test.ts`.
2. **Revocar en Neon la API key vieja** que estuvo versionada en `.mcp.json` y `.vscode/mcp.json`.
3. Cuando #181 entre en `main`: `setx NEON_API_KEY <clave nueva>` y reiniciar Claude Code y VS Code.

_(el resto se completa al cerrar)_
