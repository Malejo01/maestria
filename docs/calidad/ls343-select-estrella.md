# LS343 · Qué columnas salen de la base hacia el cliente

Se buscaron en `lib/`, `app/` y `components/` los `SELECT *`, `x.*` y `RETURNING *`, y se siguió cada fila hasta un `Response.json` o las props de un componente de cliente. Ninguna consulta toca `users`, `accounts` ni `sessions` con estrella; tampoco `informes_compartidos`, `mails_*` ni invitaciones.

## Cambiado
`lib/programas-compartidos-server.ts` (tabla `programas_compartidos`, tiene `creado_por`, el correo del admin que lo cargó):
- `obtenerPrograma`, `obtenerPublicadoPorSlug` y el `RETURNING` de `cambiarEstado` pedían todo. Ahora nombran las columnas.
- `obtenerPublicadoPorSlug`, que usan la página pública `/preparar` y `/api/autodidacta/programa`, ya no pide `creado_por`: `creadoPor` vuelve vacío. Nadie lo usaba ahí. El admin sigue viéndolo.
- La forma de `ProgramaCompartido` no cambió.
- Tests en `lib/programas-compartidos-server.test.ts`: sin estrella; la del alumno no pide `creado_por`; la del admin sí.

## Queda con estrella, solo en el servidor (no se toca)
- `lib/codigos-descuento-server.ts` (`c.*`): pasa por `codigoDesdeFila`, que arma campo por campo. Los datos de quien los usó salen como nombre, sin correo.
- `lib/fichas-server.ts`, `lib/diagnostico-server.ts` (`fichas_alumno`): todo pasa por `fichaDesdeFila` (explícita). La estrella cubre columnas de migraciones que pueden faltar.
- `lib/reportes-server.ts`: es una CTE interna; el SELECT de afuera nombra cada columna. El correo del reporte sale solo en `/admin/reportes`.
- `app/(entrada)/sign-in/dev/page.tsx`: CTE interna, el SELECT de afuera nombra `id, name, role` y conteos; solo existe en staging.

## Guardia
`tests/select-estrella.test.ts`: un archivo nuevo con `SELECT *`/`x.*`/`RETURNING *` rompe el test, salvo que esté en la lista con su motivo. Una anotación sin estrella también rompe.

## Aparte
Rutas de admin devuelven `creadoPor` (el correo del admin) al propio admin; es lo esperado y no se cambió.
