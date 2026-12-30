# EQJ: cuando algo falla, la app lo dice

- **La planilla del grupo y su CSV:** si no se pueden leer las notas, da error y ofrece reintentar. Antes salían sin notas y sin avisar.
- **«Correcciones» de un alumno en una tarea:** si falla la lectura, lo dice. Antes parecía que no había nada para mirar, y no quedaba registrado.
- **«Mis consejos»:** si falla la carga, ofrece «Reintentar». Antes decía «Todavía no tenés consejos».
- **Con lector de pantalla,** cinco pantallas que no cargaron ahora tienen título.
- **El fin del diagnóstico de «Me preparo solo»** dice que los temas están en «Ver mi plan». Texto en Borrador.

Sin migraciones ni variables. Plan: `docs/tandas/tanda-eqj-2026-12-30.md`.

## Verificación

- Suite completa: 21.217 en verde, 0 en rojo y 14 salteados. Tipos y build bien.
- Con la app local y una base inexistente: axe en 24 pantallas a 390 px, en claro y en oscuro, sin fallas A ni AA (corrido antes de los cambios de título y de EQJ4).
- Falta verlo en el navegador contra staging, que no tiene base desde el 30/12.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
