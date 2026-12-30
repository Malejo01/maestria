Tanda **EQE5**: las decisiones J6 a J10 de Mauro. Plan: `docs/tandas/tanda-eqe5-2026-12-29.md`.

## Qué cambia

- **Borrar la cuenta y volver no devuelve beneficios (J6).** Se conservan un año (O6), sin la persona, los códigos usados, si ya pagó y las materias personales que ocupan lugar en el tope de 5. La pantalla de borrar la cuenta lo avisa. Que se apliquen al volver lo conecta el equipo A (L48-9), después de este merge.
- **«No contar esta pregunta» (J10)** en una tarea ya rendida: sale de la nota de todos, la hayan respondido o no, y se puede volver a contar. Quien rinde después tampoco la suma y el alumno lo lee en sus resultados.
- **Cambios chicos (J10):**
  - La práctica extra que no llegó a pedir sus preguntas ya no gasta una del día.
  - «Sumarme con el código de otro profe».
  - Sin coma decimal en las materias de programación: «Python 3.12» se ve así. Falta en el banco de preguntas y en las respuestas numéricas.
  - «Hoy» nombra primero la tarea que cerró último.
  - Reabrir un curso cerrado se frena con el tope del plan, igual que crear uno.
- **Revancha de «Me preparo solo» (pedido del equipo A):** sale por la materia, cuenta en su cupo y usa su banco. Sin prácticas en el cupo no se ofrece.
- **Borradores, sin publicar:** la sección de borrar la cuenta de la política de privacidad (`docs/legal/borrar-la-cuenta-borrador.md`) y las Novedades de diciembre (`docs/novedades/lo-nuevo-de-diciembre-borrador.md`; publicarlas es la #604).

## Después del merge

Lo corre Claude, con el deploy de producción ya terminado:

1. **Migración 088**, staging: `npx tsx scripts/run-migration-088.ts --env=staging`
2. **Migración 088**, producción: `npx tsx scripts/run-migration-088.ts`
3. **Filas viejas de «A reforzar»** (`classroom-N`), primero en seco y después con `--aplicar`: `npx tsx scripts/corregir-a-reforzar-classroom.ts`, y lo mismo con `--env=production`. No borra nada. En staging hay 2; en producción todavía no se miró.

Sin la 088, borrar la cuenta sigue como hasta ahora.

## Verificación

- Suite completa: 21.073 en verde, 0 en rojo y 14 salteados, con la #602 y la #601 adentro (`9ee2703fa`). `npm run build` bien.
- «No contar» en el navegador contra staging (`eqe5-no-contar`): marcar, que rinda alguien después y deshacer, con tres alumnos.
- El SQL de la 088, probado en tablas temporales de staging. La migración no se corrió en ninguna base.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
