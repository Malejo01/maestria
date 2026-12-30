# EQI: los resultados, sin nada tapado

- **«Me preparo solo» y el portal del instituto:** abajo queda fija solo la vuelta a la materia. Antes la barra medía unos 200 px y tapaba «Lo que conviene ahora».
- **Con el teclado,** lo que toma el foco ya no queda debajo de esa barra.
- **«Explicame el error»** desde «Mi progreso» manda la materia: la IA explicaba como si fuera «General».
- **El fin del diagnóstico** no promete temas firmes si no quedó ninguno.
- **La ficha del alumno** dice «Pocos datos», y no «Sin datos», si ya respondió algo.

Sin migraciones ni variables. Plan: `docs/tandas/tanda-eqi-2026-12-30.md`.

## Verificación

- Suite completa: 21.209 en verde, 0 en rojo y 14 salteados. Tipos y build bien.
- En el navegador contra staging, a 390 y 1280 px: 6 de 6 (`eqi3`, `eqh1`, `eqh2`). La barra mide menos de 100 px y nada enfocado queda debajo. El portal del instituto se probó solo con tests unitarios.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
