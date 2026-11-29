# MaestrIA · Cola de tandas después de AH (29/11)

**En curso:** cadena AE → AD → AF → AG (+ AG8, issue #22) → AH, con equipo (lead + programador, qa y ux-ui).

**En cola, en este orden:**
| Tanda | Qué | Por qué en ese lugar | Gasto |
|---|---|---|---|
| **AI** · activación por email | Bienvenida en 3 mails, «tu alumno practicó», aviso de los lunes por mail, preferencias y baja, medición. Apagado por defecto (`MAESTRIA_MAILS_ACTIVOS=0`) | Usa Resend recién conectado; ataca la activación que pide el análisis Founder | USD 0 |
| **AJ** · calidad con el evaluador de Claude | `run-agents.ts` con las 5 personas, arreglar los 3 problemas más repetidos, revisar que las pistas no regalen la respuesta | Usa el crédito promocional de Anthropic **antes de que venza el 4/12** | hasta USD 15 en Claude (crédito promocional) + 0,50 Gemini |
| **AK** · evaluación y práctica separadas | El diseño del 24/08: práctica dentro del grupo, Tareas y Practicar separados para el alumno, reportes sin mezclar | La prioridad de producto que queda después de la UX | hasta USD 0,30 |
| **AL** · salud de la app | Errores reales de producción, accesibilidad en todas las rutas, rendimiento en celular, prueba de humo en el CI, deuda, y el roadmap ordenado para la próxima cadena | Cierre antes de crecer | USD 0 |

## Mensaje para pegar en la sesión de los agentes (ya)
```
Cola nueva para cuando cierres AH: seguí sin parar con AI → AJ → AK → AL. Los encargos están en docs/tandas/tanda-ai-2026-11-30.md, tanda-aj-2026-11-30.md, tanda-ak-2026-11-30.md y tanda-al-2026-11-30.md (sin commitear: commitealos en la primera rama de cada tanda, solo ese archivo). Mismas reglas y mecánica de equipo (docs/tandas/reglas-equipo.md): un equipo nuevo de 3 teammates por tanda, base = la integración de la tanda anterior, una rama y una PR por ítem, ningún merge a main. Topes de modelos: AI USD 0 · AJ hasta USD 15 en Claude + USD 0,50 en Gemini · AK USD 0,30 · AL USD 0. Mails solo a direcciones de prueba. El informe general pasa a ser docs/informes/cadena-ae-al-2026-11-29.md (renombrá el actual y seguí ahí), y la PR final de integración junta AE a AL. Confirmame que leíste la cola y seguí con lo que estás haciendo.
```
Al pegarlo aprobás hasta **USD 15 en Claude** (sale del crédito promocional de USD 86 que vence el 4/12; no hay tarjeta cargada, así que no puede gastar de más) y **USD 0,80 en Gemini** para la cola.
