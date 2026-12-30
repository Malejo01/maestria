Tanda **EQE6**: la decisión J11 de Mauro. Plan: `docs/tandas/tanda-eqe6-2026-12-29.md`.

## Qué cambia

- **Otro intento a un solo alumno**, desde el menú de su fila en «Quién hizo». Si la tarea ya cerró, con su propia fecha: la fila dice «Tiene hasta el …», se le puede recordar y se le puede quitar. «Cerrar tarea» cierra también para esa persona.
- **Aviso al alumno** cuando una tarea cambia de fecha o se vuelve a abrir, y cuando le dan otro intento.
- **«Ver como alumno» con un curso real**, desde el menú del curso. Se pueden abrir las tareas y no se guarda nada.

## Después del merge

Las corre Claude, con el deploy de producción ya terminado: la **089** y la **090**, primero en staging (`npx tsx scripts/run-migration-089.ts --env=staging` y `…-090.ts --env=staging`) y después en producción (sin `--env`). Sin ellas no se ofrece otro intento ni sale el aviso de cambio de fecha; el resto sigue igual.

## Verificación

- Suite completa: 21.145 en verde, 0 en rojo y 14 salteados, con la #602 y la #601 adentro (`86dae4db6`). `npm run build` y tipos bien.
- «Ver como alumno» en el navegador contra staging, a 390 y 1280, con axe en claro y oscuro.
- El SQL de la 089 y la 090, probado en tablas temporales de staging. **Otro intento y el aviso de cambio de fecha no se vieron en el navegador**: el caso 2 de `eqe6-la-docente-y-el-alumno` se saltea hasta que las migraciones corran en staging.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
