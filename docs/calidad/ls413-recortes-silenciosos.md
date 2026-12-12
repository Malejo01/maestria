# LS413 · Recortes silenciosos

LS404 puso el mismo tope en el servidor que en la pantalla, pero dejó dos huecos: lugares donde el texto se corta sin que quien escribe
se entere (un `.slice` en el cliente o en el servidor) y campos con tope en el servidor y sin `maxLength` en la pantalla. Esta tanda los
barrió en `components/`, `app/`, `lib/` y las rutas.

## Criterio

- **Algo que el usuario escribe, se guarda y vuelve a ver:** se avisa. En la pantalla, `maxLength` y un contador «N de M» al acercarse
  (`components/sistema/contador-de-caracteres.tsx`). En el servidor, 400 con el tope en vez de cortar.
- **Algo que no escribió nadie** (salida de la IA, un título derivado, metadatos): el recorte queda, es defensa y no pierde nada del usuario.
- **Autodidacta, autoguardados y datos viejos:** no cambian (el contrato de LS404 sobre lo ya guardado sigue igual).

## El contador

`ContadorDeCaracteres` (`largo`, `max`):

- Desde el **80 %** muestra «N de M» (visual, `aria-hidden`).
- Desde el **90 %** una región `role="status"` siempre montada (patrón LS90c, `empty:sr-only`) dice «Te estás acercando al máximo de M
  caracteres.» y al tope «Llegaste al máximo de M caracteres.» El texto es fijo y cambia sólo dos veces: no repite el aviso en cada
  letra. Textos en `CONTADOR_DE_CARACTERES` (`lib/textos.ts`). Sin animación ni valores visuales propios.

Puesto en: nombre del grupo (crear), nombre de la materia (asistente), devolución de un criterio y devolución general de un ensayo,
próximos pasos del informe, nota de una respuesta corta, respuesta de un ensayo (del alumno), «cómo evalúa» y observaciones de la ficha.

## Cliente: recortes y topes que no se veían

| Dónde | Antes | Ahora |
|---|---|---|
| `crear-grupo.tsx` nombre del grupo | sin `maxLength`; el servidor daba 400 a los 121 | `maxLength` 120 + contador |
| `paso-materia.tsx` nombre de la materia | sin `maxLength`; el servidor daba 400 a los 121 | `maxLength` 120 + contador |
| `correcciones.tsx` devolución (criterio y general) | sin `maxLength`; el servidor cortaba a 600 sin decirlo | `maxLength` 600 + contador (y 400 del lado del servidor, abajo) |
| `essay-input.tsx` respuesta del ensayo | `maxLength` y `.slice` iguales, sin ver cuánto queda | contador |
| `compartir-informe`, `cortas-para-revisar`, `ficha-pedagogica` (largos) | `maxLength` mudo | contador |
| `revision-en-vivo.tsx:472` nombre de la tarea (`.slice(0, 120)`) | el campo ya tiene `maxLength` 120: el `slice` es sólo defensa | sin cambio |
| `bienvenida.tsx`, `campo-codigo.tsx` (`.slice(0, 6)`) | código del grupo, se normaliza mientras se escribe | sin cambio (excepción en la guardia, con su motivo) |
| `explanation-modal.tsx` (`substring`) | animación de la explicación y un recorte del texto para la IA, no es texto del usuario | sin cambio |

Los demás `.slice(0, N)` de `components/` y `app/` son listas (temas a la vista, tarjetas, intentos) o fechas: no cortan texto.

## Servidor: recortes silenciosos de texto que el usuario guarda y vuelve a ver

| Dónde | Antes | Ahora |
|---|---|---|
| `limpiarProximosPasos` vía `POST /api/teacher/alumnos/[userId]/informes` | cortaba a 800 | 400 «Puede tener hasta 800 caracteres.»; la función sigue recortando de red de seguridad |
| `correccionConfirmada` vía `POST /api/teacher/correcciones/[answerId]/confirmar` (devolución general y de cada criterio) | cortaba a 600 | 400 con el tope (`excedeLaDevolucion`); `correccionConfirmada` devuelve `null` si pasa el tope |
| `limpiarNota` vía `POST /api/teacher/correcciones/cortas` | cortaba a 300 | 400 con el tope |
| `leerMateriaPendiente` vía `validarAlta` (nombre de la materia nueva al agregar un alumno) | cortaba a 80 | error en el campo materia: «El nombre de la materia puede tener hasta 80 caracteres.» |

Se cambió a propósito el test `la nota se limpia y tiene tope` de `cortas/route.test.ts`: afirmaba el recorte silencioso de una nota de 5000
caracteres; ahora afirma el 400.

### Revisados y dejados como están

| Dónde | Por qué |
|---|---|
| `sugerenciaValida` (devoluciones de la IA, a 600) | lo escribe el modelo; el docente lo ve y lo edita |
| `limpiarRespuesta` (ensayo del alumno, 6000) | el campo tiene `maxLength` 6000 y ahora contador: llegar al servidor con más es un pedido armado a mano |
| `leerPreparacion` («otro» a 60) | es el lector de filas y pedidos viejos; la validación del alta y de la ficha ya rechaza más de 60 (LS404) |
| `nombreDePersonaLimpio` en `/api/classrooms/join` (80) | la pantalla tiene `maxLength` 80 y el nombre del invitado es un campo de una línea |
| `nombreDeLaMateriaDelPrograma`, `autodidacta.ts:350`, `leer-programa-ia.ts` (120) | títulos que salen del programa o de la IA, no escritos a mano |
| `regenerate-question` (nota de rechazo a 1000), `ensayos/rubrica` (consigna 2000), `valoraciones-server` (enunciado 2000) | van a la IA o son copia de una pregunta ya guardada; el usuario no los vuelve a ver recortados |
| `guia-pedido` (nombres a 300), `a-reforzar-alumno-server` (100 filas), `ids-de-alumnos` (500) | listas o ids que arma la propia app, no texto libre |
| `banco/route.ts` (filtro de texto a 100) | filtro de búsqueda, no se guarda |
| `instituciones-server.ts` (nombre a 120) | ruta de admin, fuera de alcance |

## La guardia (`tests/topes-de-campo.test.ts`)

Se amplió:

- La tabla de `maxLength` tiene las tres filas nuevas (nombre del grupo, nombre de la materia, devoluciones).
- **Un `.slice` sobre `target.value`** (lo que el usuario escribe, cortado en el cliente) exige un `<ContadorDeCaracteres>` en el mismo
  archivo, o estar en una lista corta de excepciones con motivo (los dos códigos de grupo). Se probó borrando el contador de
  `essay-input.tsx`: rojo; revertido.
- **El `max` de cada contador** tiene que ser el `maxLength` de un campo del mismo archivo (un contador no puede contar contra otro tope).

No ve un recorte hecho en otro lado que no sea `target.value` (un `slice` en un manejador que no pasa por el evento, o en el estado antes
de mandarlo): ahí sigue valiendo la lectura a mano de este informe.

## Tests (rojo a verde)

- `lib/ensayo.test.ts`, `lib/agregar-alumno.controles.test.ts`, `informes/route.test.ts`, `correcciones/cortas/route.test.ts`,
  `correcciones/[answerId]/confirmar/route.test.ts`: primero rojos (5 casos), luego el 400.
- `components/sistema/contador-de-caracteres.test.tsx`: lejos del tope no muestra nada, desde el 80 % se ve, desde el 90 % avisa con un
  texto fijo, al tope lo dice, y la región viva es el mismo nodo antes y después de cruzar el umbral.
- `tests/topes-de-campo.test.ts`: las tres guardias nuevas.

## Para mirar en el navegador

- Docente, «Nuevo grupo»: escribir un nombre largo; desde el carácter 96 aparece «96 de 120» abajo a la derecha y el campo se corta en 120.
- Docente, asistente de materia, primer paso: lo mismo con el nombre de la materia.
- Docente, corrección de un ensayo: las dos devoluciones muestran el contador desde las 480 letras.
- Alumno, respuesta de un ensayo: el contador aparece desde los 4800 caracteres, debajo de «N palabras».

## Para Mauro

Nada de migraciones ni variables.
