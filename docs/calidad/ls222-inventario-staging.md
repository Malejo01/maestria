# LS222 · Inventario de staging antes de la limpieza del cierre (PARCIAL)

Estado: **incompleto**. Se hizo el modo seco del script y el análisis de prefijos. El inventario por tabla (filas de prueba, huérfanas, no reconocidas, `ai_usage_log` pending de hoy) **no se pudo correr**: el permiso de ejecución de consultas propias contra la base se denegó en esta sesión. Falta que alguien con permiso corra la consulta (abajo) o autorice correrla.

## 1. Modo seco de `scripts/qa/limpiar-staging.ts --env=staging`

Destino verificado: staging (marca de la base). No borró nada.

| Paso | Por borrar |
|---|---|
| alumnos agregados por nombre | 0 |
| grupos de prueba | 3 |
| materias de prueba | 3 |
| programas compartidos de prueba | 0 |
| usuarios de prueba | 60 |

Los 60 usuarios incluyen invitados (`guest_…`, entran por nombre `E2E`/prefijo o por su id) y ids de corridas AZ, AR1, J1, AL4. Al borrar usuarios caen por cascada sus materias, grupos, intentos y demás filas con FK a `users`.

## 2. Prefijos que usan los e2e y el script no reconocía

Cruce de `e2e/` y `scripts/qa/` contra `PREFIJOS_DE_ID`. Estos ids se crean por corrida, se borran al final del spec y quedan huérfanos solo si la corrida se corta:

`stg-as2-`, `stg-as4-`, `stg-au1-` (`scripts/qa/medios-profes.ts`), `stg-aw4-`, `stg-bb4-`, `stg-bi6-`, `stg-bm3-`, `stg-bn1-`, `stg-bo5-`.

Ya reconocidos: `stg-bp-` (incluye `stg-bp-monica-bo3-*`), `stg-br…`, `stg-ls…`, `stg-az-`, `stg-ar1-`, `stg-ar2-`, `stg-bf2-`, `stg-an*`, `stg-al4-`, `stg-am11-`, `stg-g1-`.
Protegidos: `stg-user-`, `stg-demo-`, `stg-v…`, `stg-admin-qa`.

**Cambio hecho (sin borrar nada):** esos 9 prefijos se agregaron a `PREFIJOS_DE_ID` en `scripts/qa/lib/limpiar-staging.ts`, con test en `scripts/qa/lib/limpiar-staging.test.ts` (rojo → verde; 25 tests). Ninguno choca con los ids protegidos (el test existente lo comprueba).

Tampoco reconocen los prefijos de **nombre** (`E2E AS2`, `E2E AW4`, `E2E BN1`, `E2E BM3`, `E2E BB4`, `E2E LS…`, `E2E BR1`, `E2E AR1/AR2`): no se tocaron porque sus filas cuelgan de usuarios de prueba y caen con ellos; solo quedarían sueltas si el dueño fuera un usuario protegido.

## 3. Pendiente: inventario por tabla

Solo lectura, con `--env=staging` y verificando la marca. Qué falta medir:

1. Usuarios por familia de id, con cuántos reconoce el script y cuáles `stg-` quedan fuera (tras el cambio de arriba, debería ser ninguno salvo el seed y el admin).
2. Por cada FK a `users` (`pg_constraint`): total, de prueba, `stg-` no reconocidas, de invitados, y el `ON DELETE` (cascada, SET NULL o sin acción: las dos últimas dejan huérfanas).
3. Tablas con id de usuario en texto sin FK (por ejemplo `programas_compartidos.creado_por`).
4. `ai_usage_log` con `status = 'pending'` y `created_at` de hoy, cuántas de usuarios de prueba.

Para correrlo hace falta ejecutar desde la raíz del repo principal (el archivo `.env.staging.local` no está en los worktrees) y solo con `SELECT`.
