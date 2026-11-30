# MaestrIA · Reglas del equipo de agentes

Valen para todas las tandas que corren con **equipo de agentes** (agent teams de Claude Code). Además valen `CLAUDE.md` y la tanda en curso.

## Quién es quién
| Rol | Definición | Qué hace |
|---|---|---|
| **lead** | la sesión principal | Reparte ítems, levanta `npm run dev:staging`, corre migraciones en staging, **commitea y abre las PR**, arma las ramas de integración y escribe los informes. |
| **programador** | `.claude/agents/programador.md` | Implementa un ítem por vez, solo en los archivos que le asigna el lead. |
| **qa** | `.claude/agents/qa.md` | Tests y specs del ítem, con datos ficticios. |
| **ux-ui** | `.claude/agents/ux-ui.md` | Recorre cada pantalla tocada en 390 y 1280 px como una persona nueva y devuelve la lista priorizada. No implementa. |
| **revisor** | `.claude/agents/revisor.md` | Subagente del lead: revisa el diff antes de cada PR. Solo lectura. |

Cada tanda arranca con un equipo de **3 teammates: programador, qa y ux-ui**. Si un ítem es grande, el lead puede sumar un segundo programador con archivos que no se pisen.

## Cómo corre un ítem
1. El lead le pasa al **programador** el ítem con: archivos permitidos, aceptación y comando de verificación.
2. En paralelo, **qa** escribe los tests de la aceptación.
3. Con el ítem en verde, **ux-ui** lo recorre en el navegador (capturas en `docs/capturas/<tanda>/<ítem>/`). Lo que marque como bloqueante se arregla en el mismo ítem; el resto va al informe como pendiente.
4. El lead corre el **revisor** sobre el diff, corrige lo bloqueante, commitea en la rama del ítem (`tanda-<x>/<id>-<slug>`), corre `npm test` y `npm run build`, y abre la PR.
5. Un ítem por vez por teammate. Al terminar, el teammate informa y espera el siguiente.

## Lo que ningún teammate hace
- Git que escriba (`add`, `commit`, `checkout`, `switch`, `stash`, `reset`, `push`): solo el lead.
- Tocar `.env*`, `.claude/**`, `CLAUDE.md`, `vercel.json` o `package-lock.json` sin pedido del lead. Instalar dependencias.
- Algo contra producción (Neon de producción, Vercel de producción, Mercado Pago real, envío de mails a gente real).
- Imprimir o copiar secretos. Usar datos reales de alumnos o docentes (tampoco en capturas).
- Gastar en modelos fuera del tope de la tanda.

## UX/UI en todas las tandas
Cada ítem que toque una pantalla responde, en el informe del ux-ui:
- ¿Una profe que entra por primera vez **encuentra** esta función sin que se la expliquen? ¿Desde dónde y en cuántos clics?
- ¿El texto dice qué pasa y qué hacer después?
- ¿Cómo se ve vacío, con error, sin plan y en el celular?
- Foco con teclado, contraste AA, `prefers-reduced-motion`.

## Informe del ítem
Archivos · qué se hizo · tests · capturas · lo que dijo ux-ui · decisiones · para Mauro (migraciones, variables) · no cumplido.
