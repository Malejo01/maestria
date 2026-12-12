# LS363 · Imports y exports muertos

Método: un índice de tokens de todo el repo (`lib/`, `components/`, `hooks/`, `app/`, `scripts/`, `e2e/`, `tests/`, raíz) cuenta, para cada `export` de `lib/`, `components/` y `hooks/`, dónde aparece su nombre; y, para cada archivo de `lib/`, `components/`, `hooks/` y `app/` (menos los puntos de entrada de Next: page, layout, route, loading, error, not-found, global-error, opengraph/twitter-image, manifest, robots, sitemap, proxy), quién lo importa por `@/…` o por ruta relativa. Los imports sin uso los marca `eslint` (limpio en `lib components app hooks tests`).

## Borrado (sin importadores)

| Archivo | Por qué |
|---|---|
| `lib/errores-de-base.ts` y `lib/errores-de-base.test.ts` | LS335 lo creó y LS332 lo reemplazó por `lib/valvula-de-migracion.ts`; quedó un reexport sin uso |
| `components/ui/use-toast.ts` | Copia idéntica de `hooks/use-toast.ts` (ese sí se usa); nadie importaba esta. Está en `ui/` (vendored): si se vuelve a generar con shadcn, reaparece |

## Archivos enteros sin importador: se dejan

- `lib/question-migration.ts`: nadie lo importa en producción, pero `CLAUDE.md` lo nombra como compatibilidad con datos anteriores a la 013 («no lo limpies sin mirar»). Tiene test propio desde LS357.
- `lib/pregunta-alumno.ejemplos.ts`: solo lo importan 8 tests (es el conjunto de ejemplos de las respuestas al alumno). Vive en `lib/` pero es fixture de tests; moverlo a `tests/` sería otro cambio.
- `app/`: ningún archivo que no sea punto de entrada quedó sin importador.

## Exports sin ningún uso (ni propio, ni de tests)

Solo dos, ya decididos en LS323 y sin cambios:
- `normalizeLegacyQuestions` (`lib/question-migration.ts`): compatibilidad de datos viejos.
- `VOCABULARIO` (`lib/textos.ts`): el vocabulario oficial que documenta `CLAUDE.md`.

## Exports que solo usan los tests: se dejan

61 nombres. No son código muerto: los tests los fijan. Dos clases:

1. **Funciones para reiniciar el estado en los tests** (`olvidarLa054`, `olvidarLa055`…`olvidarLa070`, `olvidarLecturas`, `olvidarTopes`, `olvidarAvisosDeValvulas`, `reiniciarAvisosDeModelos`, `reiniciarAlmacenDeAvisos`, `resetDailySpendCache`, `olvidarLecturasDelBuscador`, `olvidarAvisosDeReporte`, `olvidarBancoDisponible`, `olvidarElCheckDeMails`, `olvidarLoLeidoDeSeguimiento`, `olvidarLaInstalacion`, `olvidarAvisoDeInvitados`, `olvidarLatidos`). Son costuras de test.
2. **Funciones puras con test que hoy no llama ninguna pantalla ni ruta**; se podrían borrar junto con su test, si Mauro confirma que ya no van:
   `separarDominados` (a-reforzar), `caracterEfectivo` y `validadoresDe` (areas), `pasoActual` (arranque-docente), `sumarDelBanco` (banco), `sePuedeAsignar` (borrador-docente), `ID_DE_ACCIONES` (como-hago), `esTipoDiagnostico` (diagnostico-intento), `notaSobreDiez`, `fraseDeTareas`, `fraseDePractica` (dos-poblaciones), `listaEnFrase` (elegir-alumnos), `SIN_FILTRO`, `queryDelFiltro`, `coincideConElFiltro` (embudo-filtro), `nombreRepetido` (etiqueta-materia), `NOMBRE_DEL_HITO`, `hitoDelEvento` (hitos), `pedidoPermitido` (ingreso-email), `puedeInvitar` (instituciones), `entraOtroParticular` (modalidad), `TIPOS_DE_MUESTRA`, `esNivelDeMuestra`, `preguntasDeMuestra` (muestra), `sumarOrigenes` (origen-del-tema), `contarEnVentana` (planes), `VERSION_DEL_CACHE` (pwa), `productionShare` (question-mix), `anotarIntentoEnLaRacha` (racha-server), `textoDeRacha` (racha), `despuesDeGenerar` (revisa-y-aproba), `RUTAS_PUBLICAS_DE_API` (rutas-publicas), `temasLargos` (separar-guardado), `countByDimension` (qa/report), `assertRubricComplete` (qa/rubric).
   Una parte de estas (p. ej. `anotarIntentoEnLaRacha`, `RUTAS_PUBLICAS_DE_API`) puede ser que se use por un mecanismo que el índice no ve (importación dinámica o texto en un script): no se borró nada de esta lista sin que lo decida una persona.

## Dudoso, para decidir

- ¿Se borran las funciones puras de la lista 2 con su test? Son ~35 símbolos; cada borrado toca un test.
- `export` innecesario: hay exports que solo se usan dentro de su propio archivo (el índice los cuenta con `propios` ≥ 2). No se tocaron; bajar el `export` no cambia nada en tiempo de ejecución.
- Lo que solo usan `scripts/` o `e2e/` cuenta como usado (el índice los incluye).
