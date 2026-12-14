# LS336 · Pantallas que fallan en silencio (11/12/2026)

Se revisaron los componentes de cliente que llaman a `fetch` o `pedirJson` (119 archivos) buscando: `catch` vacío, solo `console`, una carga que no termina, un botón que queda apagado o una respuesta que no se mira. La mayoría ya avisa bien (toast, `role="alert"`, reintento). Lo que sigue son los casos que no.

## Arreglados (cada uno con su test, rojo antes y verde después)

| # | Quién | Dónde | Qué pasaba | Ahora |
|---|---|---|---|---|
| 1 | Alumno | `components/weak-points-section.tsx` («Errores que se repiten», entrenar o practicar todo) | Si la IA no armaba la práctica, volvía al panel sin decir nada: el botón parecía no andar | El diálogo de la materia queda (o se reabre) con un aviso `role="alert"`; el botón sigue usable |
| 2 | Alumno | `components/results-screen.tsx` («Me preparo solo»: guardar el resultado en el plan) | El `fetch` con `.catch(() => {})` tragaba el error y un 4xx/5xx ni se miraba: el plan quedaba sin el resultado y nadie se enteraba | Aviso `role="alert"` junto al estado del guardado, con «Reintentar ahora» que lo manda de nuevo |
| 3 | Docente | `components/docente/materia-de-ejemplo.tsx` (borrar el ejemplo) | Si el servidor fallaba, la confirmación se cerraba como si se hubiera borrado | La confirmación sigue abierta con aviso `role="alert"`; el botón vuelve a quedar usable |
| 4 | Docente | `components/docente/traer-de-examen-viejo.tsx` | Si la lista de materias no cargaba, el selector quedaba vacío y el texto decía «Primero armá una materia» (falso) | Aviso `role="alert"` de que no cargaron; ya no dice «armá una materia» |
| 5 | Docente | `components/docente/importar-de-moodle.tsx` | Mismo caso: selector vacío sin explicación | Mismo aviso |

Tests nuevos: `components/weak-points-section.test.tsx` (2), `components/results-screen-autodidacta-falla.test.tsx` (2), `components/docente/materia-de-ejemplo.fallas.test.tsx` (1), `components/docente/materias-que-no-cargan.test.tsx` (2).

## Textos nuevos en `lib/textos.ts` (para que Mauro los apruebe)

- `ERRORES_QUE_SE_REPITEN.noSePudoArmar`: «No pudimos armar la práctica. Probá de nuevo en un rato.»
- `GUARDADO_DEL_RESULTADO.noSeGuardoElAvance`: «No pudimos guardar tu avance en la materia.» (el botón reusa `reintentar`: «Reintentar ahora»)
- `MATERIA_DE_EJEMPLO.noSeBorro`: «No se pudo borrar el ejemplo. Probá de nuevo.»
- `EXAMEN_VIEJO.noCargoMaterias` e `IMPORTAR_MOODLE.noCargoMaterias`: «No pudimos cargar tus materias. Recargá la página y probá de nuevo.»

## Encontrados y no tocados (decorativos o ya cubiertos)

- Etiqueta suelta de apuntes: `quiz-engine.tsx` y `results-screen.tsx` guardan el «apunte» del error con `console.warn` si falla. Es un complemento, no lo que el alumno pidió.
- `components/caparazon/menu-usuario.tsx` (insignia de plan, contador de reportes de admin), `sincroniza-contexto.tsx`, `sesion-al-dia.tsx`, `aviso-de-reporte.tsx`, `sistema/campanita.tsx` (marcar como visto), `alumno/repasar-hoy.tsx`, `practicar-cliente.tsx` (si el autodidacta está disponible): lecturas o marcas que, si fallan, simplemente no se muestran.
- `history/historial-cliente.tsx`: el detalle de un intento que no carga solo hace `console.error`, pero la pantalla ya muestra «sin detalles»; falta un reintento explícito (mejora, no silencio).
- `docente/aviso-de-prueba.tsx`: ignora el fallo del POST a propósito (el comentario lo explica).
- `docente/grupo/practica-de-invitados.tsx`: si falla la lectura, esconde el interruptor (diseñado como válvula); la docente no ve por qué no está.
- `admin/*` (`codigos`, `editor-de-programa`): fuera de este ítem (los toca otro equipo).
- No se tocó ningún cupo, tope ni lógica de servidor.

## LS336b · Los dos casos que quedaban (reintentos)

- `app/(app)/history/historial-cliente.tsx` + `components/alumno/progreso/detalle-del-intento.tsx`: si el detalle de un intento no carga, aviso `role="alert"` con «Reintentar ahora», que lo vuelve a pedir (antes: solo «sin detalles» y `console.error`).
- `components/docente/grupo/practica-de-invitados.tsx`: si falla la lectura, en vez de esconder el interruptor se muestra el título, el aviso `role="alert"` y «Reintentar ahora». «No disponible» (sin la migración 055) sigue sin dibujar nada: es otra cosa.
- Texto nuevo para aprobar: `PRACTICA_SIN_CUENTA.docente.noSePudoLeer`: «No pudimos leer si los invitados pueden practicar en este grupo.» (el botón reusa `GUARDADO_DEL_RESULTADO.reintentar`).
- Tests: uno en `historial-cliente.test.tsx` y uno que reemplaza al viejo «si la lectura falla tampoco dibuja nada» en `practica-de-invitados.test.tsx`.
