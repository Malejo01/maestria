# Equipo A · Lo que sigue después de `loop8` (encargo del 26/12, noche)

Mauro lo aprobó el 26/12 a las 22:45 («sumá la ronda y todo lo que consideres necesario»). Esto es la cola del **equipo A** después de L8–L10. Las reglas del loop no cambian ([loop-2026-12-19.md](loop-2026-12-19.md)), y tampoco la frontera con B ([equipo-b-2026-12-26.md](equipo-b-2026-12-26.md)). **Los nombres siguen la numeración de A:** L11, L12, L13…

## Primero: cerrar `loop8`
- **Abrí ya la PR de `loop8/integracion` contra `main`, sin esperar a Mauro.**
  - El cuerpo es `docs/informes/pr-loop8-borrador.md`.
  - Antes de abrirla, mergeá `origin/main` con la #589 y la #590 si ya están. Si no están, abrila igual y la ponés al día cuando entren.
  - Mauro la mergea. **No esperes parado:** con la PR abierta, seguí con L11 en `loop9/pre`, que sale de `loop8/integracion`.
- **Orden de publicación** que se le propone a Mauro:
  1. **#589**, que es solo de tests y tiene que entrar antes del 27/12 a las 12:00.
  2. **#590**, del equipo B.
  3. **La PR de `loop8`**, que trae `main` antes de mergear.

## Datos de producción del banco, que no están en el repo (26/12)
- **Se armaron 18 lotes en 9 programas: USD 7,53 y 1360 preguntas activas.** Hay preguntas en 108 temas de 246.
- **Se descartaron 534 de 1894, el 28 %.**
- **Mezcla de tipos:** 539 de opción múltiple, 434 de verdadero/falso, 341 de respuesta corta («no_aplica») y 46 numéricas. Todas las generó `claude-haiku-5-5`.
- **El estimador subestima unas 2,5 veces.**
  - El diálogo decía «caso típico» entre USD 0,08 y 0,19, y «caro» entre 0,15 y 0,35 por unidad.
  - En la realidad cada unidad gastó entre USD 0,42 y 0,52, unos USD 0,0053 por pregunta que entra. 9 de los 18 lotes quedaron «cortados» en el tope de 0,50.
  - Probablemente el estimador no cuenta los descartes ni la segunda pasada del verificador. **Esto entra en L12.**
- **`banco_programa_servidas` = 0:** todavía ninguna alumna practicó desde el banco.
- **Los 9 programas cargados son de prueba.** Cuando lleguen los programas reales, el banco se vuelve a armar, porque la clave del tema es su nombre.

## L11 · El banco del programa en Armar, para la docente del instituto (lo pidió Mauro)
**Qué es.** Hoy el banco del programa (080) solo lo usa la práctica gratis de las alumnas. La idea es que una docente con un **curso del instituto** (`cursos_institucion.programa_compartido_id`), o con una materia propia que salió de un programa compartido (`teacher_programs.programa_compartido_id`), pueda elegir **de dónde salen las preguntas** al armar una tarea:
- **«Mezcla» (por defecto, decisión de Mauro del 26/12):** primero las del banco del programa que encajan con los temas, los tipos y la cantidad, y la IA arma solo las que faltan, sin repetir.
- **«Solo del banco del programa, sin IA»:** si no alcanzan, se dice cuántas hay y se ofrece bajar la cantidad o pasar a «Mezcla».
- **«Con IA»:** como hoy.

**Lo que ya existe y se reusa.** En `components/subject-content.tsx` están «Sumar del banco» (W1, BM2k) y el armado desde el Banco de la docente (BO5, `lib/banco-a-tarea.ts`), que ya hacen «las elegidas van tal cual y la IA arma las que faltan». **El banco del programa tiene que entrar como una fuente más de ese mismo camino, no como un flujo nuevo.**
- Para elegir: `lib/programas-compartidos-banco-elegir.ts`.
- La parte pura: `lib/programas-compartidos-banco.ts`, que incluye `motivoDeNoAptaParaElBanco`.

**Lo que el consejo decide y deja escrito:**
1. Dónde se elige la fuente en Armar (desde el primer paso, o al confirmar), cómo se ve en 390 y cuántos textos nuevos lleva (van a Borrador, en `lib/textos.ts`).
2. Si la docente puede **ver y descartar** preguntas del banco antes de mandarlas, como en «Revisá y aprobá». Lo esperable es que sí.
3. **La repetición con la práctica:**
   - lo que la docente manda en una tarea, ¿se marca como servido a las alumnas del grupo, para que la práctica gratis no se lo vuelva a dar?
   - la opción más simple: al armar la práctica, excluir por huella lo que la alumna ya respondió en tareas.
   - Elegir la más simple que sea correcta.
4. **Qué pasa con lo que genera la IA en «Mezcla»:** ¿se suma al banco del programa, con `origen` nuevo o con `reposicion`? **Si hace falta otro valor en el CHECK de `origen`, eso es una migración (084)**: Mauro la corre y tiene que tener válvula. Si se puede evitar, mejor.
5. **Quién lo ve:**
   - solo las docentes cuyo programa es de un instituto con `portal_activo`;
   - solo con `MAESTRIA_BANCO_DEL_PROGRAMA=1`;
   - sin la 080, no aparece nada;
   - una variable propia (por ejemplo `MAESTRIA_BANCO_EN_ARMAR=1`) solo si el consejo cree que hace falta una llave aparte.
6. **Cómo se cuenta y cómo se cobra:** usar el banco no gasta IA, así que no tiene que descontar del cupo de generación de la docente. Lo que arma la IA en «Mezcla» cuenta como siempre. **No se toca ningún cupo ni precio:** si el consejo cree que habría que hacerlo, va a «Para Mauro».

**Criterios de aceptación:**
- Tests de la parte pura: elegir por tema, tipo y cantidad; no alcanza; dedup contra las elegidas a mano.
- Un e2e en staging **sin IA real**, con datos `eqa-` de un programa con banco cargado a mano:
  - la docente del curso arma con «Mezcla»: N del banco y 0 llamadas cuando el banco alcanza;
  - arma con «Solo del banco»: cuando no alcanza, se ve el aviso.
- La revisión de ux-ui a 390 y 1280, y la del revisor.
- Una docente **sin** programa compartido no ve nada nuevo.

## L12 · Que el banco sea confiable (calidad y costo)
1. **Corregir el estimador** con los datos de arriba:
   - contar los descartes y la segunda pasada del verificador;
   - el test fija que, con las filas reales de `banco_programa_lotes`, el estimado de una unidad cae dentro de ±25 % de lo gastado;
   - el diálogo vuelve a mostrar el gasto del pozo global (L9-2).
2. **La revisión del admin**, en `/admin/programas/[clave]`:
   - filtro por tipo y por tema;
   - ver la pregunta completa, con la clave y la explicación;
   - «Retirar» varias a la vez, con motivo.
   - **Sin IA.**
3. **La muestra de calidad, en staging y con datos de staging:**
   - un script que toma N preguntas al azar del banco, por tipo, y las pasa por el verificador más fuerte para medir errores de clave y de consigna;
   - **en staging, gasto USD 0:** el script tiene `--estimar` y se deja listo.
   - **Correrlo contra producción** (unos USD 2, solo lectura del banco y sin escribir nada) lo decide Mauro: va a «Para Mauro» con el estimado.
4. **Reposición:**
   - cuando un tema baja de K preguntas activas para la mayoría de las alumnas, ¿se repone solo?
   - va **apagado por defecto**, con su tope y su variable.
   - Solo el diseño y la parte pura: prenderlo es de Mauro.

## L13 · Lo que sigue del roadmap de A
La cola de [loop-2026-12-19.md](loop-2026-12-19.md) en este orden, salteando lo que sea de B:
1. «Me preparo solo»: que la alumna vuelva sola.
2. La segunda etapa del instituto.
3. Calidad.
4. Deuda.
5. Los anuncios (BU), solo con lo que no gasta.

## Recordatorios
- **Nunca terminar el turno esperando a Mauro.** Si algo necesita su merge o su OK, se deja en «Para Mauro» y se sigue con lo próximo. **Eso fue lo que paró a A el 26/12 entre las 19:00 y las 22:45.**
- **Memoria:** con menos de 6 GB libres, nada de suite ni build. Se coordina con B en `docs/tandas/para-equipo-a.md` / `para-equipo-b.md` y se sigue con lo que no necesita servidor.
- **Repo público, staging sin datos reales, IA real USD 0.** Las migraciones las corre Mauro.
