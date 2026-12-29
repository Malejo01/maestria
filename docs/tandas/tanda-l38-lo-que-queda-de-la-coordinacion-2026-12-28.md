# Tanda L38 · Lo que queda de la coordinación (28/12)

**De dónde sale:** de lo que vieron qa y el revisor en L37.
- **Sin migraciones ni IA.**
- **Textos:** en Borrador L38.

## Decisiones del consejo

### C521 · Cambiar el nivel de un programa avisa antes de cerrar sus cursos
**El problema:** hoy, guardar un programa publicado con un nivel distinto de Superior cierra para siempre sus cursos del instituto, y no avisa. Lo hace `cerrarCursosDeLosProgramas`, por la condición `p.nivel = 'Superior'`.

**El cambio:** en el editor del admin, si el programa está publicado, el nivel deja de ser Superior y hay cursos abiertos (la cuenta de C509), «Guardar» pide confirmar con este texto:

> «Los N cursos del instituto armados sobre este programa se cierran para siempre: sus alumnos salen y dejan de compartir. Volver a Superior no los reabre.»

**Si la cuenta falla:** el aviso sale sin número, como en C519.

**Lo que no cambia:** sin cursos abiertos, o si el nivel no cambia, se guarda como hoy.

### C522 · El Hoy de quien coordina y no da clases no le habla de alumnos propios
**El cambio:** en el caso de C512, «Esta semana» no se dibuja vacía con «tu primer alumno».

**Si ya hay datos:** se muestra como hoy.

**Lo que no se toca:** la barra («Cursos» y «+ Curso» como secundario, por L36-a), porque es el vocabulario de la modalidad, de la decisión 050.

## Ítems

### L38-a · C521
- **Archivos:**
  - `components/admin/editor-de-programa.tsx` y su test;
  - `app/admin/programas/[clave]/page.tsx`, para pasar la cuenta, que ya se lee;
  - `lib/textos.ts`.
- **Aceptación:**
  - con el programa publicado, nivel Superior a Secundario y N > 0, se pide confirmar, y al cancelar no se guarda;
  - con N = 0, o sin cambio de nivel, no se pide confirmar;
  - con la cuenta en `null`, el texto sale sin número.
- **Verificación:** `npx vitest run components/admin app/admin tests --maxWorkers=2`, `tsc` y eslint.

### L38-b · C522
- **Archivos:** `components/docente/panel-del-docente.tsx` (o el componente de «Esta semana»), sus tests y `lib/textos.ts`, si hace falta.
- **Aceptación:** con coordinación, `materiasDelDocente === 0` y «Esta semana» sin alumnos, no aparece «tu primer alumno». Con datos se muestra.
- **Verificación:** `npx vitest run components/docente tests --maxWorkers=2`, `tsc` y eslint.

## Para revisar, sin cambios
- `/teacher/institucion/cursos` responde HTTP 200 con la pantalla de «no encontrado». Es por el `loading.tsx` del segmento, que hace streaming. La pantalla es privada, así que no afecta a buscadores.
- El motivo de cierre que se recuerda («lo cerraste vos», «te quitaron del instituto») necesita una columna, es decir, una migración.
