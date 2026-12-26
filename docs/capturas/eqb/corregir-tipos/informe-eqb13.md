# EQB13.2 · «Corregir N preguntas»: Aplicar real, «Queda como está» y modo oscuro (ux-ui, 22/12/2026)

Tarea 1688 «EQB Tarea de Lengua 3 · Para corregir», usuario `eqb-monica-2`, staging en :3400, anchos 390 y 1280. Servidor real con la IA simulada (sin claves). Capturas `eqb13-*.png` en esta carpeta.
La única escritura fue un `PATCH /api/teacher/quizzes/1688` disparado con el botón «Aplicar 1 cambio» de la UI. No hubo fetch a mano.

**Nada bloquea.** Todo lo pedido anda.

## 1. Aplicar real en Mis tareas

### 1.1 «Queda como está» (detalle)
- Pasos: Mis tareas, tarjeta de la 1688, «Corregir 2 preguntas», esperar a que cargue.
- Esperado: la pregunta que no se puede corregir se ve distinta y no estorba.
- Pasó:
  - «Queda como está» no es una opción. Es una línea de texto: «Queda como está: La IA no respondió. Probá de nuevo más tarde.»
  - La pregunta 3 «¿Es «rápido» un adjetivo?» no tiene casilla, no se puede tildar ni destildar, y no cierra nada.
  - El botón dice «Aplicar 1 cambio»: cuenta solo la de regla.
  - Con Cancelar la tarjeta sigue diciendo «Corregir 2 preguntas». Es correcto: no se cambió nada.
  - La IA simulada no reescribió nada: devolvió ese motivo, sin error de pantalla.
- Capturas: `eqb13-03-dialogo-claro-1280/390`, `eqb13-04-queda-como-esta-1280/390`.
- Severidad: **detalle**.
  - La línea es texto `nota` gris del mismo peso que el resto. Cuesta ver que esa pregunta quedó fuera del cambio.
  - Propuesta: un ícono `Info` o `AlertTriangle` y el texto en `text-texto`, no `text-texto-suave`. O una píldora «Sin cambio» como las de «Cambio simple» / «Reescrita con IA».

### 1.2 Aplicar una sola corrección (la de regla, «mesa»)
- Pasos: abrir el diálogo, dejar tildada la pregunta 2, «Aplicar 1 cambio» (1280).
- Esperado: guardar, avisar, bajar el contador, foco razonable.
- Pasó:
  - **Guardado:** hay un `PATCH` a `/api/teacher/quizzes/1688`. El diálogo tardó unos 3,8 s en cerrar, con la máquina cargada. El botón pasa a «Guardando…» (`eqb13-05`).
  - **Aviso:** toast abajo a la derecha, «Se corrigió 1 pregunta», con X para cerrarlo (`eqb13-06`). Se entiende. No dice qué pregunta fue.
  - **Contador:** la tarjeta pasa de «Corregir 2 preguntas» a «Corregir 1 pregunta» sin recargar (`eqb13-07`). La nota de la tarjeta («Podés mandar la tarea igual…») sigue, y es correcta porque queda una.
  - **Foco:** vuelve al botón de la tarjeta, que ya tiene el nombre nuevo «Corregir 1 pregunta: EQB Tarea de Lengua 3 · Para corregir». Bien.
  - **Recarga:** persiste. La tarjeta dice «Corregir 1 pregunta» y la tarea sigue con «5 preguntas». Al reabrir el diálogo, la pregunta 2 ya no aparece y solo queda la 3 (`eqb13-08`, `eqb13-09`).
  - Consola: sin errores ni avisos.
- Severidad: **sin problema**.

### 1.3 Reabrir con solo la pregunta que no se puede corregir (molesta, leve)
- Pasos: después de 1.2, tocar «Corregir 1 pregunta».
- Esperado: una salida clara.
- Pasó:
  - El diálogo muestra solo la pregunta 3 con «Queda como está: La IA no respondió…», y un pie con solo «Cancelar» (`eqb13-09-reabrir-1280`).
  - No hay «Reintentar». La docente tiene que cerrar y volver a abrir para reintentar.
  - El botón secundario dice «Cancelar» aunque no hay nada que cancelar.
- Propuesta:
  - Si ninguna propuesta es aplicable, mostrar un botón «Probar de nuevo» (`setVuelta`) y que el secundario diga `T.cerrar`.
  - Esfuerzo bajo, impacto medio. Hoy, con IA caída, es un callejón sin salida visible.

### 1.4 Toast: sin separación entre «Se corrigió 1 pregunta» y lo que falta (detalle)
- El toast no menciona que queda 1 sin corregir. La tarjeta lo dice después, así que el efecto es pequeño.
- Propuesta: «Se corrigió 1 pregunta. Queda 1 por corregir.» Es un texto nuevo en `CORREGIR_TIPOS.aplicado`, con un segundo parámetro. Esfuerzo bajo, impacto bajo.

## 2. Modo oscuro (toggle de la barra, `data-theme="oscuro"`)
Se usó el selector de tema de la barra, simulado con el `localStorage` que él mismo escribe. La app no sigue `prefers-color-scheme`, por diseño (`lib/tema.ts`).

| Elemento | Medida | Resultado |
|---|---|---|
| Texto de la píldora «Cambio simple» | `texto-suave` 154,163,178 sobre superficie-base 15,18,23 | **7,4:1**, AA |
| Texto «nota» sobre la tarjeta | sobre 23,27,34 | **6,8:1**, AA |
| «Queda como está» | igual que la nota | **6,8:1**, AA |
| Borde del pie contra el fondo | 39,45,56 sobre 15,18,23 | 1,36:1: se ve, es decorativo |
| Píldora contra la tarjeta (forma) | fondo 15,18,23 sobre 23,27,34 | 1,09:1: la forma casi no se distingue, el texto sí |
| Foco en «Cancelar» y en el botón | anillo azul claro | bien visible |

- Aviso de error compacto (`eqb13-11-error-oscuro-390`): legible. El triángulo naranja se ve sobre el fondo oscuro. «No pudimos cargar las correcciones.» y «Reintentar» tienen buen contraste, y el pie con «Cerrar» se ve bien.
- Píldora «Reescrita con IA · revisala»: **no se pudo ver**, porque la IA simulada nunca reescribe. La pregunta «rápido» devolvió «Queda como está». Hay que verla con una respuesta de IA armada a mano, y no la fuerzo.
- Capturas: `eqb13-10-tarjeta-oscuro-*`, `eqb13-11-error-oscuro-*`, `eqb13-12-dialogo-oscuro-*`, `eqb13-13-foco-oscuro-*`.
- Severidad: **detalle** (la píldora y el borde del pie casi no se ven como formas).
  - Propuesta si se quiere más presencia: la píldora con `border border-borde`, y el pie con `border-borde-fuerte` si existe en los tokens.
  - Esfuerzo bajo, impacto bajo.
- Todo el texto cumple AA en oscuro.

## 3. Cosas de paso
- **Molesta · encabezado centrado a 390.** El título y la descripción del diálogo salen centrados y la lista va alineada a la izquierda (`eqb13-03-dialogo-claro-390`, `eqb13-12-dialogo-oscuro-390`). En 1280 el encabezado va a la izquierda. Parece el `text-center` por defecto de `DialogHeader` a ancho chico. Propuesta: `text-left` en el `DialogHeader` de este diálogo. Esfuerzo bajo, impacto bajo. Severidad: detalle.
- **Detalle · carga lenta.** La primera apertura del diálogo tardó más de 6 s (la máquina estaba cargada). El texto «Las que reescribe MaestrIA pueden tardar unos segundos» ayuda. No se ve un problema de la app.
- **Bien · pie fijo.** El pie con «Aplicar» y «Cancelar» queda siempre a la vista a 390 y a 1280 (corregido desde EQB10.2). La lista scrollea sola.
- **Bien · foco.** Con Cancelar vuelve al botón de la tarjeta, a 390 y a 1280.
- Con el tema oscuro, la barra superior y las tarjetas se ven bien, sin elementos rotos.

## Tarea 1688
La tarea 1688 **quedó modificada** por un único `PATCH` desde la UI: la pregunta 2 pasó de «¿Es cierto que «mesa» es un sustantivo?» a la afirmación «mesa» es un sustantivo (verdadero/falso, correcta: Verdadero). La pregunta 3 sigue igual y la tarea mantiene sus 5 preguntas. Para volver al estado de partida hace falta re-sembrar con el seed (`scripts/seed-staging-eqb.ts --env=staging`).
