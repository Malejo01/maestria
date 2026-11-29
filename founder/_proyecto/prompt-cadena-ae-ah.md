# Mensaje de arranque · cadena AE → AH de MaestrIA, con equipo de agentes (29/11)

Para pegar en una sesión **nueva** de Claude Code, en la terminal de Antigravity, parado en `C:\Programacion\Math Malejo\MalejoMath`. La sesión tiene que arrancar **después** de que exista `.claude/settings.local.json` (la dejó Claude): ahí se prende el modo de equipos. Sirve también para **retomar**.

**Antes de pegarlo:**
1. **Rotaste la clave de Neon y la contraseña de la base** (ver `claude/maestria-plan-domingo-29-11.md`, paso 0). La cadena saca los secretos del repo, pero solo rotar los vuelve inútiles.
2. En el repo, sin commitear (los dejó Claude): `.claude/agents/` (programador, qa, ux-ui, revisor), `.claude/settings.local.json`, `docs/tandas/reglas-equipo.md` y las tandas AE, AD, AF, AG y AH. Si ya tenés el feedback de tu mamá, en `docs/tandas/feedback-primera-usuaria-2026-11-29.md`.
3. `.env.staging.local` presente, branch de staging de Neon despierta, PC enchufada y sin suspensión.
4. **Al pegarlo aprobás:** hasta USD 0,70 en modelos en staging en toda la cadena (AE 0,05 · AD 0,10 · AF 0,05 · AG 0 · AH 0,50) y mails solo a direcciones de prueba.

**Cómo verificar que corre con equipo:** a los pocos minutos de arrancar, el lead tiene que decir que creó el equipo con 3 teammates (programador, qa, ux-ui) y vas a ver sus nombres en la sesión (o en Pixel Agents). Si dice que trabaja solo, cortalo y avisame.

```
Cadena AE → AD → AF → AG → AH de MaestrIA. Sos el LEAD. Cada tanda la trabaja un EQUIPO DE AGENTES (agent teams) con 3 teammates: programador, qa y ux-ui, con las definiciones de .claude/agents/. El revisor (.claude/agents/revisor.md) lo usás como subagente antes de cada PR. Mecánica completa en docs/tandas/reglas-equipo.md.

0. Arranque
   a. Confirmá que el modo de equipos está activo (CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1 desde .claude/settings.local.json). Si no lo está, decilo en la primera línea del informe general y seguí solo, igual que antes.
   b. git fetch origin && git checkout main && git pull.
   c. Leé completos: CLAUDE.md, docs/roadmap.md, docs/tandas/reglas-equipo.md, docs/informes/tanda-ac-2026-11-28.md y las cinco tandas: docs/tandas/tanda-ae-2026-11-28.md, tanda-ad-2026-11-28.md, tanda-af-2026-11-29.md, tanda-ag-2026-11-29.md y tanda-ah-2026-11-29.md. Si existe docs/tandas/feedback-primera-usuaria-2026-11-29.md, también.
   d. Paso 0 de seguridad, en la rama cadena/00-equipo-y-secretos desde main:
      - commiteá .claude/agents/, docs/tandas/reglas-equipo.md y los archivos de tanda (NUNCA .claude/settings.local.json);
      - sumá a .gitignore: .claude/settings.local.json, .mcp.json y .vscode/mcp.json, y sacalos del índice con git rm --cached (los archivos locales quedan);
      - dejá .mcp.json.example con "Authorization": "Bearer ${NEON_API_KEY}" y explicalo en el README;
      - en scripts/lib/staging-branch.test.ts reemplazá la connection string por una inventada (usuario, contraseña y host ficticios);
      - git grep de napi_, npg_, sk-ant-, AIza y re_ seguidos de una clave: tiene que dar vacío;
      - PR contra main. Esta PR SÍ la podés mergear vos apenas el CI esté en verde (es la única excepción a «ningún merge»), así las tandas salen de un main limpio.
1. Orden: AE (AE1–AE5) → AD (AD0–AD4; AD5 lo cubre AF) → AF (AF0–AF7) → AG (AG0–AG7) → AH (AH1–AH5).
2. Base: AE sale de main (con el paso 0 ya mergeado). Cada tanda siguiente sale de la rama de integración de la anterior (tanda-ae/integracion, tanda-ad/integracion…) y sus PR apuntan a esa rama. Al final, cadena-ae-ah/integracion con todo junto y UNA sola PR contra main.
3. En cada tanda: creá el equipo, repartí los ítems según reglas-equipo.md, y al cerrar la tanda cerrá el equipo antes de crear el de la siguiente.
4. Una rama y una PR por ítem, con npm test y npm run build en verde. Ningún merge a main (salvo el paso 0).

Reglas duras: nada contra producción (siempre npm run dev:staging y --env=staging; prod solo lectura donde se pide); migraciones desde la 051, solo en staging y con válvula; no cambiar precios, planes, cupos ni el modelo por defecto de producción; datos ficticios; mails solo a direcciones de prueba; nunca imprimir secretos ni tocar .env*. Modelos: los topes de cada tanda (total USD 0,70), cada llamada anotada. A las 2 fallas o 2 horas en un ítem: [BLOQUEADO] y seguí. Si a AH le falta una clave, [BLOQUEADO] con la lista exacta y seguí. No pares a preguntar: ante la duda, lo más simple que falle cerrado, anotado en el informe. En cada pantalla tocada, el ux-ui responde las preguntas de UX de reglas-equipo.md.

Un informe por tanda en docs/informes/ y uno general docs/informes/cadena-ae-ah-2026-11-29.md con: el equipo de cada tanda, las PR, las migraciones nuevas con su comando para producción en orden, las variables para Vercel, el gasto en modelos, la cola de UX pendiente y los pasos manuales de Mauro. El avance va en el informe general: si existe, retomá desde donde quedó. Al cerrar AH, actualizá docs/roadmap.md y terminá.
```

**Qué vas a encontrar al final:** una PR contra `main` con las cinco tandas, las migraciones (051 en adelante) en orden, el mapa de funciones de la app, la medición de Claude por uso, y el informe general con tus pasos.
