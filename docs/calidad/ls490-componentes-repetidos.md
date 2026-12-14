# LS490 · Componentes caseros que repiten uno del sistema

Se barrió `components/` y `app/` (sin `components/ui` ni `components/sistema`).

## Qué hay en `components/sistema`

`Anuncio`, `Aparecer`, `Aviso`, `AvisoItem`, `AvisoSesionVencida`, `Boton`, `BotonModo`, `Campanita`, `Campo`, `Cargando`, `ChipTema`, `ComoFunciona`, `ConfirmarAccion`, `ContadorDeCaracteres`, `Desplazable`, `DistintivoPlan`, `EnlaceExterno`, `Esqueleto`, `EstadoVacio`, `Iconos`, `ImpresionEnClaro`, `Insignia`, `Interruptor`, `Logo`, `Migas`, `Opcion`, `Recorrido`, `SaltarAlContenido`, `SelectorDeArchivo`, `TildeElegido`. Fuera de la carpeta, `components/carga-fallida.tsx` (`CargaFallida`).

## Reemplazado (lo visible no cambia, comportamiento igual)

| Caso | Archivo | Corresponde a | Qué cambió |
|---|---|---|---|
| Confirmar «quitar docente» armado a mano con `AlertDialog` (foco inicial a mano en Cancelar, error, `Cargando`) | `components/institucion/gestion-de-la-institucion.tsx` (el bloque de `porQuitar`) | `ConfirmarAccion` | Nada visible: mismos botones, texto de ocupado y error en el mismo lugar. El foco inicial en «Cancelar» lo da el diálogo de Radix y al cerrar el foco sigue yendo al título de la sección (`alCerrarFoco`) |
| Confirmar «archivar programa» | `components/admin/editor-de-programa.tsx` (el bloque de `pidiendoArchivar`) | `ConfirmarAccion` con el aviso de cambios sin guardar como `children` | Cambia a lo que ya ven las demás confirmaciones: borde y radio de los tokens, ancho 460 px. Cierra igual al confirmar |

Los tests de esas pantallas siguen verdes; `tests/confirmar-borrados.test.ts` ahora exige que ambas usen `ConfirmarAccion`.

## Guardia nueva

`tests/componentes-del-sistema.test.ts`: sin `confirm()` nativo, sin spinner propio (`animate-spin`, `Loader2`) fuera del sistema, y un `<AlertDialog>` suelto solo si está en una lista con motivo (y que la lista no tenga sobrantes). Hoy no hay `confirm()` ni spinners propios.

## No reemplazado: cambia algo visible o no hay equivalente (propuestas para Mauro)

1. **Botones de copiar al portapapeles (14 sitios)**: `admin/compartir-programa.tsx:28`, `admin/links-por-canal.tsx:24`, `docente/agregar-alumno.tsx:281`, `docente/boton-whatsapp.tsx:53`, `docente/compartir-informe.tsx:121`, `docente/contar-como-le-fue.tsx:28`, `docente/copiar-tu-link.tsx:34`, `docente/esta-semana.tsx:121`, `docente/grupo/pagina-del-grupo.tsx:214`, `docente/grupo/planilla-del-grupo.tsx:124`, `docente/recomendar.tsx:46`, `docente/tarjeta-de-grupo.tsx:64`, `institucion/invitar-docente.tsx:40`, `share-quiz-dialog.tsx:241`.
   No existe un componente de copiar en el sistema, así que no hay contra qué reemplazar ni guardia posible todavía. Cada sitio hace algo distinto: unos cambian ícono (Copy a Check), otros solo el texto; unos apagan el aviso a los 2 s (`useAvisoTemporal`), otros lo dejan; unos callan el fallo y otros muestran «fallo». Propuesta: crear `BotonCopiar` en el sistema (ícono Copy/Check, texto «Copiar»/«Copiado», región viva, aviso a los 2 s, fallo con el link visible para seleccionar) y migrar los 14. Se vería parejo; la captura: el botón secundario con ícono en cada pantalla, hoy distinto en 3 o 4 de ellas. Después, guardia «`navigator.clipboard.writeText` solo en `BotonCopiar`».
2. **Estado vacío «Reforzar» sin pendientes**: `app/(app)/history/historial-cliente.tsx:537`. Es un `EstadoVacio` a mano con ícono en recuadro, borde punteado y centrado; `EstadoVacio` no lleva ícono ni punteado ni centra. Cambiarlo cambia el aspecto. Propuesta: sumar `icono` opcional a `EstadoVacio` o aceptar que se vea como los otros 22 vacíos.
3. **Confirmaciones que no son destructivas**: `components/cuenta/dialogo-cambiar-de-vista.tsx:73` (cambiar de rol, botón primario) y `components/quiz-engine.tsx:1375` («Cambios sin guardar», «No»/«Si» escrito en el componente, no en `lib/textos.ts`). `ConfirmarAccion` solo tiene el botón destructivo; el rojo en «Si» o «Cambiar de vista» diría otra cosa. Propuesta: `variante` en `ConfirmarAccion` (primario/destructivo). En `quiz-engine`, además, pasar «Cambios sin guardar» y «No»/«Si» a textos con voseo («Seguir editando» / «Descartar»), que cambia lo que se lee.
4. **Carga fallida a mano**: `components/diagnostic-report-card.tsx:120` («No pudimos cargar tu reporte del diagnóstico (…). Recargá la página»): es un párrafo, sin ícono ni botón de reintentar. `CargaFallida` pide `onReintentar`, que ahí hoy no existe: cambia el comportamiento y lo visible. `classroom-student-dialog.tsx:98` y `:107` muestran el error dentro de un diálogo, con texto en el código: también pasarlo a `lib/textos.ts` y a `CargaFallida` si Mauro lo quiere.
5. **Texto en el código**: `components/alumno/mis-aulas.tsx:283,307,340` («No pudimos sumarte al aula», «No se pudo abrir el cuestionario») y el de `classroom-student-dialog` van a `lib/textos.ts`. No es del sistema pero apareció en el barrido.

## No encontrado

- Spinners propios: ninguno. Todos usan `Cargando`.
- Avisos o anuncios a mano en lugar de `Anuncio`: ninguno nuevo (las regiones vivas ya usan `Anuncio` o son regiones montadas del propio componente, ver LS118).
- `window.confirm`: ninguno (los dos que aparecen al buscar son comentarios).
