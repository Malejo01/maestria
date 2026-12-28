# Tanda L31 · Lo que encontró F8 en producción (28/12)

**De dónde sale.** El resultado de F8 que pasó Mauro el 28/12. La muestra se tomó del banco de producción: 80 preguntas juzgadas por el juez Opus, a un costo de USD 0,71.

| Qué | Resultado | Meta |
|---|---|---|
| Error de clave, ponderado por el banco | 4,4 % | 2 % |
| Error de consigna, ponderado | 8,2 % | 5 % |
| Opción múltiple, clave y consigna | 0/20 y 0/20 | |
| Verdadero/falso, clave | 2/20 | |
| Respuesta corta | 5/20 de consigna y 5 con aceptadas incompletas | |
| Numéricas, consigna | 2/20 | |

**Las 15 que fallaron:**
- respuesta corta: 64, 50, 163, 586, 1242, 289, 34, 517, 279, 859 y 489;
- verdadero/falso: 93 y 466;
- numéricas: 1150 y 960.

**Lo que pidió Mauro:**
1. un script para retirar esas 15 con su motivo;
2. reglas más duras para la respuesta corta y para la clave de verdadero/falso;
3. dejar lista la nueva medición.

**Reglas de la tanda:**
- Sin IA real en staging y sin migraciones.
- La rama es `loop10/pre`.
- Nadie lee de producción el texto de esas preguntas: producción es solo lectura y solo agregados, y el repo es público. Los tests usan casos inventados con la misma forma.

## Decisiones del consejo

### C464 · El retiro va por un script, con `db-target` y en seco por defecto
- **Qué hace:** escribe `estado = 'retirada'` y `retirada_motivo`, el mismo formato que el retiro en tanda del admin (L12.2): `Retirada por el admin: …`, con el prefijo `F8:`.
- **Qué no hace:** no borra nada. `banco_programa_servidas` se queda como está.
- **Por qué:** se puede deshacer con «Reactivar» del admin.

### C465 · Respuesta corta: «una consigna, una respuesta, todas sus formas»
- **En la generación:** la consigna admite una sola respuesta correcta, y `acceptedAnswers` trae todas las formas en que se escribe: sinónimos, con artículo y sin artículo, abreviaturas y número o palabra. El tope pasa de 3 a 6.
- **Lo que no va como corta:** «nombrá un ejemplo», «mencioná una», «alguno de», «qué es» con definición abierta y cualquier consigna que pida explicar. Eso va como otro tipo.
- **Regla sin IA para el banco:** una corta que pide un ejemplo, una de varias o una explicación no es apta (`corta-abierta`).
- **Por qué:** las 10 cortas que fallaron son de esos dos casos: la consigna con más de una respuesta y las aceptadas incompletas.

### C466 · Respuesta corta: el verificador la revisa, solo al armar el banco
- **Cómo:** una sola llamada al verificador recibe la consigna y las aceptadas, y responde:
  - si la consigna admite una sola respuesta;
  - qué otra respuesta correcta tendría;
  - qué formas faltan.
- **Qué hace el código con eso:**
  - si la consigna admite más de una respuesta o le falta un dato, la corta queda «mal» y no entra al banco;
  - si faltan formas, se suman a las aceptadas hasta el tope, y la corta entra como «ok».
- **Qué no cambia:** la generación en vivo de la docente queda igual.
- **Por qué:** es la opción (c) que Mauro tenía pendiente, medida en L22. Atacó 5 de 5 y no agregó errores, a USD 0,0034 por corta. Con este pedido, Mauro eligió endurecer.

### C467 · Verdadero/falso: la clave se cruza con la explicación y la afirmación es una sola
- **Reglas sin IA,** que entran en `avisosDeClave`, valen para toda la generación y frenan en el banco:
  - **`verdadero_falso_explicacion_contradice`:** la explicación dice «es falsa», «Falso.», «es incorrecta» o «no es cierto» con `correctAnswer: true`, o lo contrario;
  - **`verdadero_falso_dos_afirmaciones`:** dos afirmaciones unidas por «y», «pero» o «;», con verbos conjugados en los dos lados;
  - **`verdadero_falso_doble_negacion`:** «no … nunca», «no es falso» y casos parecidos.
- **En el prompt:** las mismas tres reglas.
- **En el verificador, solo en el banco:** la respuesta a ciegas de un verdadero/falso puede ser «depende». Si sale «depende», la pregunta queda «mal».
- **Por qué:** las 2 de 20 que fallaron pasaron el verificador de hoy. El cruce con la explicación y la afirmación única son baratos y no usan IA.

### C468 · La medición nueva solo mira lo armado después del cambio
- **Opciones nuevas del script de F8:**
  - **`--creadas-desde=<fecha>`:** muestrea solo preguntas armadas desde esa fecha;
  - **`--comparar=<json anterior>`:** pone al lado el resultado anterior.
- **Qué no se mezcla:** lo viejo con lo nuevo.
- **Cuándo se corre:** después de publicar y de que Mauro arme lotes nuevos desde el admin. La corre Claude, con un tope de USD 2.

## Ítems

### L31-a · El script de retiro (C464)
- **Archivos:**
  - nuevo `scripts/retirar-del-banco.ts` y su test;
  - nuevo `docs/calidad/f8-retiros-2026-12-28.json`, con las 15 filas en la forma `{ "id": 64, "tipo": "short_answer", "motivo": "confusa", "detalle": "F8: consigna con más de una respuesta o aceptadas incompletas" }`. El motivo es `confusa` para las cortas y las numéricas, y `clave` para las de verdadero/falso;
  - si hace falta, un export puro en `lib/programas-compartidos-banco.ts`: el texto del motivo, sacado de la ruta del admin, que lo usa igual.
- **Uso:**
  - `npx tsx scripts/retirar-del-banco.ts --archivo=docs/calidad/f8-retiros-2026-12-28.json` corre en staging y en seco;
  - con `--aplicar`, escribe;
  - con `--env=production --aplicar`, `db-target` pide el id del proyecto.
- **Aceptación:**
  - Pasa por `scripts/lib/db-target.ts`, sin `neon(process.env…)`, y respeta la guardia que lo exige.
  - En seco no escribe nada y lista, por id, si existe, de qué tipo es, si está activa y el motivo que le pondría.
  - Avisa si el tipo de la fila no coincide con el de la base, y en ese caso no la retira.
  - `--aplicar` retira solo las `activa`, en una sola sentencia con `WHERE estado = 'activa'`, y dice cuántas cambió.
  - Las que no existen o ya estaban retiradas se informan, sin error.
  - Se niega con más de `MAXIMO_DE_IDS_POR_RETIRO` ids.
  - El texto se arma como en el admin y el detalle se corta en `MAXIMO_DEL_DETALLE_DE_RETIRO`.
  - En la consola salen solo los ids y los conteos; el texto de las preguntas no se imprime.
  - El test cubre el seco, el aplicado, el tipo que no coincide, la ya retirada, la que no existe y el tope, con `sql` falso.
- **Verificación:** `npx vitest run scripts/retirar-del-banco "app/api/admin/programas" lib/programas-compartidos-banco tests/migrations.test.ts --maxWorkers=1` y `tsc`. Si existe una guardia de db-target, también esa.

### L31-b · Las reglas (C465, C466 y C467)
- **Archivos:**
  - `lib/quiz-generation.ts`: el prompt de `short_answer` y `true_false`, y el máximo de `acceptedAnswers`;
  - `lib/validar-claves.ts` y `lib/avisos-de-clave.ts`: las reglas nuevas, con sus textos en `lib/textos.ts` (`AVISOS_DE_CLAVE.reglas`, Borrador L31);
  - `lib/programas-compartidos-banco.ts`: el motivo `corta-abierta` en `motivoDeNoAptaParaElBanco`;
  - `lib/verificar-pregunta.ts`: la verificación de cortas y el «depende» del verdadero/falso, las dos detrás de una opción que solo prende el banco;
  - `lib/programas-compartidos-banco-server.ts`: que el armado prenda esa opción y sume las formas que faltan;
  - los tests de todos esos archivos.
- **Aceptación:**
  - Las reglas sin IA tienen casos que pasan y casos que frenan, inventados, con la misma forma que lo que encontró F8:
    - **cortas:** «Nombrá un ejemplo de…», «Mencioná una característica…» y «¿Qué es…?» con definición abierta frenan; «¿En qué año…?» y «¿Cuál es la capital de…?» pasan;
    - **verdadero/falso:** clave `true` con «Falso. …», dos afirmaciones y doble negación frenan; una afirmación simple pasa.
  - `motivoDeNoAptaParaElBanco` devuelve `corta-abierta` y `clave` donde corresponde.
  - El verificador de cortas y el «depende» del verdadero/falso se prueban con `llamar` falso:
    - con más de una respuesta, «mal»;
    - con formas que faltan, se suman hasta 6 sin repetir (normalizadas como compara la corrección);
    - si la llamada falla, «sin_verificar», y en el banco no entra, como hoy.
  - Fuera del banco, `verificarPregunta` se comporta igual: lo fijan los tests que ya existen.
  - En `lib/modelos-ia.ts`, o donde esté el costo estimado del lote, la estimación cuenta la llamada nueva por corta.
- **Verificación:** `npx vitest run lib/verificar-pregunta lib/validar-claves lib/avisos-de-clave lib/quiz-generation lib/programas-compartidos-banco "app/api/generate-quiz" "app/api/admin/programas" tests/textos-sin-uso.test.ts tests/voseo.test.ts --maxWorkers=1` y `tsc`.

### L31-c · La medición nueva (C468)
- **Archivos:**
  - `scripts/medir-banco-del-programa.ts` y su test;
  - nuevo `docs/calidad/f8-volver-a-medir.md`.
- **Aceptación:**
  - **`--creadas-desde=AAAA-MM-DD`:** filtra `creada_el >=` esa fecha, en hora argentina. Si la muestra no llega a la cantidad pedida, lo avisa y sigue con las que hay.
  - **`--comparar=<json>`:** lee el JSON de una corrida anterior, que puede estar fuera del repo. Pone las dos tasas lado a lado, por tipo y ponderadas, con sus intervalos de Wilson, y dice si los intervalos se separan.
  - **`--estimar`:** con las dos opciones, muestra cuántas hay por tipo desde la fecha, sin IA.
  - Los tests son de funciones puras: el filtro, la comparación y el aviso de muestra corta.
  - **El doc** trae los pasos en orden:
    1. publicar;
    2. retirar las 15 en producción (lo hace Mauro);
    3. armar lotes nuevos desde el admin (Mauro);
    4. `--estimar` con `--creadas-desde`;
    5. correr con `--tope-usd=2` y `--comparar` (lo hace Claude).

    También dice cómo se lee el resultado, escrito antes de medir: con n = 20 por tipo, la meta de clave del 2 % no se puede probar, así que se mira que no aparezcan errores de clave en verdadero/falso y que bajen los de consigna en las cortas.
- **Verificación:** `npx vitest run scripts/medir-banco-del-programa --maxWorkers=1` y `tsc`. Además, `npx tsx scripts/medir-banco-del-programa.ts --estimar --creadas-desde=2026-12-01` en staging: no llama a la IA y solo lee.

## Archivos en común
- `lib/programas-compartidos-banco.ts`: a le suma, si hace falta, el texto del motivo; b le suma el motivo nuevo. Son partes distintas del archivo.
- **Orden de integración:** a, c, b.

## Para Mauro
- **C466 cierra la pregunta de las cortas con la opción (c),** pero solo en el banco. Si preferís (a), no servir cortas desde el banco, alcanza con apagar el tipo.
- **El tope de `acceptedAnswers` pasa de 3 a 6.**
- **Textos en Borrador (L31):** los avisos de clave nuevos.

## L31-d · Los huecos que dejó L31-b (C469)

Al integrar L31-b quedaron tres huecos. El consejo los cierra con la opción más conservadora.

- **La reposición desde la práctica de la alumna** (`paraReponer`, `lib/programas-compartidos-banco-practica.ts`) metía cortas sin revisar, como `no_aplica`.
  - **Arreglo:** una corta no entra por reposición ni por pase; solo entra por el armado, que la revisa.
  - El resto de los tipos no cambia.
- **El stock** (`stockDelPrograma`) contaba como activas preguntas que ahora no se sirven, porque `aptaParaElBanco` las frena al servir. Así, un lote no las reponía.
  - **Arreglo:** cuenta solo las activas que siguen siendo aptas. Lee `pregunta` y filtra con `aptaParaElBanco`; el banco es chico.
  - **Lo que no cambia:** el estado de esas preguntas. No se retiran solas.
- **La doble negación:** «no … nunca» es una negación normal en castellano («no llueve nunca»), así que deja de marcarse.
  - Quedan «no es falso», «no es incorrecto», «no deja de ser» y casos parecidos.
  - Hacen falta tests de los dos lados.

**Archivos:**
- `lib/programas-compartidos-banco-practica.ts`
- `lib/programas-compartidos-banco-server.ts` (solo `stockDelPrograma`)
- `lib/validar-claves.ts`
- los tests de esos tres archivos

**Verificación:** `npx vitest run lib/programas-compartidos-banco lib/validar-claves lib/avisos-de-clave "app/api/admin/programas" --maxWorkers=1`, más `tsc`.
