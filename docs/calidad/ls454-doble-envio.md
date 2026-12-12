# LS454 · Doble envío

## Qué se barrió

Todos los manejadores `async` de `components/` y `app/` que mandan algo al servidor (POST, PUT, PATCH, DELETE): 122 en total. Se miró, en cada uno, si algo lo traba **antes de su primer `await`** (en el mismo evento, no en un efecto).

Ya estaban protegidos 104 (patrón de estado: `setCreando(true)`, `setOcupada(id)`, `if (enCurso) return`, etc., con el botón `disabled`; es lo que hicieron `aprobar-doble-envio`, LS359, LS371 y LS377). Los 18 restantes: 4 eran un hueco real (se arreglaron), 2 son funciones de red que se traban en quien las llama (se le puso una ref a ese llamador) y 12 son excepciones con motivo en la guardia.

## Patrón común

`hooks/use-envio-unico.ts` · `useEnvioUnico()` devuelve `{ enviar, ocupado }`.

- `enviar(accion)` corre la acción y, hasta que termine, ignora cualquier otro `enviar`. La traba es una ref que se pone en el mismo evento; el `useState` solo no alcanza si los dos clics caen antes de volver a dibujar.
- `ocupado` es el espejo para dibujar: `disabled`, `aria-busy` y el texto de estado.
- Se destraba siempre (`finally`), también si la acción tira.
- Devuelve `undefined` si ignoró el pedido.

Los botones que ya tenían estado propio y `disabled` no se tocaron: funcionan, y cambiarlos era riesgo sin ganancia.

## Lo que se arregló

| Dónde | Qué pasaba | Arreglo |
| --- | --- | --- |
| `components/docente/armar-diagnostico.tsx` · «Generar» | Sólo `disabled` con el plan vacío: dos clics armaban dos diagnósticos (cada uno gasta IA) | `enviar` + `disabled`/`aria-busy` con `ocupado` |
| `components/quiz-pista.tsx` · «Pedir una pista» | El botón se apagaba al dibujar; el segundo clic llegaba antes | `enviar` + `ocupado` |
| `app/(app)/autodidacta/page.tsx` · «Volver a la lista» | Sin traba ni `disabled`: dos PATCH | `enviar` + `disabled`/`aria-busy` |
| `components/explanation-modal.tsx` · revancha | Dependía del estado `loading` | ref `pidiendoRevancha`, se suelta en `finally` |
| `components/subject-content.tsx` · `handleStartQuiz` | El diálogo de modo se cierra recién al dibujar | ref `arrancando`, `finally` |
| `app/(app)/practicar/practicar-cliente.tsx` · `handleStartQuiz` | Sólo `setIsGenerating(true)` | ref `arrancando`, `finally` |

El texto «Guardando…» / «Generando…» ya existía en cada pantalla que lo tenía; no se agregaron textos nuevos.

## Tests

- `hooks/use-envio-unico.test.tsx` (nuevo): dos `enviar` en el mismo evento corren una vez; si falla, se destraba.
- Doble clic, rojo antes del arreglo y verde después. Los dos clics van dentro de un solo `act`, o sea antes de que React vuelva a dibujar (más estricto que un doble clic real):
  - `components/docente/armar-diagnostico.doble-envio.test.tsx` (un POST; si falla se puede reintentar)
  - `components/quiz-pista.doble-envio.test.tsx` (un POST)
  - `app/(app)/autodidacta/page.test.tsx` (un PATCH)
- Ya existentes que cubren otros botones: `aprobar-doble-envio`, `crear-grupo`, `resumen-de-pago`, `link-de-grupo`, `pase-con-codigo`, `results-screen-volver-atras`, `mandar-practica`.

## Guardia

`tests/envio-sin-guardia.test.ts` + `tests/lib/envio-sin-guardia.ts` (analizador con la API de TypeScript, como el de LS392). Un manejador `async` que manda con POST/PUT/PATCH/DELETE y no se traba antes del primer `await` falla, salvo que esté en `EXCEPCIONES` con su motivo. La lista sólo se achica: si una excepción deja de ser hallazgo, también falla.

Cuenta como traba: `setX(algo)` con algo que no sea `null`/`false`/`undefined` (ni los setters de aviso: `setError`, `setMensaje`…), `ref.current = …`, o pasar por `enviar(…)`/`correr(…)`.

**Límites** (lo que la guardia no ve): que el botón esté de verdad `disabled` con ese estado, y los manejadores que mandan por una función aparte (se miran donde está el `fetch`/`pedirJson`). Un barrido aparte de botones con `onClick` hacia un manejador que manda mostró cuatro sin `disabled` propio, ninguno un hueco:
- `components/admin/editor-de-programa.tsx` (diálogo de archivar: la acción cierra el diálogo al clic) y `components/admin/gasto-anuncios.tsx` (admin, confirmación en línea);
- `components/docente/grupo/temas-de-practica.tsx` · «Todo el temario»: PATCH idempotente, gana el último pedido (`ultimoPedido`);
- `components/docente/reparto/mandar-practica.tsx` · «Generar los que faltan»: el botón desaparece con `armando`, que se pone en la primera línea.

## Para revisar

- En el navegador: en un diagnóstico del alumno, «Generar» (ficha del alumno, dialogo de armar) y «Pedir una pista» deben apagarse mientras piden; si el pedido falla, vuelven.
- Un clic doble real (no dos clics en el mismo `act`) ya lo frenaba el `disabled` en la mayoría; el hook cubre el caso Enter + clic o dos entradas al mismo manejador.
