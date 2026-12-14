# LS377 · Qué pasa al volver atrás con el navegador

Se revisaron los cuatro pasos pedidos y todos los `router.push` / `window.location.assign` que siguen a una creación o a un pago.
Regla aplicada: si la pantalla de partida ya cumplió su función (creó algo, entró a un grupo), el destino se abre con `replace`
y, donde no se puede, se destraba el estado que el navegador devuelve en el caché al volver (bfcache).

## Casos

| Paso | Qué pasaba | Qué se hizo | Test |
| --- | --- | --- | --- |
| Pregunta ya respondida en un cuestionario | Sin problema: las preguntas no son entradas del historial (la pregunta actual vive en el estado del cuestionario) y `quiz-engine` ignora una segunda respuesta (`answerState.submitted`). «Atrás» sale del cuestionario. | Nada. | Los de `quiz-engine` ya existentes. |
| Resultados ya mandados, se sale sin cerrarlos y se vuelve | **Real.** El id del intento se generaba al montar `ResultsScreen`: al volver, con el cuestionario terminado todavía en el estado, la pantalla se montaba de nuevo, generaba otro id y mandaba el resultado otra vez (un segundo intento). | El id es uno por corrida (`idDelIntentoDeLaCorrida(startedAt)` en `lib/guardado-pendiente.ts`) y, si la cola ya conoce ese id, no se vuelve a encolar. | `components/results-screen-volver-atras.test.tsx`, `lib/guardado-pendiente.corrida.test.ts` |
| Volver del pago | **Real.** Los botones de pagar y de activar el pase llaman a `window.location.assign` y dejan `pagando` / `activando` en `true`. Al volver atrás desde Mercado Pago el navegador devuelve la página así: botón apagado para siempre. | Hook nuevo `hooks/use-al-volver-del-cache.ts` (escucha `pageshow` con `persisted`), usado en `ResumenDePago` y `PaseConCodigo`. El canje es idempotente en el servidor (`canjearPase`), no hizo falta tocarlo. | `resumen-de-pago.test.tsx`, `pase-con-codigo.test.tsx`, `use-al-volver-del-cache.test.tsx` |
| Formulario de alta de la materia («Me preparo solo», `/preparar`) | **Real.** `router.push` dejaba el formulario en el historial: «atrás» volvía a un formulario listo para crear otra materia. | `router.replace`. | `app/(publica)/preparar/page.br2.test.tsx` (tres casos pasaron de `push` a `replace`) |
| Formulario de alta de la materia (`/autodidacta`) | **Real.** `window.location.assign` a la materia creada; con «atrás» el navegador devuelve el formulario lleno y con «creando». | Se recuerda que ya creó y, si la página vuelve del caché, se recarga: lista al día y formulario vacío. Con `replace` se perdería la lista del historial. | `app/(app)/autodidacta/page.test.tsx` |
| Alta de un grupo (docente) | **Real.** Después del `push` al grupo, el diálogo quedaba abierto, con el nombre y con «creando»: al volver (estado conservado), un formulario listo para crear otro grupo igual. | Tras el `push` se cierra el diálogo, se borra el nombre y se destraba el botón. No se usa `replace`: la lista de grupos tiene que quedar en el historial. | `components/docente/grupo/crear-grupo.test.tsx` |
| Materia de ejemplo (docente) | Sin problema: cierra el diálogo y, con el ejemplo creado, el botón desaparece. | Nada. | |
| `/aula/<código>` ya unido | **Real.** Al entrar, `router.push('/aulas')`: «atrás» devolvía la pantalla de entrar. El servidor es idempotente (`ON CONFLICT (classroom_id, user_id) DO UPDATE`), así que no duplicaba, pero la persona veía de nuevo el botón de entrar al grupo. | `router.replace('/aulas')`. | `components/entrada/link-de-grupo.test.tsx` |

## Cómo se comprobó

Cada test nuevo se vio en rojo quitando el arreglo (id por pantalla, `push`, diálogo sin cerrar, hook vacío) y en verde con él.

## Lo que no se tocó

- `campo-codigo.tsx` hace `router.push('/aula/<código>')` desde el inicio: es una navegación común, «atrás» vuelve al inicio, y está bien.
- Los demás `router.push` (buscador, recorrido, tarjetas, menús) son navegación, no un paso que se completa.
- `entrar-con-google.tsx` ya destrababa con `pageshow`; no se migró al hook para no tocar algo que anda.
- Textos nuevos: ninguno.
