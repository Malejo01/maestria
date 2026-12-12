# LS303 · Dependencias (solo lectura)

Corrido con `npm audit --omit=dev` y `npm audit` el 11/12/2026, sobre `loop4/integracion`. Sin `fix`, sin instalar, sin tocar `package.json` ni el lock.

Resumen: producción 9 avisos (1 alto, 5 moderados, 3 bajos); completo 14 (4 altos, 7 moderados, 3 bajos). Ninguno crítico. Los 4 altos salen de **dos raíces**: `zod` y la cadena `@vercel/blob → @vercel/oidc → @vercel/cli-config → zod`.

## Tabla priorizada

| # | Paquete (aviso) | Sev. | ¿Se usa de verdad? | Arreglo | Quién |
|---|---|---|---|---|---|
| 1 | `zod` (GHSA-mrhx-c7xc-m3w5, memoria por arrays grandes; `<4.6.6`) | alto (7.5) | Sí, en servidor: ~44 archivos de `app/` y `lib/`, 14 rutas de `app/api` con `z.array`. Entrada: el cuerpo JSON de un usuario o docente (cuestionarios, programas, tareas). **Pero** la falla descrita está en `$ZodArray` / `handleArrayResult`, que es el núcleo de zod 4; el repo usa `zod ^3.24.1` (instalado 3.25.76), que tiene otra implementación. npm lo marca igual porque el rango del aviso (`<4.6.6`) incluye toda la línea 3. | Solo existe en 4.6.6+: **sube de línea (3 a 4), major**. En la línea 3 no hay parche. | Mauro (prohibido en el loop) |
| 2 | `@vercel/blob` → `@vercel/oidc` → `@vercel/cli-config` → `zod 4.1.11` (anidado) | alto (heredado del 1) | `@vercel/blob` se usa en servidor en `lib/respaldo-server.ts` (`put`/`list`/`del`, respaldos) y en `scripts/backup-export.ts`. `@vercel/cli-config` lo lee `@vercel/oidc` para configuración local de la CLI de Vercel; el zod anidado valida archivos locales, no datos de usuarios. Entrada no controlada por un usuario de la app. | npm propone `@vercel/blob 2.4.0` (retroceso, marcado major): no sirve, es bajar. Se resuelve cuando Vercel suba su zod anidado. Dentro de la línea 2 (instalado 2.9.0) no hay parche hoy. | Mauro / esperar a upstream |
| 3 | `@sentry/nextjs` → `@sentry/webpack-plugin` → `@sentry/bundler-plugins` → `glob` → `minimatch` (DoS por patrones, `ignore` sin tope) | moderado | Solo al compilar (plugin de subida de sourcemaps en `withSentryConfig`). No corre en servidor ni navegador; la entrada son patrones del propio build, no datos de usuarios. | `fixAvailable: true`, sin major: subir `@sentry/nextjs` dentro de `^10` (instalado 10.78.0) cuando salga el parche; si no, es lo que npm llama «dentro de la línea». | lead (mismo minor/patch), bajo riesgo |
| 4 | `@tailwindcss/typography` → `postcss-selector-parser <6.1.5` (CPU cuadrática en selectores) | moderado (solo en `npm audit` completo) | Solo al compilar CSS (`@plugin` en `app/globals.css`); selectores propios, no de usuarios. | npm propone `0.5.4` (retroceso, major): no sirve. Esperar parche upstream. | nadie por ahora |
| 5 | `@ai-sdk/gateway` / `@ai-sdk/provider-utils` (consumo de recursos, `provider-utils` 4.0.0-beta.10 a 4.0.32) | bajo | `@ai-sdk/gateway` se usa en servidor con la IA. Instalado `provider-utils` 4.0.23, dentro del rango. Entrada: respuestas del proveedor de IA, no del usuario. | `@ai-sdk/gateway` 3.0.251: **mismo major (3.x)**, solo patch/minor. Está fijado exacto (`3.0.104`) en `package.json`. | lead puede hacerlo (mismo major), con prueba de la IA en staging |
| 6 | `katex` (GHSA-238p-pmpm-9mq7, contaminación de prototipo salta la opción `trust`; `<0.18.2`) | bajo | Navegador: `components/latex-renderer.tsx` (carga dinámica). La app no usa `trust` (sin coincidencias), así que la restricción que se evade no se está usando. | `0.19.1`: npm lo marca major (0.x). Riesgo bajo, no urgente. | Mauro |

## Qué hacer con el alto (1)

- **No es explotable tal como está descrito** en la línea 3 que usamos: el código afectado es el de zod 4. Pero no lo doy por seguro solo por eso: lo verificaría con una prueba (array de 1 millón de elementos inválidos contra uno de nuestros esquemas) antes de afirmarlo.
- **Defensa que ya está**: tope de tamaño de cuerpo de Vercel (4,5 MB en funciones), topes de entrada de LS273/LS289 (`TOPES_DOCENTE`, `TOPES_DE_ENTRADA`: máximo de preguntas, temas, unidades) y el tope de escrituras en el proxy. Un array hostil queda acotado a lo que entra en 4,5 MB, y varias rutas validan el largo **antes** del esquema.
- Si se decide subir a zod 4: es una migración de código (cambia `z.string().email()`, `error` vs `message`, `z.record`, mensajes de error). Proponerlo como tanda propia, no como parche.

## Lo que queda para Mauro

1. Decidir si migrar zod 3 a 4 (único arreglo del aviso alto 1).
2. `@vercel/blob`: esperar nueva versión de Vercel; no bajar a 2.4.0.
3. `katex` 0.19: subida de línea, sin urgencia.

## Para el loop (misma línea, sin permiso de Mauro)

- `@sentry/nextjs` dentro de `^10` cuando traiga el glob corregido.
- `@ai-sdk/gateway` a 3.0.x reciente (probar IA en staging; fijado exacto hoy).

## Método y límites

- `npm audit --json` guardado fuera del repo. Instalado según el árbol del worktree (`npm ls`), donde `@vercel/cli-config` aparece como «extraneous» en el árbol local pero está en el lock, y por eso lo cuenta el audit.
- No se ejecutó ninguna prueba de agotamiento de memoria ni se probó el parche.
- La lectura de que zod 3 no tiene la falla sale de la descripción del aviso (`$ZodArray`, `handleArrayResult`), no de leer el código de zod 3.
