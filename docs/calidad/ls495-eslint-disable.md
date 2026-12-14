# LS495 · Los `eslint-disable` del código

Alcance: `app/`, `lib/`, `components/`, `hooks/` (sin tests). Había 41; siguen siendo 41, pero todos con motivo en la misma línea y con un tope que solo baja (`tests/eslint-disable.test.ts`).

## Resultado

| Regla | Cant. | Veredicto |
|---|---|---|
| `react-hooks/set-state-in-effect` | 25 | Se revisó cada uno: **ninguno es «derivar estado de una prop o de otro estado»**. Todos sincronizan con algo externo y quedan con su motivo (ver abajo). Pasarlos a render cambiaría la hidratación o lo que se ve |
| `react-hooks/exhaustive-deps` | 4 | Ningún bug de cierre viejo; los 4 son intencionales y quedaron comentados (dos no tenían motivo: ahora lo tienen) |
| `@typescript-eslint/no-explicit-any` | 8 | Siguen: tiparlas obliga a reescribir el consumo de filas SQL sin tipo, o (`leerCuerpoJson`) a castear en ~100 rutas. Tres no tenían motivo: ahora sí |
| `@next/next/no-location-assign-relative-destination` | 3 | Verificadas: recargas completas a propósito. Dos no tenían el motivo en la línea: agregado |
| `@next/next/no-img-element` | 1 | Verificado: `ImageResponse` (satori) necesita un `<img>` común. Motivo agregado |

### `set-state-in-effect` (25), por qué ninguno se deriva

- **Lectura de `localStorage` / `sessionStorage` / `window.location` solo en el cliente, después de hidratar** (leerlos en render rompe la hidratación): `autodidacta/page`, `autodidacta/[id]/page`, `pase-con-codigo`, `primera-vez`, `buscador-de-alumnos`, `calendario-de-examenes` (también `matchMedia`), `demo-guiada` ×2, `ficha-alumno`, `mis-alumnos`, `panel-del-docente` ×2, `bienvenida`, `quiz-atajos`, `recorrido`. Son sincronización con un sistema externo.
- **Reloj** (se recalcula «hace cuánto» contra la hora de ahora cuando llegan datos): `en-vivo`, `rindiendo-ahora`.
- **Espejo de lo escrito en `localStorage`**, o un recuerdo que sobrevive al cambio de `queToca`: `primeros-pasos` ×2.
- **Marcas de montaje o hidratación a propósito**: `trabajo-practico` («ya se montó», para que la región viva exista antes del aviso), `link-de-grupo` (el botón se habilita al hidratar).
- **Respuesta de un fetch o un dato que llega async**: `historial-cliente` (abre el intento que pide la URL cuando llegan los datos), `banco-de-preguntas` (la clave del pedido y las facetas salen del mismo pedido; derivarlo mandaría un filtro distinto), `revisar-cuestionario` (el anuncio conserva lo último leído hasta que vence la espera; derivarlo cambia qué lee el lector de pantalla).
- **Sin `IntersectionObserver` en el navegador**: `video-del-reel`.

Mover cualquiera de ellos a render o a `key` puede cambiar un parpadeo, el orden de aparición o lo que se anuncia: se dejaron como están, como pedía el ítem.

### `exhaustive-deps` (4)

- `autodidacta/[id]/page` ×2: `[id, version]` (usoElInicial e inicial solo cuentan la primera vez; ya tenía motivo) y `[materia]` (`empezar` se redeclara en cada dibujo y el pedido de `temaPedido` se consume una vez).
- `trabajo-practico`: `[]` con `pedido` como candado; `post`, `temas` y `tipoDeTrabajo` son los del primer dibujo.
- `recorrido`: sin dependencias, mide el globo en cada dibujo (ya tenía motivo).

## Guardia

`tests/eslint-disable.test.ts` (texto, sin AST: son comentarios):
1. cada `eslint-disable` lleva ` -- motivo` (12 caracteres o más) en la misma línea;
2. ninguno vale para todo el archivo ni deja de nombrar la regla;
3. el total por regla es igual al tope (25 / 4 / 8 / 3 / 1): si sube, rompe; si baja, hay que bajar el tope.

Antes de este cambio 9 líneas no tenían motivo y el test las habría marcado.

## Cambios

Solo comentarios (el código ejecutable no cambió) en: `app/(app)/autodidacta/page.tsx`, `app/(app)/autodidacta/[id]/page.tsx`, `app/icono-pwa/[variante]/route.tsx`, `components/alumno/mis-aulas.tsx`, `components/alumno/primera-vez.tsx`, `components/autodidacta/trabajo-practico.tsx`, `lib/cuerpo-json.ts`, `lib/repaso-server.ts`, `lib/tarea-alumno-server.ts`; más el test nuevo.
