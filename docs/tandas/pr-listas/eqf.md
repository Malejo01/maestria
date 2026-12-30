# EQF: accesibilidad y peso del alumno, y pedidos de A

- **Lo enfocado ya no queda tapado (EQF1, EQF3, EQF4).** Con Tab o Shift+Tab, en pantallas bajas, el foco quedaba detrás de «Verificar», del encabezado o de «Guardar cambios» en Revisar.
- **«Mis tareas» baja menos JavaScript (EQF2).** Traía el corrector de fracciones y fórmulas por una constante. Una guardia evita que vuelva.
- **«Probarlo yo» (EQF5):** al terminar, repite las mismas preguntas sin IA y no guarda un intento a nombre de la docente.
- **El link del curso (EQF5):** su docente lee que es suyo y va al curso. Con el curso cerrado, dice qué hacer.
- **El alumno que llega por primera vez (EQF7):** probar sin cuenta ya no lleva al ingreso de docentes, «Armar mi plan» no pide un código, volver desde otro navegador dice qué hacer y el resultado nombra el tema que costó.

Sin migraciones ni variables. Plan y resultados: `docs/tandas/tanda-eqf-2026-12-30.md`.

## Verificación

- Suite completa (`eacfec769`): 21.186 bien, 2 en rojo y 14 salteados. Los dos rojos eran guardias desactualizadas por esta tanda (un texto de «Probar» y dos funciones que cambiaron de archivo); corregidas, pasan solas. Tipos y build bien.
- «Mis tareas»: de 504 a 495 KB de JavaScript comprimido.
- En el navegador contra staging: `eqf1-lo-que-axe-no-mira`, `eqf4-lo-que-axe-no-mira-docente`, `ls70-teclado`, `ls73-teclado-docente`, `eqf5-la-docente-prueba-y-abre-su-link`, `eqf7-el-alumno-que-llega` y `eqc3-accesibilidad-alumno`.

🤖 Generated with [Claude Code](https://claude.com/claude-code)
