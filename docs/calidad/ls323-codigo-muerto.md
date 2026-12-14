# LS323 · Código muerto en lib/

Método: se listaron los export de lib/**/*.ts (sin tests) y se buscó cada nombre como palabra en app/, components/, hooks/, lib/, scripts/, e2e/, tests/, proxy.ts y la raíz (también dentro de strings, import() dinámicos y re-exports). Total de exports: 3.423.

- **(a) muerto de verdad:** el nombre no aparece en ningún otro archivo ni lo usa su propio archivo.
- **(b) solo lo usa su test.**
- **(c) dudoso.**
- **Uso interno:** nadie lo importa, pero su propio archivo lo usa (819 exports). Sacar el export es otra tarea, no es código muerto: no se tocó.

## Borrados

| Export | Clase | Motivo |
|---|---|---|
| `lib/question-mix.ts` · `isProductionType` | (a) | sin ningún uso; sacarla dejó sin uso PRODUCTION_SET (también se borró) |
| `lib/subject-appearance.ts` · `SUBJECT_COLOR_CLASS` | (a) | sin ningún uso; arrastró UN_SOLO_AZUL, SubjectColorClasses y SUBJECT_COLOR_OPTIONS (también borrados; el tipo SubjectColorName se conserva) |
| `lib/topes-por-plan.ts` · `GRUPOS_DE_PLAN` | (a) | sin ningún uso |
| `lib/trabajo-practico.ts` · `ResultadoDelTP` | (a) | interfaz sin ningún uso |
| `lib/qa/personas.ts` · `QUESTIONS_PER_PERSONA` | (a) | sin ningún uso (la herramienta de QA no la lee) |
| `lib/qa/report.ts` · `affectedDimensions` | (a) | sin ningún uso ni test |
| `lib/qa/rubric.ts` · `SEVERITIES` | (a) | sin ningún uso |
| `lib/qa/rubric.ts` · `evidenceBasisFor` | (a) | sin ningún uso ni test |
| `lib/qa/rubric.ts` · `Evaluation` | (a) | tipo sin ningún uso (queda evaluationSchema) |
| `lib/planes.ts` · `puedeQuitarAlumno` | (b) | función identidad; su test se sacó |
| `lib/stable-json.ts` · `sameJsonValue` | (b) | envoltorio de una línea sobre stableStringify; el test lo define local |

## Se dejaron (c)

| Export | Por qué |
|---|---|
| `lib/question-migration.ts` · `normalizeLegacyQuestions` | compatibilidad de datos anteriores a la 013 (CLAUDE.md: no limpiar sin mirar); sin uso hoy, pero es el punto de entrada para arreglar datos viejos |
| `lib/textos.ts` · `VOCABULARIO` | documenta el vocabulario (temario, grupo, tarea) que citan CLAUDE.md y el roadmap; el roadmap (LS85d) pide no tocarlo |

## (b) Solo los usa su test, y se dejaron

### Ganchos de prueba (olvidar*, reiniciar*, resetDaily*)

Existen para que los tests reinicien un caché del módulo: son parte del diseño de prueba, no código muerto.

| Export | Tests |
|---|---|
| `lib/ai-guard.ts` · `resetDailySpendCache` | 1 |
| `lib/avisos-ay-server.ts` · `olvidarLoLeidoDeSeguimiento` | 1 |
| `lib/banco-guardadas-server.ts` · `olvidarLa061` | 2 |
| `lib/borrador-docente-server.ts` · `olvidarLa058` | 6 |
| `lib/en-vivo-server.ts` · `olvidarLa060` | 1 |
| `lib/en-vivo-server.ts` · `olvidarLatidos` | 1 |
| `lib/hitos-server.ts` · `olvidarLa064` | 1 |
| `lib/instituciones-server.ts` · `olvidarLa066` | 3 |
| `lib/materia-personal-server.ts` · `olvidarLa068` | 1 |
| `lib/modelos-ia.ts` · `reiniciarAvisosDeModelos` | 4 |
| `lib/pedir-json.ts` · `olvidarLecturas` | 17 |
| `lib/practica-invitado-server.ts` · `olvidarLa055` | 1 |
| `lib/practica-temas-server.ts` · `olvidarLa056` | 1 |
| `lib/reparto-practica-server.ts` · `olvidarLa053` | 1 |
| `lib/respuestas-reveladas-server.ts` · `olvidarLa057` | 2 |
| `lib/respuestas-reveladas-server.ts` · `olvidarLa070` | 1 |
| `lib/sesion-vencida.ts` · `olvidarLaInstalacion` | 3 |
| `lib/tope-de-escrituras.ts` · `olvidarTopes` | 1 |
| `lib/use-banco-disponible.ts` · `olvidarBancoDisponible` | 2 |
| `lib/avisos/almacen.ts` · `reiniciarAlmacenDeAvisos` | 1 |
| `lib/email/preferencias-server.ts` · `olvidarLa054` | 2 |
| `lib/email/tipos-server.ts` · `olvidarElCheckDeMails` | 1 |

### Reglas y helpers con test propio

Cada uno es una regla pequeña (permiso, formato, filtro) cuyo test es su especificación; borrarlos sacaría la regla documentada. Se dejan para decidir con quien conozca el producto.

| Export | Test |
|---|---|
| `lib/a-reforzar.ts` · `separarDominados` | `lib/a-reforzar.test.ts` |
| `lib/areas.ts` · `caracterEfectivo` | `lib/areas.test.ts` |
| `lib/areas.ts` · `validadoresDe` | `lib/areas.test.ts` |
| `lib/arranque-docente.ts` · `pasoActual` | `e2e/ls56-docente.spec.ts`, `lib/arranque-docente.test.ts` |
| `lib/banco.ts` · `sumarDelBanco` | `lib/banco-guardadas.test.ts`, `lib/banco.test.ts` |
| `lib/borrador-docente.ts` · `sePuedeAsignar` | `lib/borrador-docente.test.ts` |
| `lib/como-hago.ts` · `ID_DE_ACCIONES` | `scripts/qa/medir-como-hago.test.ts` |
| `lib/diagnostico-intento.ts` · `esTipoDiagnostico` | `lib/diagnostico-intento.test.ts` |
| `lib/dos-poblaciones.ts` · `notaSobreDiez` | `lib/dos-poblaciones.test.ts` |
| `lib/dos-poblaciones.ts` · `fraseDeTareas` | `lib/dos-poblaciones.test.ts` |
| `lib/dos-poblaciones.ts` · `fraseDePractica` | `lib/dos-poblaciones.test.ts` |
| `lib/elegir-alumnos.ts` · `listaEnFrase` | `lib/elegir-alumnos.test.ts` |
| `lib/embudo-filtro.ts` · `SIN_FILTRO` | `lib/bf3-utm.test.ts` |
| `lib/embudo-filtro.ts` · `queryDelFiltro` | `lib/bf3-utm.test.ts` |
| `lib/embudo-filtro.ts` · `coincideConElFiltro` | `lib/bf3-utm.test.ts` |
| `lib/etiqueta-materia.ts` · `nombreRepetido` | `lib/etiqueta-materia.test.ts` |
| `lib/hitos.ts` · `NOMBRE_DEL_HITO` | `lib/hitos.test.ts` |
| `lib/hitos.ts` · `hitoDelEvento` | `lib/hitos.test.ts` |
| `lib/ingreso-email.ts` · `pedidoPermitido` | `lib/ingreso-email.qa.test.ts`, `lib/ingreso-email.test.ts` |
| `lib/instituciones.ts` · `puedeInvitar` | `lib/instituciones.test.ts` |
| `lib/modalidad.ts` · `entraOtroParticular` | `lib/modalidad.test.ts` |
| `lib/muestra.ts` · `TIPOS_DE_MUESTRA` | `lib/muestra.test.ts` |
| `lib/muestra.ts` · `esNivelDeMuestra` | `lib/muestra.test.ts` |
| `lib/muestra.ts` · `preguntasDeMuestra` | `lib/muestra.test.ts`, `tests/muestra-cuentas.test.ts` |
| `lib/origen-del-tema.ts` · `sumarOrigenes` | `lib/origen-del-tema.test.ts` |
| `lib/planes.ts` · `contarEnVentana` | `lib/planes.test.ts` |
| `lib/pwa.ts` · `VERSION_DEL_CACHE` | `lib/pwa.test.ts` |
| `lib/question-mix.ts` · `productionShare` | `lib/question-mix.test.ts`, `scripts/data/curriculum-superior-sistemas.test.ts` |
| `lib/racha-server.ts` · `anotarIntentoEnLaRacha` | `app/api/quiz/save-result/route.racha.test.ts`, `lib/racha.test.ts` |
| `lib/racha.ts` · `textoDeRacha` | `lib/racha.test.ts` |
| `lib/revisa-y-aproba.ts` · `despuesDeGenerar` | `lib/revisa-y-aproba.test.ts` |
| `lib/rutas-publicas.ts` · `RUTAS_PUBLICAS_DE_API` | `lib/decidir-proxy.test.ts`, `lib/rutas-publicas.test.ts` |
| `lib/separar-guardado.ts` · `temasLargos` | `lib/gift-validar.test.ts`, `lib/separar-guardado.test.ts` |
| `lib/qa/report.ts` · `countByDimension` | `lib/qa/report.test.ts` |
| `lib/qa/rubric.ts` · `assertRubricComplete` | `lib/qa/report.test.ts` |

Notas: `pasoActual` y `ID_DE_ACCIONES` también los toca un spec de e2e/ o scripts/qa; `VERSION_DEL_CACHE` (PWA) podría leerse desde public/sw.js por string; `RUTAS_PUBLICAS_DE_API` es el contrato que prueban rutas-publicas.test y decidir-proxy.test.

## Verificación

- tsc --noEmit limpio; eslint lib sin avisos.
- npx vitest run lib --maxWorkers=2: 382 archivos, 4.884 tests verdes.
- Una segunda pasada tras borrar solo dejó normalizeLegacyQuestions y VOCABULARIO (los (c) de arriba).

## Componentes y hooks (LS323b)

Método: los 293 archivos .ts/.tsx de components/ y hooks/ (sin tests, sin .d.ts) se buscaron por ruta exacta (alias @/, relativa, import() dinámico y dynamic(() => import(...)), también el import de una carpeta con index) en app/, components/, hooks/, lib/, scripts/, e2e/, tests/ y proxy.ts. Después se calculó la alcanzabilidad: un archivo que solo importan archivos que a su vez no se usan cuenta como muerto.

**Resultado: ningún archivo se borró.** Todos los archivos de components/ y hooks/ tienen al menos un importador de código de producción y son alcanzables. No quedan textos de lib/textos.ts para listar: no hay componente sin uso que los tuviera.

### Los dos que tocaba mirar
- `components/ui/use-toast.ts`: nadie lo importa (la app usa `@/hooks/use-toast`). Está en components/ui/ (shadcn vendorizado): **no se tocó**. Es el único archivo sin uso de los dos directorios.
- `hooks/use-tema.ts`: solo lo usa `components/sistema/boton-modo.tsx`; vive porque esa pieza del sistema lo usa.

### components/sistema/ y components/ui/: exports sin uso fuera del propio archivo (no se tocó nada)

| Archivo | Export | Estado |
|---|---|---|
| `components/sistema/aviso-item.tsx` | `AvisoItem` | solo dentro de sistema |
| `components/ui/alert-dialog.tsx` | `AlertDialogOverlay` | sin uso |
| `components/ui/alert-dialog.tsx` | `AlertDialogPortal` | sin uso |
| `components/ui/alert-dialog.tsx` | `AlertDialogTrigger` | sin uso |
| `components/ui/badge.tsx` | `badgeVariants` | sin uso |
| `components/ui/card.tsx` | `CardAction` | sin uso |
| `components/ui/card.tsx` | `CardContent` | sin uso |
| `components/ui/card.tsx` | `CardDescription` | solo tests |
| `components/ui/card.tsx` | `CardFooter` | sin uso |
| `components/ui/card.tsx` | `CardHeader` | sin uso |
| `components/ui/card.tsx` | `CardTitle` | solo tests |
| `components/ui/dialog.tsx` | `DialogClose` | sin uso |
| `components/ui/dialog.tsx` | `DialogOverlay` | sin uso |
| `components/ui/dialog.tsx` | `DialogPortal` | sin uso |
| `components/ui/dialog.tsx` | `DialogTrigger` | solo tests |
| `components/ui/dropdown-menu.tsx` | `DropdownMenuCheckboxItem` | solo tests |
| `components/ui/dropdown-menu.tsx` | `DropdownMenuGroup` | sin uso |
| `components/ui/dropdown-menu.tsx` | `DropdownMenuPortal` | sin uso |
| `components/ui/dropdown-menu.tsx` | `DropdownMenuShortcut` | solo tests |
| `components/ui/dropdown-menu.tsx` | `DropdownMenuSub` | sin uso |
| `components/ui/dropdown-menu.tsx` | `DropdownMenuSubContent` | sin uso |
| `components/ui/dropdown-menu.tsx` | `DropdownMenuSubTrigger` | solo tests |
| `components/ui/popover.tsx` | `PopoverAnchor` | sin uso |
| `components/ui/toast.tsx` | `ToastAction` | solo tests |

Los de components/ui/ son piezas completas de shadcn (Overlay, Portal, Sub*, Card*...) que se dejan por ser código vendorizado. En components/sistema/ solo hay una pieza sin uso fuera del sistema: AvisoItem (la usa otra pieza del sistema, no una pantalla).

## Verificación (LS323b)

Sin cambios de código: solo esta sección. No hace falta correr de nuevo tsc, eslint ni vitest.
