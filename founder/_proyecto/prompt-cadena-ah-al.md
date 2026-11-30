# Mensaje de arranque · cadena AH → AJ → AI → AG → AK → AL de MaestrIA (30/11)

Para pegar en una sesión **nueva** de Claude Code en `C:\Programacion\Math Malejo\MalejoMath`, **después** de mergear la #198 y correr las migraciones 051–053 en producción. Sirve también para retomar. Al pegarlo aprobás: Gemini hasta USD 1,30 en toda la cadena, Claude hasta USD 15 (crédito promocional, vence el 4/12; sin tarjeta cargada), mails solo a direcciones de prueba.

```
Cadena AH → AJ → AI → AG → AK → AL de MaestrIA. Sos el LEAD. Cada tanda la trabaja un EQUIPO DE AGENTES (agent teams) con 3 teammates nuevos (programador, qa, ux-ui) de .claude/agents/; el revisor lo usás como subagente antes de cada PR. Mecánica: docs/tandas/reglas-equipo.md.

0. Arranque
   a. git fetch origin && git checkout main && git pull. main ya tiene AE + AD + AF (#198) y las migraciones 051–053 están en producción.
   b. Leé completos: CLAUDE.md, docs/roadmap.md, docs/tandas/reglas-equipo.md, docs/informes/cadena-ae-al-2026-11-29.md (sobre todo "Decisiones tomadas por el lead", "Hallazgos" y "Pendientes de UX") y las seis tandas: docs/tandas/tanda-ah-2026-11-29.md, tanda-aj-2026-11-30.md, tanda-ai-2026-11-30.md, tanda-ag-2026-11-29.md (con AG8), tanda-ak-2026-11-30.md y tanda-al-2026-11-30.md. Si existe docs/tandas/feedback-primera-usuaria-2026-11-29.md, también.
   c. En la rama cadena/01-agentes desde main: commiteá .claude/agents/ y los seis archivos de tanda (nada más; nunca .claude/settings.local.json ni .mcp.json con claves). PR contra main: mergeala vos con el CI en verde (única excepción a "ningún merge").
1. Orden: AH (AH1–AH4; AH5 ya está hecho por el paso 0 del 29/11) → AJ → AI → AG (AG0–AG8 + AG9) → AK → AL.
   - AH primero porque AJ usa lib/modelos-ia.ts (AH2). AJ tiene que cerrar ANTES del 4/12 (vence el crédito de Claude).
   - AG9 (nuevo, decisión de Mauro): volver a poner "Probar con una materia de ejemplo" dentro del arranque guiado del docente nuevo, y la promesa en la guía cargar-el-programa.
   - Sumá a AG los pendientes de UX del informe general que le corresponden (Mis grupos con búsqueda y filtro; "Esta semana" ocupa toda la pantalla en 390 y cuenta el diagnóstico como práctica; los dos botones "Cerrar" del diálogo de diagnóstico; preseleccionar la materia si es la única; "Aprobar todas y mandar" con 0 revisadas).
   - Sumá a AK los hallazgos que el informe le asigna (el resultado del diagnóstico visible por otros caminos; topic_mastery con diagnósticos; "Diagnóstico: todavía no" en la ficha del alumno de ejemplo).
   - AL0 (nuevo, prioridad 1 de AL): las respuestas correctas viajan al alumno en GET /api/student/assignments/[id] (correctAnswer). Corregirlo en el servidor: no mandar la respuesta y validar en save-result; tests de que ninguna ruta del alumno devuelve correctAnswer antes de responder. Más los dos <main> de AL2.
2. Base: AH sale de main (con cadena/01 mergeada). Cada tanda siguiente sale de la rama de integración de la anterior y sus PR apuntan a esa rama. Al final, cadena-ah-al/integracion con todo junto y UNA sola PR contra main.
3. En cada tanda: creá el equipo, repartí, y al cerrarla cerrá el equipo antes de crear el siguiente.
4. Una rama y una PR por ítem, con npm test y npm run build en verde. Ningún merge a main (salvo cadena/01).

No esperes respuestas de Mauro en ningún momento: ante una decisión de producto, elegí la opción más conservadora (no borra datos, no cambia precios ni planes, se puede deshacer), anotala en "Decisiones tomadas por el lead — para revisar" con la alternativa descartada, y seguí. Si un ítem riesgoso depende de esa decisión, [BLOQUEADO] y al siguiente. Las preguntas de los teammates las contestás vos. Al cerrar una tanda, seguí con la siguiente SIN detenerte hasta cerrar AL.

Reglas duras: nada contra producción (siempre npm run dev:staging y --env=staging; prod solo lectura donde se pide); migraciones desde la 054, solo en staging y con válvula; no cambiar precios, planes, cupos ni el modelo por defecto de producción; datos ficticios; mails solo a direcciones de prueba (delivered@resend.dev o ADMIN_EMAILS); nunca imprimir secretos ni tocar .env*. Topes de modelos: AH USD 0,50 · AJ USD 15 en Claude + USD 0,50 en Gemini · AI USD 0 · AG USD 0 · AK USD 0,30 · AL USD 0; cada llamada anotada. A las 2 fallas o 2 horas en un ítem: [BLOQUEADO] y seguí. Si a AH le falta una clave, [BLOQUEADO] con la lista exacta y seguí.

Informe general nuevo: docs/informes/cadena-ah-al-2026-11-30.md (si existe, retomá desde la primera fila sin PR), con: el equipo de cada tanda, las PR, las migraciones con su comando para producción en orden, las variables para Vercel, el gasto en modelos, decisiones, hallazgos, cola de UX y pasos manuales de Mauro. Un informe por tanda en docs/informes/. Al cerrar AL, actualizá docs/roadmap.md y terminá.
```
