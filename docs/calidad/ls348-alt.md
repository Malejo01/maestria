# LS348 · Imágenes e íconos y su texto alternativo

Revisión de `app/` y `components/` con el compilador de TypeScript (`tests/lib/alt-e-iconos.ts`). Guardia: `tests/alt-e-iconos.test.ts`.

## Qué hay

- **Imágenes:** 4 `<Image>` y 1 `<img>`. Todas llevan `alt`: 2 decorativas con `alt=""` (el póster de `/profes` y las capturas de la guía, que tienen su leyenda al lado), 2 informativas con texto de `lib/textos.ts` (`captura` y `alt`) que no empieza con «imagen de» ni repite el texto vecino. La imagen del ícono de la app (`icono-pwa`) es `alt=""`. Sin casos que corregir.
- **`<svg>`:** 8. El gráfico de funciones tiene `role="img"` y `aria-label`; el isotipo elige entre `aria-hidden` y `role="img"` con el nombre de la marca; el del cartel de la campanita, y la muestra de la leyenda del gráfico, van `aria-hidden`; el birrete y el reloj de `DistintivoPlan` están dentro de un `<span aria-hidden>` en otra función (excepciones de la guardia).
- **Íconos de lucide:** unos 140 archivos los usan. La versión instalada (0.564) les pone `aria-hidden` sola si no tienen nombre, así que el riesgo no es el ruido sino el ícono que informa y nadie lo dice. El analizador marcó 26 íconos sueltos; se revisaron uno por uno.

## Reales, corregidos

| Dónde | Qué decía sólo el ícono | Arreglo |
|---|---|---|
| `components/quiz-answer-inputs/true-false-input.tsx` | Con la respuesta enviada, la tilde y la cruz marcaban cuál era la correcta y cuál la tuya | La opción se nombra «Verdadero (correcta)» o «Falso (tu respuesta, incorrecta)», igual que ya hacía la opción múltiple |
| `components/curriculum-selector.tsx` | El cuadro marcado, vacío o con raya de cada tema y de cada eje: el estado no se decía | `aria-pressed` en el tema; en el eje, `aria-pressed` con «mixto» cuando sólo hay algunos |
| `components/ui/toast.tsx` | El botón de cerrar un aviso emergente era sólo una «x» | `aria-label` «Cerrar aviso» (y la «x», `aria-hidden`) |
| `components/ui/checkbox.tsx` | La tilde del indicador | `aria-hidden` explícito (el nombre lo pone quien usa el checkbox) |

## Revisados y decorativos (sin cambio)

Las chispas y la tendencia (arriba o abajo) de la pantalla de resultados (la nota ya dice si aprobó), la bombilla de las explicaciones, el rayo y las chispas del título del modal de revancha (el título dice el modo), las flechas de los plegables (ya tienen `aria-expanded` o un `aria-label` que cambia: «Mostrar/Ocultar temas»), la tilde y la cruz de la opción múltiple (el nombre de la opción ya dice «correcta» o «tu respuesta, incorrecta») y el ícono de regenerar (el botón tiene texto y `aria-label`).

## Guardia

`tests/alt-e-iconos.test.ts`: toda imagen con `alt`; ningún `alt` literal con «imagen de», «foto de», «ícono de» (ni su equivalente en inglés); ningún `alt` igual al texto vecino; todo svg decorativo o con nombre; íconos sueltos marcados. También revisa los textos de `lib/textos.ts` que se usan como `alt` (propiedades `alt` y `captura`). Dos excepciones con su razón (el birrete y el reloj; el isotipo con spread), y falla si una queda vieja. Autotest del analizador: 5 grupos de casos.

## Para Mauro

Textos nuevos en `ETIQUETAS_ACCESIBLES` (`lib/textos.ts`): `verdaderoFalso.correcta`, `verdaderoFalso.incorrecta` y `cerrarAviso`.

Límite: una guardia de fuente no puede decidir si un ícono suelto «informa»; por eso el criterio es «sin texto en su contenedor ni en los dos niveles de arriba». Un ícono con significado que se acompañe de texto que no lo explique pasa igual.
