# LS338 · El foco que se pierde tras un error (el patrón de LS333b)

**El bug (LS333b, `app/(publica)/preparar/empezar-con-el-programa.tsx`):** tras un error del servidor el foco volvía al campo con `requestAnimationFrame(() => ref.current?.focus())`, pero el campo seguía `disabled={enviando}` porque `setEnviando(false)` (después de un `await`) todavía no se había renderizado. Si el cuadro corría antes del render, el foco se perdía.

## Qué se buscó

Los 40 archivos de `app/` y `components/` que llaman a `.focus()`. Tres criterios: (1) foco diferido (`requestAnimationFrame`, `setTimeout`, `queueMicrotask`); (2) foco cerca de un `await`/`.then`/`.finally` en la misma función; (3) foco sobre un elemento que se deshabilita o se monta según un estado.

## Resultado: no hay otro caso real

- **Foco diferido (5 sitios).** Solo `empezar-con-el-programa.tsx` (el de LS333b, arreglado en esa rama) lo hace después de un `await` sobre un campo deshabilitado. Los otros cuatro son seguros por una razón concreta:
  - `components/admin/editor-de-programa.tsx`: se pide desde manejadores de clic (mover o borrar). Dentro de un manejador de evento React vacía las actualizaciones antes del cuadro.
  - `components/docente/agregar-alumno.tsx`: tras validar en el envío y antes de `enviando`; los campos no se deshabilitan mientras se envía (solo el botón).
  - `components/docente/calendario-de-examenes.tsx`: tras una tecla en la grilla; la celda destino siempre está habilitada.
  - `components/entrada/ingreso-con-email.tsx`: `setTimeout(...)` tras un `await`, pero el campo del código no tiene `disabled` (solo el botón, con `ocupado`).
- **Foco cerca de un `await`:** los demás (`compartir-con-profe`, `encuesta`, `trabajo-practico`, `temas-de-tu-profe`, `bienvenida`) enfocan desde un `useEffect` que depende del estado, que es la forma correcta: corre después del render.
- **Foco directo tras validar** (`autodidacta/page.tsx` `avisarFecha`, `link-de-grupo`, `editor-preparacion`): el campo enfocado no está deshabilitado en ningún momento.

No cambié ningún componente, así que no hay tests por caso.

## La guardia

`tests/foco-diferido.test.ts` lista cada foco diferido de `app/` y `components/`. Uno nuevo falla hasta que se lo revisa (o, mejor, se usa un contador de «pedir foco» y un `useEffect`); uno que desaparece obliga a sacarlo de la lista. Tiene autotest del detector (el patrón de /preparar, sus variantes, el foco directo, los comentarios). El archivo de /preparar se acepta con o sin el foco diferido hasta que LS333b entre a `loop4`; después se puede sacar de `ARREGLADOS_EN_LS333B`.
