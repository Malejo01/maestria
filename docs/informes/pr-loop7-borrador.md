`loop7`: el piloto institucional sigue con las decisiones de Mauro del 21/12 (COM). El banco de preguntas por programa baja el costo por alumno gratis, el instituto tiene calendario y pases, «¿Cómo te fue en la mesa?», el informe del piloto, el aviso de la materia pedida y el lado docente y admin del piloto más firme (DE). **No mergear sin correr antes los pasos de abajo.**

## Pasos para publicar, en orden

1. **Respaldo.** Antes de las migraciones, sacá un punto de restauración de Neon, como dice [docs/backups.md](docs/backups.md).
2. **Migraciones en producción, en este orden y antes del merge.** Cada una tiene su válvula: sin la tabla, esa función no aparece y la app no se rompe.
   ```bash
   npx tsx scripts/run-migration-080.ts   # banco de preguntas por programa (COM2)
   npx tsx scripts/run-migration-081.ts   # calendario del instituto y pases_del_instituto (COM4b)
   npx tsx scripts/run-migration-082.ts   # «¿Cómo te fue en la mesa?» (COM6)
   npx tsx scripts/run-migration-083.ts   # aviso cuando se publica la materia pedida (COM8)
   ```
   Todas son aditivas. Cada runner pide el id del proyecto Neon antes de escribir (o `CONFIRM_PRODUCTION=<id>`).
   - **Antes de la 081, decidí** si `pases_del_instituto` entra en el respaldo. Hoy queda afuera porque, si no, el respaldo falla en una base sin la 081.
3. **Variables en Vercel → Production, antes del merge.** Los precios van solo en variables y sus valores los decidís vos:
   - `MAESTRIA_PILOTO_GRATIS_HASTA`: la fecha hasta la que el portal es gratis también para quien entra con Google (COM4a). Sin la variable, el piloto sigue gratis; con una fecha pasada, vuelve el 402. **Recomendación del consejo:** el último día de las mesas de marzo.
   - `MAESTRIA_BANCO_DEL_PROGRAMA=1`: la práctica gratis sale del banco del programa (COM2). Sin ella genera como hoy. Antes de prenderla, armá el banco de los programas reales con `scripts/armar-banco-del-programa.ts` (ver más abajo).
   - `MAESTRIA_DESCUENTO_INSTITUTO_PCT`: el descuento automático del instituto (COM3).
   - `MAESTRIA_PRECIO_PASE_MESA_MATERIA`, `MAESTRIA_PRECIO_PASE_MESA_TODAS` y `MAESTRIA_PRECIO_PASE_CUATRIMESTRAL`: los tres pases del instituto (COM4c). Si falta el precio o el calendario, se ofrece el pase de siempre (COM4d).
   - `MAESTRIA_BASICO_TOPE` (COM5) y `MAESTRIA_AVISO_MATERIA_PUBLICADA` (COM8): quedan **apagadas por defecto**. No hace falta ponerlas.
     - Si prendés `MAESTRIA_BASICO_TOPE`, los cupos por mes son 1 diagnóstico y 4 prácticas. Los cambian `MAESTRIA_BASICO_DIAGNOSTICOS_POR_MES` y `MAESTRIA_BASICO_PRACTICAS_POR_MES`, que son opcionales.
   - `MAESTRIA_BANCO_TOPE_USD_POR_LOTE` (COM2, opcional): el tope de gasto, en USD, de cada lote que arma el botón «Armar banco» de `/admin/programas`. Sin la variable el botón no aparece, y el banco solo se arma con el script y su `--max-usd`.
4. **Mergeá esta PR.**
5. **Después, para el banco:** por cada programa publicado del instituto, primero estimá y después armá el banco de a una unidad, con un tope:
   ```bash
   npx tsx scripts/armar-banco-del-programa.ts --programa=<slug> --estimar
   npx tsx scripts/armar-banco-del-programa.ts --programa=<slug> --unidad=1 --real --max-usd=0.5
   ```
   En staging, 6 unidades de dos programas costaron USD 1,21 en total.
6. **Textos.** Hay 172 textos en Borrador para aprobar, en [docs/calidad/textos-para-aprobar-2026-12-22.md](docs/calidad/textos-para-aprobar-2026-12-22.md). Los 34 marcados con ⚠ rozan decisiones tuyas: precios, el piloto gratis, privacidad y promesas pedagógicas.

**Para volver atrás:** sacá la variable de la función que falle y hacé *Redeploy*. Las tablas nuevas quedan, sin borrar datos.

## Qué trae

**El costo del piloto (COM1, COM2)**
- **COM1:** suben los topes del portal: 150 altas por hora por IP y 200 vistas del link de curso.
- **COM2:** el banco de preguntas por programa (080).
  - La práctica gratis sale del banco, y lo que ya está en el banco pasa a la alumna que se suma. El admin lo arma y lo ve. El pase también suma preguntas al banco (COM2f).
  - **COM2h**, medido con IA real en staging: en Ciencias Sociales, con el banco, la práctica cuesta el 5,4 % de lo de antes, y la primera pregunta llega en 4,5 s en vez de 11 a 12. Análisis quedó «sin datos» ([informe](docs/calidad/com2-costo-por-alumno-2026-12-22.md)).
  - **COM2i:** el armado dice por qué descarta cada pregunta.

**El acceso de la alumna del instituto (COM3–COM5)**
- **COM3:** el descuento del instituto lo decide el servidor.
- **COM4a:** el piloto gratis hasta `MAESTRIA_PILOTO_GRATIS_HASTA`; arregla el P0 del 402 para quien entra con Google.
- **COM4b–d:** el calendario del instituto (081) y sus tres pases. Si falta el precio o el calendario, se ofrece el pase de siempre.
- **COM5:** el tope mensual del básico, apagado por defecto.

**Lo que ve el instituto (COM6–COM8)**
- **COM6:** «¿Cómo te fue en la mesa?» (082).
- **COM7:** el informe del piloto en `/admin/instituciones/[id]/informe`, en solo lectura.
- **COM8:** el aviso de la materia pedida cuando se publica (083), apagado por defecto.

**La ux de la alumna y del admin (COM9, P3-16, P3-17)**
- **COM9a–COM9g:** el cuestionario a pantalla completa es un diálogo modal, con el fondo inerte y el foco adentro. «Reportar un problema» está dentro de esa capa y, abierto sobre el cuestionario, es el diálogo de arriba.
- **COM9h:** con la capa abierta vuelven a andar los atajos de teclado (Esc, números, Enter).
- **P3-16:** un toque a una unidad en «Elegí qué practicar».
- **P3-17:** la tarjeta «Tu avance» en la materia. Los textos están en Borrador.

**El lado docente y el admin del piloto (DE + DD6)**
- Los links de los cursos: «Nuevo link» y «Copiar link» sin pedidos que se crucen.
- El foco y los anuncios para lector de pantalla.
- El seguimiento real ya no se titula «de ejemplo».
- El link de invitación usa el dominio correcto (DE3).
- «Ir al inicio» vuelve a ser un botón en el link de curso que no sirve (DD6).
- axe recorre el lado docente (DE6).

**Mediciones, sin cambios de conducta**
- **CZ5:** el pensamiento apagado en corregir, el TP, la pista y la generación ([informe](docs/calidad/esfuerzo-otros-usos-cz5-2026-12-22.md)).

## Verificación
- Suite completa, `tests/` y build: <!-- completar con los números de loop7/integracion -->.
- Regresión e2e sin IA de `loop7/pre` (173 specs, 22/12): todo en verde salvo `ar2-accesibilidad`, del lado docente y anotado para el equipo B.

## Para Mauro
- Los textos en Borrador: la lista está en [docs/calidad/textos-para-aprobar-2026-12-22.md](docs/calidad/textos-para-aprobar-2026-12-22.md).
- Las decisiones abiertas de COM: el informe general, en «Para Mauro».

🤖 Generated with [Claude Code](https://claude.com/claude-code)
