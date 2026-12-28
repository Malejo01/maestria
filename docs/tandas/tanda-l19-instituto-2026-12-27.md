# Tanda L19 · El portal y el admin del instituto (27/12)

**De dónde sale:** de leer el código del portal (`app/(portal)/i`, `components/portal`), de `/admin/instituciones`, de `/admin/programas` y de la nota 10 de B (`para-equipo-a.md`, en `loopB3/integracion`). Es el foco 2 del encargo del 19/12, más el tramo de «Me preparo solo» que pasa por el portal (foco 1).

**Condiciones:** rama `loop9/pre`, sin migraciones y sin IA. Los textos nuevos van en Borrador (L19).

## Decisiones del consejo

- **C399 · alcance.** Entran a, b, c y d.
  - **Por qué:** L14 a L18 fueron del lado docente y de la alumna, y lo institucional quedó atrás. Antes del piloto, el admin y la portada tienen que avisar lo que hoy callan.
  - **Quedan afuera:**
    - L16-c, porque espera EQC14.5 en `main`.
    - Las notas 3, 9 y 15 de B, que ya están resueltas.
    - La nota 6 de B, que ya cubren CX2 y L10-2.
- **C400 · L19-a.** Cuatro cambios:
  - El error de abrir una materia sale junto a esa materia; el de «¿No sos vos?» sigue arriba.
  - La materia dice «Abriendo…» hasta que cambia la pantalla.
  - Si no llega el texto del servidor, el mensaje es «No pudimos armar tu materia…».
  - En «Pedí tu materia», un 429 de la entrada muestra el texto del servidor y no «Ya pediste 3 materias hoy». En el wifi de un instituto la IP es compartida.
- **C401 · L19-b.** A toma la nota 10 de B en sus ocho botones de Google, con `useEntrarConGoogle`.
  - `AvisoDeAvanceEnElNavegador` cambia por dentro, no sus props; así `results-screen.tsx`, que es de B, no se toca.
  - Hay un único texto nuevo, «Ver tus cursos», para la docente que abre su propio curso. Va fuera de `consentimiento`, así que la versión del consentimiento no cambia.
  - «Ya tengo cuenta» vuelve al paso de carrera y año.
- **C402 · L19-c.** Prender el portal sin materias se avisa, pero no se frena; el aviso se puede sacar sin costo.
  - El resumen sale de lo guardado.
  - Cada bloque del editor muestra su aviso y su error en ese mismo bloque.
- **C403 · L19-d.** La página del programa dice en qué portal está y si ahí se ve. El aviso de publicar y el diálogo de archivar lo mencionan.
  - Los textos aprobados no cambian: se suman variantes.
  - **Por qué:** un pedido del portal nace asignado a su instituto (`lib/pedido-de-materia-server.ts:81-83`).

## Ítems

### L19-a · La portada responde al tocar una materia, y «Pedí tu materia» dice bien el error

**Problema:**
- `components/portal/portada.tsx:54` y `:77-95`: `armando` es un `ref` y no un estado, y se suelta apenas vuelve el POST.
- `:166-170`: el error sale arriba de todo; a 390 queda fuera de la pantalla.
- `:87` y `:91`: el fallback es «No pudimos entrarte».
- `components/portal/pedir-materia.tsx:84-86`: un 429 de `/entrar` muestra `topeInvitado`. El tope es de 150 entradas por hora y por IP (`lib/tope-de-escrituras.ts:101`).
- `:104-105`: sin red, el mensaje no distingue el caso.

**Solución:**
- Un estado `abriendo` (slug o null). La materia tocada dice «Abriendo…» y tiene `aria-busy`; las demás quedan deshabilitadas. El estado se suelta con un error o con `pageshow` persistido.
- El error va en el `<li>` de la materia, con `role="alert"` y `aria-describedby`. El fallback es `PORTAL.errores.noSePudo`.
- En `pedir-materia`:
  - un 429 de la entrada muestra `error` o `PORTAL.errores.tope`;
  - el `catch` usa `mensajeDeFalla(causa, T.errores.red, SIN_CONEXION_L18)`.

**Archivos:**
- `components/portal/portada.tsx`, `lista-de-carreras.tsx` y `pedir-materia.tsx`.
- En `lib/textos.ts`, solo `PORTAL.portada.abriendo` y `PEDIR_MATERIA.errores.sinRed`.
- Tests nuevos `portada.l19a.test.tsx` y `pedir-materia.l19a.test.tsx`. No se tocan `portada.test.tsx` ni `portada.l13b.test.tsx`, que son de b.

**Criterio de aceptación:**
- Con un `fetch` que no resuelve: «Abriendo…» y `aria-busy`, y un segundo toque no vuelve a llamar.
- Después de un 200, «Abriendo…» se mantiene; después de un error, se suelta.
- Con un 500 con `{ error }`, el texto sale en el `<li>` y el botón lo apunta con `aria-describedby`.
- Con un 502 sin cuerpo: `noSePudo`. Con `TypeError('Failed to fetch')`: `sinRed`.
- El error de «¿No sos vos?» sigue arriba.
- Un 429 de `/entrar` muestra `tope` y nunca `topeInvitado`; un 429 de `/pedir-materia` sigue con `topeInvitado`. Sin red, el texto de L18.

**Verificación:** `npx vitest run components/portal "app/(portal)/i" tests/regiones-vivas-montadas.test.ts tests/textos-sin-uso.test.ts tests/voseo.test.ts tests/sistema-de-diseno.test.ts tests/a-reforzar-alumno-a.test.ts`

**Riesgos:** los e2e `bv-portal`, `cw3`, `db4` y `com1` buscan materias por nombre.

### L19-b · Entrar con Google sin salir de la app (nota 10 de B), y la docente en su propio curso

**Problema:** `signIn('google')` se llama directo en ocho lugares; sin red, el navegador cae en la página de error de Auth.js. Son:
- `components/portal/entrar-al-portal.tsx:95`;
- `components/portal/sumarse-al-curso.tsx:85-91`;
- `components/portal/guardar-al-volver.tsx:60-64`;
- `components/autodidacta/guardar-progreso.tsx:33-37` y `:62-66`;
- `components/autodidacta/tope-del-basico.tsx:24-28`;
- `components/alumno/pases-del-instituto.tsx:66-70`, que es de A (COM4d);
- `app/(publica)/preparar/entrar-con-google.tsx:41`.

Hay dos problemas más:
- `entrar-al-portal` pierde el paso en el que estaba la persona.
- En `sumarse-al-curso.tsx:103-107`, la docente que abre su propio curso no tiene salida.

**Solución:**
- Los ocho pasan a `useEntrarConGoogle(callbackUrl, antes)`. Lo que hoy corre antes de `signIn` pasa a `antes`.
- Mientras abre, el botón dice `INGRESO.abriendoGoogle` y está deshabilitado. Sin red, aparece `<p role="alert">` con `SIN_CONEXION_L18`.
- En `/preparar` se conserva el `<Link>` de respaldo.
- La vuelta de `entrar-al-portal` es `/i/<slug>` con solo `carrera` y `anio`, armada con `URLSearchParams`.
- En el caso de su propio curso, «Ver tus cursos» lleva a `/teacher/institucion/cursos`.
- Guardián nuevo `tests/entrar-con-google-sin-red.test.ts`: no se permite `signIn('google'` directo en `components/portal/**`, `components/autodidacta/**`, `components/alumno/pases-del-instituto.tsx` ni `app/(publica)/preparar/**`.

**Archivos:**
- Los ocho componentes y sus tests.
- En `lib/textos.ts`, solo `CURSOS_INSTITUTO.sumarse.verTusCursos`.
- Los mocks de `next-auth/react` de `portada.test.tsx` y `portada.l13b.test.tsx`.
- El guardián.

**Criterio de aceptación:**
- En los ocho, con `getProviders` en orden:
  - se llama `signIn('google', { callbackUrl })` con la vuelta de hoy;
  - `antes` corre primero (`invocationCallOrder`).
- Con `getProviders` que falla: no se llama `signIn`, aparece el texto de L18 y el botón vuelve a estar habilitado.
- Un doble toque no llama dos veces.
- `/i/demo?carrera=otras&anio=2` vuelve igual; otras claves no viajan.
- La docente en su propio curso ve «Ver tus cursos» con su `href`.
- El guardián falla con un `signIn('google'` directo.

**Verificación:** `npx vitest run components/portal components/autodidacta/guardar-progreso.test.tsx components/autodidacta/tope-del-basico components/alumno/pases-del-instituto.test.tsx "app/(publica)/preparar" components/results-screen-cd56.test.tsx tests/entrar-con-google-sin-red.test.ts tests/regiones-vivas-montadas.test.ts tests/textos-sin-uso.test.ts tests/voseo.test.ts`

**Riesgos:**
- Se suma una lectura de `getProviders`.
- Los tests tienen que esperar `signIn` con `await waitFor`.
- En `sumarse-al-curso`, `antes` no puede leer una `sesion` vieja.

### L19-c · El editor del instituto dice qué ve quien abre el link

**Problema:**
- `components/admin/instituciones/editor-de-institucion.tsx:181`: se puede prender el portal sin materias, y nadie avisa.
- `:317`: los borradores no tienen un total.
- `:184-201`: el link no se puede abrir.
- `:364-369`: los avisos salen al pie.
- `app/admin/instituciones/[id]/page.tsx:120`: los programas no llevan `anio`.

**Solución:**
- Función pura `loQueVeElPortal({ programas, asignados })` en `lib/portal-institucion.ts`, que devuelve `{ visibles, noSeVen, otrasMaterias }`.
- Arriba de «Portal», el bloque «Qué ve quien abre el link»:
  - cuántas se ven;
  - el aviso de C402;
  - las que no se ven y las que caen en «Otras»;
  - los cambios sin guardar.
- El botón «Abrir el portal» (`target="_blank" rel="noopener"`), solo con la llave del portal y la variable global prendidas. La variable llega como prop.
- Una región `role="status"` siempre montada, con `empty:sr-only`, y un `role="alert"` por sección.

**Archivos:**
- `components/admin/instituciones/editor-de-institucion.tsx` y su test.
- `app/admin/instituciones/[id]/page.tsx` y su test.
- `lib/portal-institucion.ts` y su test.
- `ADMIN_INSTITUCIONES.resumen` en `lib/textos.ts`, después de `llave`.

**Criterio de aceptación:**
- `loQueVeElPortal`:
  - 2 publicados y 1 sin año: `{ 2, 0, 1 }`;
  - un borrador y un archivado: `noSeVen: 2`;
  - lo que no está asignado no cuenta.
- Editor:
  - con el portal prendido y 0 materias, aparece el aviso;
  - con 1, «Se ve 1 materia.» y sin aviso;
  - un tilde sin guardar muestra la línea de cambios y no cambia el conteo.
- Cada aviso y cada error está dentro de su `section`.
- «Abrir el portal» tiene `href="/i/<slug>"` y solo aparece con las dos llaves. LS473.

**Verificación:** `npx vitest run components/admin/instituciones app/admin/instituciones lib/portal-institucion.test.ts tests/regiones-vivas-montadas.test.ts tests/nombres-con-contexto.test.ts tests/textos-sin-uso.test.ts tests/voseo.test.ts tests/sistema-de-diseno.test.ts`

**Riesgos:**
- Las regiones vivas tienen que nacer vacías.
- `ProgramaParaAsignar` suma `anio`.
- Los e2e `admin` y `cy2` pueden buscar «Listo.».

### L19-d · El programa dice en qué portal está

**Problema:**
- `app/admin/programas/[clave]/page.tsx:120-148`: no dice si el programa está en un instituto.
- `components/admin/editor-de-programa.tsx:136-140`: dice «Publicado. Ya podés pasar el link.».
- El diálogo de archivar (`lib/textos.ts:4772-4773`) no menciona la portada.
- La lista (`app/admin/programas/page.tsx:74-90`) no dice el instituto.

**Solución:**
- `portalDelPrograma(programaId)` en `lib/portal-institucion-server.ts`, con un JOIN. Sin la 074, devuelve null.
- La página lo lee con `catch → null` y pasa `portal`, con `visible = portalActivo && portalGlobalActivo()`.
- Una línea `PROGRAMAS_ADMIN.portal` debajo del `h1`, con cuatro variantes y su enlace: «Ver X» o «Asignarlo a un instituto».
- Publicar con portal muestra `publicadoEnPortal(X)` o `publicadoPortalApagado(X)`.
- El diálogo de archivar con portal suma `archivarEnPortal(X)`.
- La lista muestra «Portal: X», con una sola llamada a `institutoDeLosProgramas()` (`catch → {}`).

**Archivos:**
- `app/admin/programas/[clave]/page.tsx` y `app/admin/programas/page.tsx`, con sus tests.
- `components/admin/editor-de-programa.tsx` y su test.
- `lib/portal-institucion-server.ts` y su test.
- En `lib/textos.ts`, solo dentro de `PROGRAMAS_ADMIN`.

**Criterio de aceptación:**
- `portalDelPrograma`: null sin la 074, y filtra por id.
- La línea sale en sus cuatro variantes; si la lectura falla, la página se dibuja sin ella.
- Publicar con el portal visible dice «Publicado. Ya se ve en el portal de Instituto Demo.». Con el portal apagado, la variante; sin portal, el de hoy.
- El diálogo de archivar suma la línea solo con portal.
- La lista dice «Portal: Instituto Demo», con una sola llamada; si falla, las filas quedan sin línea.
- `archivarDetalle` y `publicado` quedan iguales.

**Verificación:** `npx vitest run app/admin/programas components/admin/editor-de-programa lib/portal-institucion-server.test.ts tests/textos-sin-uso.test.ts tests/voseo.test.ts tests/nombres-con-contexto.test.ts tests/sistema-de-diseno.test.ts`

**Riesgos:**
- Faltan los mocks en los tests de las páginas.
- Los e2e `br1` y `com2g` miran el aviso de publicar.

## Archivos en común y reparto

- **`lib/textos.ts`:** cada ítem escribe solo en su bloque:
  - a en `PORTAL` y `PEDIR_MATERIA.errores`;
  - b en `CURSOS_INSTITUTO.sumarse`;
  - c en `ADMIN_INSTITUCIONES.resumen`;
  - d en `PROGRAMAS_ADMIN`.

  Ninguno escribe al final de su bloque.
- **a y b:** b actualiza los mocks de los tests de la portada que ya existen; a escribe en archivos nuevos.
- **Orden de integración:** a, b, c, d. Al final, `npm test` completo y `npm run build` en local.

## Para Mauro

1. **C402:** prender el portal sin materias avisa, pero no frena. ¿Preferís que no deje prenderlo?
2. **Los pedidos del portal nacen asignados a su instituto**, así que publicarlos los muestra en esa portada en el acto (ya era así; L19-d lo dice). ¿Hace falta pedir confirmación?
3. **Textos en Borrador (L19):**
   - `PORTAL.portada.abriendo`;
   - `CURSOS_INSTITUTO.sumarse.verTusCursos`;
   - `ADMIN_INSTITUCIONES.resumen`;
   - en `PROGRAMAS_ADMIN`: `portal` y las variantes de publicar, de archivar y de la lista.

## Para B

- L19-b atiende la nota 10 en los ocho botones de A.
- `AvisoDeAvanceEnElNavegador` cambia por dentro, no sus props. Un test de B que haga clic ahí tiene que sumar `getProviders` a su mock de `next-auth/react`.

## Revisión de a, c y d (27/12)

No hay bloqueantes. Los ajustes van como C404.

### Ajustes (C404)

- **L19-a**
  - Mientras se abre una materia, «Volver», los pasos y el buscador quedan deshabilitados.
  - `popstate` suelta «Abriendo…».
  - El diálogo de entrada no se rehabilita después de un 200.
  - El nombre accesible sale de `textos`.
  - Sin opacidad en los botones deshabilitados (LS171).
  - Una región viva anuncia «Abriendo…».
- **L19-c**
  - Una variante para cuando el portal global está apagado.
  - El conteo se dice en condicional («Se vería(n)…») cuando el portal está apagado.
  - Dos avisos temporales separados.
  - «Abrir el portal» avisa que abre en otra pestaña.
- **L19-d**
  - Se cortan los nombres largos de instituto.
  - Cada `catch` registra su falla con `captureRouteFailure`.
  - La línea del portal entra en la descripción del diálogo.

### Para Mauro

- **L19-d:** si un borrador está en un portal apagado, la línea dice solo que el portal está apagado; no avisa que además falta publicarlo. ¿Alcanza así?
- **L19-c:** con el portal apagado, el conteo pasa a condicional («Se verían N materias»). Queda para revisar.
