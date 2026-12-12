# LS451 · Diálogos y hojas con nombre y descripción

## Qué ya había

`tests/dialogos-con-titulo.test.ts` (LS86) exige en cada `DialogContent`, `AlertDialogContent`, `SheetContent` y `DrawerContent` un título y una descripción (o `aria-describedby={undefined}` explícito). Y la X de `DialogContent` (`components/ui/dialog.tsx`) siempre lleva texto (`sr-only`): «Cerrar» por defecto y `etiquetaDeCierre` cuando el diálogo ya tiene otro «Cerrar» (hoy lo usan `buscador-de-la-barra` y `armar-diagnostico`). No hay `Sheet` ni `Drawer` propios en el repo.

## Qué se barrió ahora

Con el compilador de TS (`tests/lib/dialogos.ts`), en `app/` y `components/`: lo que LS86 no mira.

| Motivo | Qué mira |
|---|---|
| `capa-sin-nombre` | `role="dialog"` / `"alertdialog"` o `PopoverContent` (Radix lo monta como diálogo) sin `aria-label` ni `aria-labelledby` |
| `capa-sin-descripcion` | lo mismo sin `aria-describedby` (vale `{undefined}` explícito) |
| `cierre-solo-icono` | `DialogClose` / `AlertDialogCancel` / `PopoverClose` / `SheetClose` con solo un ícono y sin nombre |
| `titulo-vacio`, `titulo-oculto` | un `…Title` sin hijos, o escondido con `hidden`/`invisible` en lugar de `sr-only` |

Las capas propias que hay: el panel de «¿Algo no anduvo?», la capa de «retomar cuestionario», la confirmación de revocar un informe, el globo del recorrido, y el `Popover` de la campanita. Los botones de cierre propios ya tenían nombre (`aria-label`) y los `AlertDialogCancel`, texto.

## Corregido

Sin título no había nada que arreglar: las cinco capas tenían nombre. Les faltaba **descripción** (4 de 5; el recorrido ya la tenía):

| Capa | Antes | Ahora |
|---|---|---|
| Panel de reporte (`feedback-button.tsx`) | `aria-label` suelto | `aria-labelledby` al título visible («Reportar un problema») y `aria-describedby` al texto de abajo («Lo leemos a mano…»), con `useId` |
| Retomar cuestionario (`quiz-borrador.tsx`) | `aria-label`, sin descripción | `aria-describedby` al texto «Tenés un cuestionario empezado…» (`RetomarCuestionario` recibe `idDelDetalle`, opcional: `quiz-engine` no cambia) |
| Confirmar revocar (`compartir-informe.tsx`, `alertdialog`) | `aria-label`, sin descripción | `aria-describedby` a la pregunta de confirmación (id por acceso) |
| Campanita (`PopoverContent`) | nombre por título visible; sin descripción | `aria-describedby={undefined}` explícito: el panel es una lista, no hay texto que lo describa |

## Guardia

`tests/dialogos-con-nombre.test.ts` (6 tests): 4 autotests del analizador (capa, popover, cierre, título), el recorrido de todo el repo (sin excepciones) y que la X de `DialogContent` sea siempre texto con «Cerrar» por defecto. Sobre `HEAD` marcó las 4 capas.

## Tests de nombre y descripción (`getByRole('dialog', { name })`)

- `feedback-button.test.tsx`: el diálogo se llama «Reportar un problema» por su título visible, y la descripción es el texto «Lo leemos a mano…».
- `quiz-borrador-capa.test.tsx` (+2): la capa tiene descripción que apunta a un texto que existe; y «Empezar de nuevo» abre un `dialog` llamado como su título, con su descripción y una X «Cerrar».
- `campanita.test.tsx`: sigue llamándose «Avisos» y no cuelga un `aria-describedby` de la nada.
- `compartir-informe.test.tsx` (+1): la confirmación es un `alertdialog` llamado «Revocar», descrito por la pregunta.

## Para prog-b (LS439, ruido de la suite)

Los avisos de Radix en consola («`DialogContent` requires a `DialogTitle`», «Missing `Description`…») se cubren con LS86, que ya existía. Esta tanda **no** cambia ningún `Dialog`/`AlertDialog`: el `Popover` y las capas propias no emiten esos avisos. No quita ni agrega ruido: LS439 puede tocar lo que tenga.

## Límites

- El nombre «Cerrar» repetido (la X por defecto más un botón «Cerrar» propio dentro del mismo diálogo) no se detecta por el texto: depende de un `T.cerrar` que el analizador no resuelve. Los dos que lo necesitan ya usan `etiquetaDeCierre`.
- Se mira la fuente, no cuándo se montan: un `DialogContent` que arranca cerrado nunca avisa en los tests de componentes.
- Verde: 42 archivos, 304 tests (sistema, compartir, feedback, quiz, ui, las guardias de diálogos, ids y nombres); `tsc` y eslint limpios. Sin migraciones ni variables.
