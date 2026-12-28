# Tanda L34 · El portal del instituto: empezar con un toque (28/12)

**De dónde sale:** de un recorrido de ux-ui por `/i/instituto-demo` como invitada, a 390 y 1280 px, en claro y en oscuro. Las capturas están en el scratchpad (`portal-ux/`).
- En el portal no se coló nada de L30 ni de L33: el formulario sigue desplegado.
- **Sin migraciones ni IA.** Textos nuevos en Borrador (L34).

## Decisiones del consejo

### C483 · En el portal no se dice «Cuenta como una de tus prácticas gratis»
- **Qué cambia:** la frase sale solo si hay un límite real: `!conTodo && acceso.quedan.practica !== null`.
- **Por qué:** el portal no tiene límite (`SIN_LIMITE`), y la frase hace creer que las prácticas se acaban. Con el tope del básico prendido, la frase sigue.

### C484 · El primer día, empezar está a un toque
- **Qué cambia:** con tema elegido y sin datos todavía, va un botón principal bajo la descripción de «Elegí qué practicar»: «Empezar con 5 preguntas». Genera con lo que ya está marcado.
- **El «Generar» de abajo:** pasa a secundario en ese estado, para que quede un solo principal.
- **Por qué:** hoy «Generar» queda a casi dos pantallas a 390 y a una a 1280, aunque ya está todo elegido.
- **Para Mauro:** es un cambio de la primera vista del portal y es reversible.

### C485 · Trabajo práctico sin red: se puede reintentar
- **Qué cambia:** si falla al armar, el botón principal es «Probar de nuevo» y el «Volver a la materia» duplicado se va.
- **Condición previa:** el reintento no puede descontar dos prácticas. Si hoy las descuenta, el reintento no se agrega y queda un solo «Volver».
- **Alcance:** vale también para autodidacta (el componente es compartido).

### C486 · El tope del básico en el portal dice qué pasó
- **Qué cambia:** con `portal`, la caja «Para sacar el pase…» trae el motivo («Usaste las 4…»). El motivo no se repite junto a «Generar», y el foco va a la caja.

### C487 · `yaRindio` no corre en el portal
- **Qué cambia:** `const yaRindio = !portal && examenYaPaso(dias)`, revisando cada uso.
- **Por qué:** la invitada no tiene fecha de examen. Si alguna vez tuviera una pasada, se quedaría sin ningún botón principal.

### C488 · Una sola frase sin red
- **Qué cambia:** el cuestionario y el trabajo práctico usan la misma frase de «sin conexión».

## Ítems

### L34-a · La materia en el portal (C483, C484, C486 y C487)
- **Archivos:**
  - `app/(app)/autodidacta/[id]/page.tsx` y sus tests;
  - `components/autodidacta/practicar-a-medida.tsx` y `components/autodidacta/tope-del-basico.tsx`, con sus tests;
  - `lib/textos.ts`: `empezarYa`, en Borrador L34.
- **Aceptación:**
  - un test por decisión;
  - en el portal, un solo principal el primer día;
  - fuera del portal, nada cambia (los tests de L30 y L33 siguen en verde).
- **Verificación:** `npx vitest run "app/(app)/autodidacta" components/autodidacta tests/contraste-de-estados.test.ts tests/sistema-de-diseno.test.ts tests/textos-sin-uso.test.ts tests/voseo.test.ts tests/titulos-de-pagina.test.ts --maxWorkers=1`, `tsc` y **`npx vitest run tests --maxWorkers=2`** (las guardias de fuente).

### L34-b · El trabajo práctico y la frase sin red (C485 y C488)
- **Archivos:**
  - `components/autodidacta/trabajo-practico.tsx` y su test;
  - la ruta que arma el trabajo práctico, solo si hace falta para no descontar dos veces, y su test;
  - `lib/textos.ts`.
- **Aceptación:**
  - un test de que el reintento no descuenta dos prácticas, o que no hay reintento si las descontaría;
  - la frase sin red es una sola.
- **Verificación:** `npx vitest run components/autodidacta "app/api/autodidacta" tests/textos-sin-uso.test.ts tests/voseo.test.ts --maxWorkers=1`, `tsc` y `npx vitest run tests --maxWorkers=2`.

## Archivos en común
- `lib/textos.ts`: a y b tocan bloques distintos.
- **Orden de integración:** a, b.

## Para B (`para-equipo-b.md`)
- Una cuenta que entra por el portal ve «Me preparo solo» completo: primero la fecha, después el diagnóstico, y la práctica plegada.
- La invitada lo ve al revés: primero la práctica y el diagnóstico al final.
- El cambio se nota al guardar con Google. Lo anotamos; no es un error.

## L34-c · Lo que pidió la revisión (C489 y C490)

### C489 · «Probar de nuevo» solo cuando seguro que no se cobró
- **El problema:** si la respuesta se pierde con el servidor ya terminado, el uso queda contado, y un reintento contaría otro.
- **Qué hace el cliente** según la falla:

  | Falla | Qué ofrece |
  |---|---|
  | El pedido no salió (`navigator.onLine === false` al empezar) | «Probar de nuevo» |
  | El servidor contestó un error que no es 402 ni sesión vencida | «Probar de nuevo» |
  | La red se cortó con el pedido en vuelo | Solo el aviso y «Volver a la materia», como hoy |
  | 402 (pase o tope del básico) | Sin reintento |
  | 401 (sesión vencida) | Sin reintento |

- **El 402 del trabajo práctico** manda `codigo: 'pase'`.
- **El comentario** «pedirlas de nuevo después de una falla no cuenta dos» se corrige: no cubre la respuesta perdida.
- **Para revisar:** la idempotencia real, con una clave del intento, pide una migración.

### C490 · Cambiar a «Trabajo práctico» no hace saltar el formulario
- **El botón de arriba:** se queda con el texto de armar el trabajo práctico, y genera con el mismo handler que el de abajo.
- **`desdeArriba`:** vuelve a `false` al cambiar de tipo.

### Ítem L34-c
- **Archivos:**
  - `components/autodidacta/trabajo-practico.tsx` y sus tests;
  - `app/api/autodidacta/[id]/trabajo-practico/route.ts` y su test;
  - `components/autodidacta/practicar-a-medida.tsx` y su test;
  - `lib/textos.ts`.
- **Aceptación:** un test por fila de la tabla de C489, y uno de C490.
- **Verificación:**
  - `npx vitest run components/autodidacta "app/api/autodidacta" "app/(app)/autodidacta" --maxWorkers=2`;
  - `npx vitest run tests --maxWorkers=2`;
  - `tsc`;
  - `npx eslint` sobre los archivos tocados.
