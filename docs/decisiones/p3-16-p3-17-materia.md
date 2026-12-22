# P3-16 y P3-17 · La pantalla de la materia: qué viene tildado y dónde se ve el avance

Estado: propuesta de ux-ui, sin implementar. Sin navegador (hay una regresión e2e corriendo): todo sale de leer el código (`components/autodidacta/practicar-a-medida.tsx`, `app/(app)/autodidacta/[id]/page.tsx`, `lib/autodidacta-progreso.ts`, `lib/textos.ts`) y de `docs/decisiones/bx5-progreso-ux.md`. No hay capturas nuevas: lo que digo del orden de la pantalla lo leí en el JSX, no lo vi a 390.

Los textos nuevos van como **Borrador, para revisar con Mauro**.

## Lo que encontré leyendo (corrige un poco el planteo)

- «Todo el programa» viene tildado **solo en el portal** (`conTema={Boolean(portal)}`, `practicar-a-medida.tsx:94`). En la cuenta arranca todo destildado y la cantidad es 10. P3-16 es entonces un problema de la alumna invitada del instituto.
- El gesto que frena no es destildar: es que **tocar «Unidad 1» con todo tildado la destilda**. La persona quiere «solo la unidad 1», toca la unidad y la quita; los e2e lo dicen en un comentario («sin destildar "Todo el programa", `check()` de la unidad 1 no hace nada y se pide todo el programa», `com2-practica-del-banco.spec.ts:149`).
- Por el código, hoy llegar a la unidad 1 son **2 toques** (destildar «Todo», tildar la unidad) y a un solo tema, **3** (destildar, «Ver los N temas», tildar el tema). No reproduzco los «unos 7»: puede ser que contaran el scroll hasta el formulario a 390 o una unidad con varios temas tocados de a uno. Lo dejo dicho para que Mauro lo mida con el e2e de abajo y no con la cuenta de memoria.
- «Todo el programa» tildado **ya es** «lo que más te cuesta»: `temasParaPracticar` elige primero los flojos, después los sin datos, y reparte parejo entre unidades hasta llegar a la cantidad (5 en el portal). El texto «Empezamos por los temas que más te cuestan» es cierto con resultados, y **falso para la invitada que entra por primera vez** (no hay datos: lo que reparte son los primeros temas de cada unidad).
- Los atajos **no pasan por este formulario**: «Practicar este tema» (`TemasAReforzar`), «Practicar <tema>» del mensaje de progreso (`?practicar=`) y «Lo que más te cuesta todavía» llaman a `empezar()` de la página con los temas ya armados. Cambiar lo tildado por defecto no los toca.
- El progreso **sí existe** y ya sale de datos que la página carga: `materia.estados` (con `correctas` y `total`, de `autodidacta_resultados`) y `ProgresoPorUnidad` («Cómo vas en cada unidad», `page.tsx:791`). Se dibuja solo con resultados (`conResultados`, también en el portal desde CR1). Lo que falta es una **cifra global arriba**: está al final de la página, plegado por unidad, detrás del simulacro y el plan, y nadie lo suma.

---

## P3-16 · Qué viene tildado y cómo se llega rápido a una unidad

**Problema en una línea:** en el portal, con todo tildado, tocar una unidad la quita en vez de elegirla, y el texto de ayuda promete «lo que más te cuesta» a quien todavía no practicó.

### Opciones

**A. «El primer toque elige solo eso» (recomendada).** Mientras la selección sea la que vino de fábrica (todo tildado y sin tocar nada), tocar una unidad o un tema deja **solo** eso. Desde el segundo toque, las casillas se comportan como siempre (suman y quitan). «Todo el programa» sigue tildado de entrada.
- Pros: la invitada que quiere practicar ya puede apretar «Generar» sin decidir nada (cero fricción de entrada, y es el comportamiento «lo más flojo primero»); la que quiere una unidad lo logra en 1 toque (un tema, 2). No agrega controles ni texto fijo. Los e2e que destildan «Todo» primero siguen valiendo (destildar es un toque: sale del estado de fábrica).
- Contras: es una regla implícita. Se mitiga con una línea de ayuda visible solo mientras no se tocó nada, y con una región `aria-live` que anuncia el cambio. Quien quería «todo menos la unidad 1» ya no lo logra con un toque (tilda «Todo», después destilda la unidad: 2 toques). Es un caso raro.

**B. Que nada venga tildado en el portal (igual que la cuenta).**
- Pros: una sola regla en las dos pantallas; tocar «Unidad 1» siempre significa elegirla (1 toque).
- Contras: la invitada que entra por primera vez ve el botón «Generar» apagado y un «Tildá al menos un tema» antes de poder hacer nada; es el primer contacto con la app y es una barrera sin sentido. Rompe `bv-portal`, `bv7`, `cc1` y el test BV5b «todo arranca tildado». Cambia el embudo del piloto: no lo decidiría el consejo.

**C. Atajo explícito por unidad («Solo esta unidad» junto a cada una).**
- Pros: no hay magia; es visible.
- Contras: un botón extra por unidad en un formulario que ya tiene dos niveles de casillas y un «Ver los N temas» por unidad; a 390 con 6 unidades son 6 botones más. Es lo que BW2 sacó cuando reemplazó los chips de alcance («Una unidad», «Un tema») por casillas. No volver a eso.

**Recomendación: A**, más corregir el texto de ayuda según haya datos o no.

### Comportamiento exacto

- Estado nuevo en `PracticarAMedida`: `intacta` (verdadero al montar si `conTema`; falso en la cuenta, donde no cambia nada). Pasa a falso con cualquier cambio de casilla: «Todo», una unidad o un tema.
- Con `intacta`, tocar una unidad deja `elegidos = temas de esa unidad`; tocar un tema deja `elegidos = {ese tema}` y abre su unidad si no lo estaba.
- «Todo el programa» queda en estado intermedio (`indeterminate`, o sea `aria-checked="mixed"` nativo: el `Casilla` ya lo usa) cuando hay algo elegido y no todo. No cambia. Tocarla en intermedio tilda todo (como hoy).
- El renglón «N temas elegidos» pasa a ser región `aria-live="polite"` (sin `role="status"`: la página ya tiene varios `role=status` y los e2e los buscan por rol; un segundo `status` rompería los `getByRole('status')` estrictos).
- Mientras `intacta`, debajo del título va la ayuda `avisoDeFabrica`; al primer toque desaparece y se anuncia `soloLoTocado` en la región viva.

### Texto de ayuda según haya datos (el «Empezamos por los temas que más te cuestan»)

La página ya sabe si hay resultados (`conResultados`). Se pasa a `PracticarAMedida` como `conDatos`.
- Con datos: queda el texto de hoy.
- Sin datos (la invitada nueva, o la cuenta sin diagnóstico): no prometemos «lo que más te cuesta».

### Criterio de aceptación (comprobable)

Test de componente (`practicar-a-medida.test.tsx`, `conTema: true`):
1. Al montar, «Todo el programa» tildado y todas las unidades tildadas (ya existe).
2. Un clic en «Unidad 2»: `onEmpezar` pide solo los temas de la unidad 2; «Todo» queda `indeterminate`.
3. Un clic en «Unidad 2» y otro en «Unidad 1»: pide las dos unidades (suma desde el segundo toque).
4. Tocar «Todo» primero y después «Unidad 2»: igual que hoy (pide solo la 2).
5. «Ver los 2 temas» y un clic en «Decimales»: pide solo ese tema; la unidad queda a medias.
6. Con `conTema: false` nada cambia (la cuenta arranca vacía; tocar una unidad la suma).
7. La línea `avisoDeFabrica` está antes del primer toque y no después; el renglón de temas elegidos tiene `aria-live="polite"`.
8. Con `conDatos: false` el detalle no dice «que más te cuestan».

E2E nuevo (`e2e/p3-16-unidad-en-un-toque.spec.ts`, a 390 y 1280, portal, con la generación simulada como `bw2`): contar clics desde que se ve el formulario hasta tener «Generar» habilitado con solo la unidad 1: **1 clic para una unidad y 2 para un tema** (hoy 2 y 3). Se verifica con `pedidos[0].topics` (solo los de la unidad 1). Si se quiere el criterio «≤ 2 toques a la unidad 1», alcanza de sobra.

### Archivos a tocar

- `components/autodidacta/practicar-a-medida.tsx` (estado `intacta`, `poner` con la regla, ayuda, `aria-live`, prop `conDatos`).
- `app/(app)/autodidacta/[id]/page.tsx` (pasar `conDatos={conResultados}`).
- `lib/textos.ts` (`AUTODIDACTA.practicar`, abajo).
- `components/autodidacta/practicar-a-medida.test.tsx` (los casos de arriba).
- `e2e/` el spec nuevo; ver riesgos.

### Textos nuevos (`AUTODIDACTA.practicar` en `lib/textos.ts`, Borrador para revisar)

```
detalleSinDatos: 'Tildá las unidades o los temas, cuántas preguntas y de qué tipo. Repartimos las preguntas entre lo que elijas.',
avisoDeFabrica: 'Viene todo tildado. Si tocás una unidad o un tema, practicás solo eso.',
soloLoTocado: 'Ahora practicás solo lo que tocaste.',
```
`detalle` (el actual, con «que más te cuestan») queda para `conDatos`. Vocabulario: unidad, tema; nada de «curso».

### Tokens y animación

Sin color ni medida nuevos: todo con las clases que ya usa el formulario (`nota text-texto-suave`, `min-h-11`). Sin animación: el cambio de tildes es instantáneo y la ayuda aparece y desaparece sin transición (evita un salto con movimiento reducido). Si Mauro quiere que la ayuda se desvanezca, usar `Aparecer` de `components/sistema/` (ya respeta `useReducedMotion`).

---

## P3-17 · Que la materia muestre cuánto del programa va firme

**Problema en una línea:** el avance existe pero está al fondo y desglosado por unidad; la persona no tiene una cifra de «cómo voy en la materia».

### Opciones

**A. Una tarjeta «Tu avance» arriba, con una cifra y una barra (recomendada).** Va bajo el encabezado (y bajo «Qué cambió con tu práctica» cuando está), antes de lo demás, en cuenta y en portal, solo con resultados. Muestra «N de M temas en Bien», una barra segmentada, y una línea «N para reforzar · N en Regular · N sin datos». Un enlace «Ver cómo vas en cada unidad» baja al detalle que ya existe.
- Pros: responde la pregunta de un vistazo; reusa el mismo cálculo que el detalle (no hay dos vocabularios); no consulta nada nuevo; no toca el orden del portal (la tarjeta es corta, ~110 px a 390, y «Elegí qué practicar» sigue siendo lo primero que se puede hacer).
- Contras: un h2 más en la página; «Lo que ya sabés / Lo que tenés que reforzar» (listas) quedan cerca y repiten parte del dato. Son vistas distintas (cifra vs. lista de nombres), pero hay que vigilar que el conteo coincida.

**B. Subir `ProgresoPorUnidad` entero.**
- Pros: cero componente nuevo.
- Contras: son tantas tarjetas desplegables como unidades; empuja «Elegí qué practicar» fuera de la primera pantalla en el portal (BV5 y CW3 pusieron la práctica primero a propósito). No da la cifra global.

**C. Mostrar el avance dentro de la lista de «Elegí qué practicar»** (cada unidad con «2 de 5 en Bien»).
- Pros: informa justo donde se decide qué practicar; ayuda a P3-16.
- Contras: sobrecarga el formulario; solo con resultados; cambia los nombres accesibles de las casillas (los `getByRole('checkbox', {name: /Unidad 1/})` siguen valiendo, pero los `getByLabel` exactos no). Lo dejo para una segunda entrega, después de A.

**Recomendación: A.** C como mejora posterior.

### Qué se muestra y con qué datos (sin migración, sin consulta nueva)

- Fuente: `materia.estados` (cada tema con `estado`, `correctas`, `total`; lo arma `estadoPorTema` desde `autodidacta_resultados`, `autodidacta-server.ts:309`) y `materia.unidades`.
- Cálculo: función pura nueva `resumenDeLaMateria(unidades, estados)` en `lib/autodidacta-progreso.ts`. Suma los `resumen` que ya da `progresoPorUnidad` → `{bien, regular, flojo, sinDatos, total}`. Es la misma fuente que el detalle por unidad, así que la suma de las unidades **tiene que** dar la cifra de arriba (test).
- Palabras: «Bien», «Regular», «Flojo», «Sin datos», las de `AUTODIDACTA_PROGRESO.niveles`. «Para reforzar» cuenta **solo Flojo**, igual que `temasAReforzar` y la caja «Lo que tenés que reforzar». Sin porcentaje y sin nota.
- Sin resultados no se dibuja la tarjeta (no se muestra «0 de 16»; el portal ya explica con «Según lo que practicaste hasta ahora» donde corresponde).
- Todo en Bien: «Todos los temas están en Bien…» en lugar de «16 de 16».
- Invitada del portal: la cifra sale de lo que practicó esa sesión. **No** decir que queda guardado (lo dice `GuardarProgreso`, y rozaría pase/cuenta).

### Criterio de aceptación (comprobable)

Unitarios (`lib/autodidacta-progreso.test.ts`):
1. `resumenDeLaMateria` suma por nivel y `total` es la cantidad de temas de las unidades.
2. La suma de `progresoPorUnidad(...).resumen` por unidad es igual al resumen global (no hay dos cuentas).
3. `flojo` del resumen es igual a `temasAReforzar(estados).length`.
4. Temas con el mismo nombre en dos unidades: el resumen cuenta igual que las unidades (documentar el caso).

Componente (`components/autodidacta/resumen-de-avance.test.tsx`):
5. Con 3 de 16 en Bien, texto «3 de 16 temas en Bien»; la barra es `aria-hidden` y la cifra está en texto.
6. Partes de la línea que valen 0 no se dibujan.
7. Sin resultados no renderiza nada.
8. Con `useReducedMotion` verdadero, el ancho no se anima (sin `initial` distinto de `animate`).

Página (`page.test.tsx`) y e2e: con resultados, `data-resumen-de-avance` aparece antes de `[data-practicar-a-medida]` y el enlace lleva a `#progreso-unidades`; sin resultados, no hay tarjeta. A 390 la tarjeta no desborda (sin scroll horizontal) y a 1280 va a ancho de la columna. axe sin violaciones nuevas (`db4-axe-del-portal`).

### Archivos a tocar

- `lib/autodidacta-progreso.ts` (+ su test): `resumenDeLaMateria`.
- `components/autodidacta/resumen-de-avance.tsx` (nuevo; no hay barra ni medidor en `components/sistema/`, lo busqué) (+ test).
- `app/(app)/autodidacta/[id]/page.tsx`: renderizar `<ResumenDeAvance>` entre `</header>` y el bloque `TopeDelBasico`, con `conResultados &&`.
- `lib/textos.ts`: `AUTODIDACTA_PROGRESO.avance`.

### Textos nuevos (`AUTODIDACTA_PROGRESO.avance`, Borrador para revisar)

```
avance: {
  titulo: 'Tu avance',
  // la cifra reutiliza AUTODIDACTA_PROGRESO.resumen(bien, total): «3 de 16 temas en Bien»
  aReforzar: (n: number) => (n === 1 ? '1 para reforzar' : `${n} para reforzar`),
  enRegular: (n: number) => `${n} en Regular`,
  // «sin datos» reutiliza AUTODIDACTA_PROGRESO.resumenSinDatos(n)
  todoEnBien: 'Todos los temas están en Bien. Con repasos cortos se mantienen.',
  verPorUnidad: 'Ver cómo vas en cada unidad',
},
```
La línea se arma con « · » entre las partes que valen más de 0.

### Estructura y clases

`<section aria-labelledby="avance" data-resumen-de-avance class="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4">`, `h2 titulo-m text-texto`, cifra `cuerpo-s font-semibold text-texto`, línea `nota text-texto-suave`, enlace `nota text-accion underline` con foco visible y `min-h-11` en celular.
Barra: contenedor `h-2 overflow-hidden rounded-sm bg-superficie-suave flex` y segmentos con las mismas clases de `ProgresoPorUnidad` (`bg-logrado` Bien, `bg-accion` Regular, `bg-flojo` Flojo, `bg-borde` Sin datos), `aria-hidden="true"`: la información está en texto, no solo en color.

### Tokens y animación

Solo tokens de `app/tokens.css` (`logrado`, `accion`, `flojo`, `borde`, `superficie-*`), ningún literal ni sombra ni degradé (lo exige `tests/sistema-de-diseno.test.ts`). Animación: el ancho de los segmentos entra con Framer Motion (`motion.div`, `animate={{ width }}`, 0,4 s) **solo cuando venimos de una práctica** (`cambios !== null`); si no, pintan fijos. Con `useReducedMotion()` verdadero, sin transición. Contraste: el segmento «Sin datos» sobre `bg-superficie-suave` es débil, por eso la barra es decorativa y el dato va en texto.

---

## Riesgos

**E2E que rompe cada decisión (lo busqué en `e2e/`).**
- Recomendada (P3-16 A): **ninguno de los que destildan «Todo el programa» se rompe**, porque destildar es un toque y saca del estado de fábrica; después `.nth(1).check()` suma la unidad 1 como siempre. Son: `bv-portal.spec.ts:235`, `bv7-recorrido.spec.ts:351`, `com2-practica-del-banco.spec.ts:150`, `com2h-medir-costo.spec.ts:264`, `com5-tope-del-basico.spec.ts:169`, y `bw6-recorrido.spec.ts:217,436,506` (en cuenta: `uncheck()` sobre algo destildado no hace nada). Los comentarios de `com2` y `com5` («sin destildar, `check()` no hace nada») quedan desactualizados y conviene corregirlos.
- Los que se apoyan en que «todo arranca tildado» también valen: `bv7-recorrido.spec.ts:279` (`toBeChecked`), `cc1-primera-pregunta.spec.ts:67`, `cy1-tope-por-hora.spec.ts:108`. Ojo con `toBeChecked` de «Todo el programa» **después** de tocar una unidad: queda intermedio y Playwright lo lee como no tildado; usar `toBeChecked({ checked: false })` o mirar `indeterminate`.
- Si se eligiera B (nada tildado en el portal) se rompen `bv7:279`, `cc1:67` (tiene que tildar primero), `bv-portal.spec.ts:215` y los de `com2`/`com5` que parten de «todo tildado y pidiendo el programa entero», más el test BV5b de `practicar-a-medida.test.tsx:188-201`. Por eso no la recomiendo.
- Unitarios existentes de `practicar-a-medida.test.tsx` (BV5b, líneas 184-252): todos tocan «Todo» antes de una unidad; siguen verdes.
- P3-17: agrega un `h2` y una región. Revisar `page.test.tsx`/`page.cw3.test.tsx` por cuentas de headings, y la regresión de axe `db4` (orden de títulos). El `data-resumen-de-avance` no interfiere con `data-practicar-a-medida`.
- Una sola corrida de Playwright a la vez: el spec nuevo se corre cuando termine la regresión actual, no antes.

**Costo.**
- P3-16 A **no cambia el tamaño de la generación**: la cantidad (5 en el portal, 10 en la cuenta) y los tipos (con «Respuesta corta» destildada en el portal, COM9c) siguen igual. Lo que cambia es **cuántas pedidas tocan una sola unidad**: pasa a ser más fácil elegir una, así que esperable más demanda concentrada en pocos temas. Con el banco por programa (COM2, 15 preguntas por tema por lote de unidad) eso favorece los aciertos del banco mientras la unidad esté armada, y los agota antes por tema si no. Hay que mirarlo en `com2h-medir-costo` (fases antes/después), sin cambiar el tope.
- Si en cambio se decidiera que por defecto se practique **menos** (B, o bajar la cantidad), baja el gasto pero también las prácticas iniciadas del piloto; si **más** (subir la cantidad de fábrica), sube el gasto por invitada. Ninguna de las dos está en esta propuesta.
- P3-17 no hace llamadas a la IA ni consultas nuevas: usa lo que la página ya trae. Cero costo directo.

## Lo que el consejo no decide (marcado)

- **Cupos y pases:** «Todo el programa» tildado por defecto y la cantidad inicial son, en el portal, **una palanca de costo del piloto gratis**. P3-16 A no los mueve, pero cualquier cambio de la cantidad o de los tipos por defecto es una decisión de Mauro (cupos/costo), no de diseño.
- **Textos legales y promesas de guardado:** la tarjeta de avance de la invitada no debe decir que su progreso «queda guardado» ni mencionar pase o cuenta; eso lo dicen `GuardarProgreso` y el bloque del pase, y rozan lo que decide Mauro.
- **Precios:** nada de lo propuesto los toca.

## Los 3 cambios de mejor impacto/esfuerzo

1. **P3-16 A: el primer toque elige solo eso (portal).** Esfuerzo bajo (un estado y una regla en `poner`, 6 tests). Impacto alto: quita el gesto que frena a la invitada nueva sin tocar el costo ni los e2e que ya destildan.
2. **Texto de ayuda honesto sin datos** (`detalleSinDatos` + `conDatos`). Esfuerzo mínimo (una prop y una clave). Impacto medio: deja de prometer «lo que más te cuesta» a quien todavía no practicó.
3. **P3-17 A: tarjeta «Tu avance» arriba.** Esfuerzo medio-bajo (una función pura de suma, un componente de ~40 líneas, sin consultas). Impacto alto: la materia pasa a decir cuánto va firme sin cambiar el orden de lo que se puede hacer.

---

## Decisión del consejo (22/12): lead, ux-ui y revisor

**P3-16. C298.** Se aprueba la variante del revisor y no la A de la propuesta. Es reversible.
- «Todo el programa» es un **estado propio**.
  - Mientras está tildado, las unidades y los temas se ven **destildados**: los cubre «Todo».
  - Tocar una unidad o un tema lo tilda y destilda «Todo» solo. Cada casilla hace lo que dice y no hay ningún estado oculto.
  - Llegar a una unidad cuesta 1 toque, y a un tema 2.
  - «Generar» sigue habilitado de entrada.
  - El conteo «N temas elegidos» con «Todo» tildado sigue mostrando todos.
- La región `aria-live` que anuncia el cambio está **siempre montada**.
- **Ayuda sin datos (`detalleSinDatos`).** Se reescribe para el portal, donde todo viene tildado, con un texto del estilo «Viene todo el programa; sacá lo que no quieras o elegí solo una unidad». En la cuenta, que arranca vacía, queda el texto de la propuesta. Va como Borrador «para revisar» de Mauro.
- **Se descarta** la variante A, el estado «intacta» de un solo uso, y el radio «Todo» / «Elegir», porque rompe unos 8 e2e y no ahorra toques.

**P3-17. C299.** Se aprueba la tarjeta «Tu avance», con estos cambios.
- La cuenta global sale de **los temas actuales de las unidades** (`progresoPorUnidad`), no de `temasAReforzar(estados)`. El criterio 3 cambia a «la suma por unidad es igual a la cifra global».
- La cifra de «sin datos» se alinea con `data-sin-evaluar`: o es la misma definición, o el texto aclara cuál es cuál. No pueden quedar dos números distintos con el mismo nombre en la pantalla.
- **Orden de la página:**
  - **en el portal**, la tarjeta va **después** de «Elegí qué practicar», para no bajarlo (BV5 y CW3 lo pusieron primero);
  - **en la cuenta**, va bajo el encabezado.
- Los textos nuevos («Tu avance», «para reforzar», «Con repasos cortos se mantienen») van como Borrador «para revisar» de Mauro. La promesa pedagógica de la última frase la mira él.
- Que no diga que el progreso «queda guardado».

**Lo que no decide el consejo.** Si «Todo» tildado tiene que seguir siendo lo que trae el portal por defecto es una palanca de costo del piloto, así que es de Mauro. No se cambia: se mide en la próxima corrida de `com2h`.
