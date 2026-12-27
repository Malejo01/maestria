# Borrador del cuerpo de la PR loop8/integracion → main

## loop8: EQB40 del equipo B, el admin del banco con el pozo a la vista, listo-para-el-piloto con el banco y los tests que vencían con la fecha

**Sin migraciones nuevas. Sin variables nuevas obligatorias.**

### Pasos para publicar, en orden

1. **Respaldo:** el de siempre, antes del merge ([docs/backups.md](../backups.md)). Esta PR no cambia el esquema.
2. **Variables:** no hace falta ninguna nueva.
   - Para armar el banco desde `/admin/programas/<programa>` siguen haciendo falta `MAESTRIA_BANCO_DEL_PROGRAMA=1` y `MAESTRIA_BANCO_TOPE_USD_POR_LOTE`, que ya están en Production.
   - Desde esta PR, «Armar banco» no arranca si el lote no entra en lo que queda del pozo de 24 h (`AI_DAILY_BUDGET_USD`, 15 por defecto): explica por qué y no ofrece confirmar. Si el tope del lote es mayor que el pozo, hay que subir `AI_DAILY_BUDGET_USD` o bajar el tope del lote.
3. **Merge** y esperar el deploy READY.
4. **Comprobar** (solo lectura):
   - `npx tsx scripts/qa/listo-para-el-piloto.ts`: tiene que dar LISTO en las 080–083 y decir en cuántos programas publicados está armado el banco;
   - en `/admin/programas/<programa>`, cada unidad muestra su «Último lote».

### Qué entra

| Ítem | Qué cambia |
|---|---|
| EQB40.1–40.3 (equipo B) | La marca de nota parcial en la hoja impresa, la ficha, «Mis alumnos» y el informe a la familia; «N de M» de Hoy; el buscador encuentra «paso a paso»; al alumno quitado se le dice que hable con su docente |
| L8-0a | «Mi progreso» cuenta las tareas que todavía no tienen nada corregido y lo dice |
| L8-3 | `listo-para-el-piloto` cuenta docentes sin duplicar, mira las migraciones 080–083 y cuántos programas tienen banco |
| L8-4 | Dos tests que vencían por la fecha (el borrador del TP el 27/12 y la tarjeta de tarea en 2027) fijan la hora |
| L9-0 | La limpieza de staging protege también los datos `eqc-` |
| L9-1 | El admin del banco muestra el último lote de cada unidad. Uno colgado más de 15 min se lee como fallido, con su gasto real tomado de `ai_usage_log` |
| L9-2 | «Armar banco» no arranca sin margen en el pozo de 24 h. Si el pedido se corta, dice que *puede* haber gastado |
| L9-3 / L9-3a | e2e sin IA del admin del banco y de P3-18. Al reactivar la última pregunta retirada de un tema, el foco ya no se pierde |
| L10-1 / L10-2 / L10-3 | Las notas del equipo B: la práctica extra que no se pudo armar sin gastar IA libera su reserva; «Sumarme» con una cuenta que quedó como alumna dice cómo seguir; las anclas de «Me preparo solo» no tocan el historial |
| L9-5 | Test de paridad entre el banco y la invitada (marca la diferencia de grado, para decidir) y una guardia del largo del prompt |

### Verificación local (las ramas de integración no tienen CI)

- **Suite completa** sobre `loop8/pre` (`7e0ad43f`, con L10): 17170 en verde y ninguno en rojo. `tsc` 0 y build en verde.
- **Regresión e2e sin IA A+B** (L8-1, [informe](../calidad/l8-1-regresion-a-mas-b-2026-12-26.md)): 175 archivos y ninguna falla de app. 15 specs que habían quedado viejos con los cambios de B, al día. `com4d` y `com5`, con sus variables: 15 de 15.
- **e2e de L9-3:** el banco del admin y P3-18 dan 16 de 16 dos veces. El caso sin margen da 2 de 2.
- **L9-4 (medición, sin cambios en la app):** la materia de la invitada del portal a 390 sigue arriba del umbral de TBT. El intento L9-4a no bajó el TBT en el A/B y no entra ([informe](../calidad/l9-4-materia-de-la-invitada-2026-12-26.md)).

### Para Mauro

- **C324, la reserva de la práctica extra:** se libera solo si no se gastó IA. Si ya se gastó, cuenta igual. Para revisar.
- **El primer «Armar banco» en producción:** el camino nuevo (último lote, sin margen) no se probó con IA real. Conviene mirar la línea «Último lote» después del primer lote.

- **Grado del banco contra el de la invitada (L9-5):** el banco genera con «Superior (2)» y la invitada practica con el grado vacío. Recomiendo la opción a del informe.
- **Textos en Borrador, para aprobar:**
  - `NOTA_PARCIAL.sinNota`;
  - los de `BANCO_DEL_PROGRAMA` marcados «Borrador (L9)»: último lote, sin margen y sin saber.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
