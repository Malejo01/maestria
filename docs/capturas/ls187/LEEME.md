# LS187 · antes y después de los tokens (LS175, LS179–LS186)

Spec: `e2e/ls187-tokens.spec.ts`. Se corre con `LS187_FASE=antes|despues` contra el servidor de staging (:3000) y deja una carpeta por fase: `antes/` y `despues/`, 84 capturas cada una más `hallazgos.json` (390 y 1280 de ancho, claro y oscuro, con axe y control de desborde). Sin IA: los cuestionarios se siembran por la API del docente y la explicación está simulada.

- «antes»: corrida desde las 15:03 del 11/12. Es anterior a LS180–LS184 (lote 38) y posterior a LS179, LS186 y LS188 (lote 37, que ya estaba en :3000). Por eso LS179, LS186 y LS188 no se ven como cambio en este par.
- «después»: servido por :3000 con LS180–LS184, LS186 y LS188 ya adentro (commit `dc01bc3a`).
- **LS175 (selector de temario de `/practicar`) ya estaba en loop4 cuando se sacó «antes»**: las capturas `practicar-*` de las dos carpetas son ya «después» y por eso salen idénticas.

## Cómo se comparó

Diferencia de píxeles entre cada par (umbral estricto, 4 de 255 por canal) y revisión a ojo de los pares con diferencia. Los datos de siembra llevan un sufijo al azar y un código de grupo distinto en cada corrida, así que los textos «E2E LS187 … mxj484bt / mxj4hj55» y los códigos de grupo siempre difieren: son ruido de la siembra, no del diseño.

## Resultado: no cambia nada a simple vista

| Pantalla | Archivos | Qué cambia entre antes y después |
|---|---|---|
| Tarea en curso (7 tipos de pregunta) | `cuestionario-en-curso-<tipo>-*` | Solo el sufijo al azar del título y del grupo (caja de 170 px en la cabecera). Botones, opciones y tamaños idénticos. |
| Opción elegida / respuesta corregida | `cuestionario-con-opcion-elegida-390-*`, `cuestionario-respuesta-corregida-390-*` | Solo el sufijo. |
| Resultados y «Incorrectas» abiertas | `resultados-*`, `resultados-con-incorrectas-abiertas-*` | Solo el sufijo en la lista de tareas de atrás. |
| **Diálogo «Explicame el error» (LS182)** | `modal-de-explicacion-*` | Igual: título «Tutoría Pedagógica IA», recuadros «Tu respuesta» y «Respuesta correcta», panel de la explicación y botón «Entendido, seguir» con el mismo tamaño y lugar. Solo cambia el sufijo de la lista de atrás. |
| **Ficha del alumno (LS182)** | `docente-ficha-del-alumno-*` | Igual en tamaño y orden. Cambian el código del grupo, el sufijo y la hora. El encabezado «Mejor nota (de 10)» se parte distinto (antes después de «nota», ahora después de «(de») porque el ancho de las columnas depende del largo del título sembrado; no es un cambio de estilo. |
| Mis materias (docente) | `docente-mis-materias-*` | Solo el sufijo en el nombre de la materia. |
| Revisión de tarea (docente) | `docente-revision-de-tarea-*` | Idéntico (≤ 0,01 %: el sufijo en la miga de pan). |
| Tareas del grupo | `aulas-tareas-del-grupo-*` | Solo el sufijo. |
| `/admin/ai-usage` | `admin-ai-usage-*` | Idéntico, 0,00 % de píxeles distintos en las cuatro capturas. |
| `/practicar` pasos 1 a 5 | `practicar-*` | Idéntico (ya era «después», ver arriba). Una excepción: `practicar-3-materia-390-claro` (ver «Ojo»). |

Tamaños de botones y de títulos de diálogo: ninguno cambió. No hay hallazgos P2 de tamaño.

## Ojo: una captura «antes» salió a medio cargar

`antes/practicar-3-materia-390-claro.png` tiene el spinner en lugar de la lista de materias (1418 px de alto contra 1607 px en «después»). No es un cambio de diseño sino una carrera del spec: fotografió antes de que llegara la lista. Para comparar ese paso, usar el par oscuro o el de 1280, que están completos y son idénticos. Si hace falta el par claro de 390 limpio, hay que repetir esa captura esperando a que aparezca el primer botón de materia.

## Hallazgos de axe y desborde

Desborde horizontal: 0 en las dos fases.

Axe: 10 hallazgos `serious` (P1) en «antes» y los mismos 10 en «después». Ninguno es de tokens; son previos y no cambiaron:

| Pantalla | Regla | Dónde |
|---|---|---|
| Revisión de tarea del docente (4 capturas) | `label-content-name-mismatch` | botón rojo de la primera pregunta en `components/teacher-quiz-review.tsx` |
| `/admin/ai-usage` 390 y 1280 (claro y oscuro) | `label-content-name-mismatch` | enlace «Panel de administrador» (aria-label distinto del texto visible) |
| `/admin/ai-usage` 390 (claro y oscuro) | `scrollable-region-focusable` | dos `div.overflow-x-auto` con tablas, sin foco por teclado |

## Notas

- Un P3 que se ve en las capturas y no es de tokens: en `practicar-3-materia`, «Espacio Institucional de Tutoría y Espacio de Apoyo» queda con el texto centrado y las demás materias alineadas a la izquierda.
- La explicación del error está simulada (`/api/explain-error`), y las demás rutas de IA se abortan: `pedidosDeIa` es `[]` en las dos fases.
