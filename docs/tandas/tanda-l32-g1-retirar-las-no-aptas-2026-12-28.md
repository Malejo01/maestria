# Tanda L32 · G1: retirar del banco lo que no pasa las reglas de L31 (28/12)

**Decisión de Mauro (G1, `decisiones-mauro-2026-12-28.md`).** Las preguntas activas del banco que no pasan las reglas nuevas de L31 se retiran.
- **El script:** va por `db-target`, con staging por defecto, en seco sin `--aplicar` y guardando `retirada_motivo`.
- **En producción:** lo corre Mauro, o Claude con su OK.

## C470 · Cómo se arma
- **Dónde va:** es un modo nuevo de `scripts/retirar-del-banco.ts`, con la opción `--no-aptas`, así no hay un script nuevo.
- **Programas:** con `--programa=<id o slug>` revisa solo ese; sin la opción, todos.
- **Qué hace en seco:**
  - lee las activas del banco: `id`, `programa_id`, `tipo` y `pregunta`;
  - aplica `motivoDeNoAptaParaElBanco`, la misma función que usa el banco para servir, sin copiar sus reglas.
- **Qué muestra:** el conteo por programa, por tipo y por motivo, y los ids. Nunca el texto de las preguntas.
- **Qué guarda en cada retirada:** `textoDelRetiro('otro', 'G1 · reglas de L31: <motivo>')`, con el mismo formato que el admin.
- **Con `--aplicar`:**
  - una sola sentencia, con `id`, `motivo` y `tipo` en un `unnest`;
  - filtra `WHERE estado = 'activa'` y `AND b.tipo = r.tipo`;
  - de a lotes de `MAXIMO_DE_IDS_POR_RETIRO` si hace falta;
  - informa cuántas cambiaron.
- **Antes de aplicar, recalcula:** vuelve a leer y a calcular en la misma corrida, así nunca retira por una lectura vieja.
- **No borra nada.** Se deshace con «Reactivar» del admin.
- **Un tope de seguridad:** si el modo va a retirar más del 40 % de las activas de un programa, en seco lo avisa. Con `--aplicar` se niega, salvo que se pase además `--aceptar-mas-del-40`. Lo decidió el consejo: es reversible, pero un error en una regla no tiene que vaciar un banco.
- **Combinaciones que no se aceptan:** `--archivo` con `--no-aptas`.

## L32-a · Ítem
- **Archivos:**
  - `scripts/retirar-del-banco.ts` y su test;
  - si hace falta, un export puro en `lib/programas-compartidos-banco.ts`.
- **Aceptación:**
  - Tests con `sql` falso:
    - el seco no escribe;
    - lo aplicado escribe una sola vez por lote, con los motivos;
    - el 40 % frena;
    - `--aceptar-mas-del-40` deja pasar;
    - `--archivo` junto con `--no-aptas` es un error;
    - una pregunta apta no se toca;
    - la consola no imprime el texto de ninguna pregunta.
  - La salida JSON es opcional y va fuera del repo, como en `medir`.
- **Verificación:** `npx vitest run scripts/retirar-del-banco lib/programas-compartidos-banco tests/select-estrella* --maxWorkers=1` y `tsc`.
- **Prueba en staging (la corre el lead):** primero en seco. Después, con `--aplicar` en staging, y después de nuevo en seco, que tiene que dar 0.

## Para Mauro
El comando de producción, en el informe, en «Para Mauro»:
1. primero en seco;
2. después `--aplicar`, que pide el id del proyecto.

## L32-b · Los pagos sin persona (C471, para G3 de B)

**De dónde sale:** B va a escribir la 086, que hace `pagos.user_id` NULL con `ON DELETE SET NULL`. Así, al borrar una cuenta, el pago queda pero sin persona (ver `para-equipo-b.md` §23). El código de A tiene que aguantar ese NULL antes de que la migración llegue a producción.

**Cuando el webhook aprueba un pago con `user_id` NULL** (`lib/pagos-server.ts`):
- no acredita plan ni pase;
- no marca el hito `primer_pago` ni manda el Purchase a Meta;
- deja el pago aprobado y marcado como procesado, para que no se reintente en bucle;
- avisa a Sentry con `captureRouteFailure` y solo el id del pago, para devolverlo a mano.

**En el panel de pagos del admin y en salud** (`lib/pagos-server.ts` ~593, `lib/salud-server.ts` ~57):
- donde hoy sale `docente: null` se muestra «Cuenta borrada», un texto nuevo en `lib/textos.ts` (Borrador L32).
- Las pantallas que lo dibujan también entran en el ítem.

**Archivos:**
- `lib/pagos-server.ts`, `lib/salud-server.ts`;
- las pantallas del admin que muestran `docente`;
- `lib/textos.ts`;
- los tests de todos esos.

**Aceptación:** tests con `sql` falso:
- el webhook con `user_id: null` no llama a acreditar, ni al hito ni a Meta, y avisa;
- el panel muestra «Cuenta borrada»;
- con `user_id` presente, todo queda igual.

**Verificación:** `npx vitest run lib/pagos lib/salud "app/api/pagos" "app/admin" tests/textos-sin-uso.test.ts --maxWorkers=1` y `tsc`.

## L32-c · Lo que encontró la revisión de L32 (C479)
- **La devolución de un pago sin persona:**
  - **Qué pasa:** cuando llega el `refunded`/`cancelado` de un pago con `detalle.sin_persona`, hoy no se avisa a Sentry como «acreditado». En lugar de eso se marca `detalle.devuelto = true`.
  - **Qué muestra `/admin/planes`:** «Devuelto», en lugar de «Sin acreditar · hay que devolverlo».
- **La marca atómica:** `sin_persona` se escribe en el mismo `UPDATE` que aprueba el pago (`CASE WHEN user_id IS NULL …`). Así, el `UPDATE` aparte que podía fallar desaparece.
- **Salud:** `/admin/salud` lista los pagos con `sin_persona` y sin `devuelto` como «Para devolver», hasta que llega la devolución.
  - Lo decidió el consejo: la resolución la marca el propio webhook de la devolución, no hace falta un botón y es reversible.
- **`retirar-del-banco`:**
  - si un lote falla a mitad, el error dice «quedaron N retiradas; volvé a correr»;
  - el JSON de `--salida` se reescribe al final con `retiradas`.
