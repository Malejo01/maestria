# Tanda L13.5 · Deuda de A (27/12)

L13, punto 4 del encargo (`loop-2026-12-26-banco-docente.md`). Va solo la deuda de A. La de B (tests intermitentes, guardias, textos sueltos, sus worktrees) es de B.

Rama: `loop9/pre`. Sin migraciones ni IA.

| Ítem | Qué | Archivos | Criterio de aceptación |
|---|---|---|---|
| L13.5-a | **La pista no regala la clave escrita de otra forma.** Tres de los `it.fails` de `lib/pista-regala-bordes.test.ts` (CF3b) se arreglan con la misma lectura de números de la corrección. | `lib/pista.ts`, `lib/pista-regala-bordes.test.ts` y su test unitario, si existe | Los tres casos pasan a `it` en verde: «1.200» con clave 1200, «3\u200b6» con clave 36 y «3/4» con clave 0,75. El resto del archivo sigue igual (los demás `it.fails` siguen fallando y los `it` siguen pasando), y también `lib/pista*.test.ts`. Un número del enunciado sigue sin regalar. «136» y «3,6» con clave 36 siguen sin regalar. |
| L13.5-b | **Sin la línea TEMP-WORKTREE.** `next.config.mjs` toma `turbopack.root` de la variable `MAESTRIA_TURBOPACK_ROOT` solo si está definida. `scripts/dev-staging.mjs` la define cuando se le pasa un worktree. Así nadie edita `next.config.mjs` a mano y no hay riesgo de commitearla. | `next.config.mjs`, `scripts/dev-staging.mjs` y un test chico de la regla, si hay dónde ponerlo | Sin la variable, la config es idéntica a la de hoy: el build de Vercel no cambia. Con un worktree, `dev-staging` arranca sin tocar `next.config.mjs`. Se le avisa a B en `para-equipo-b.md`, porque B también usa worktrees. |
| L13.5-c | **Worktrees de A ya integrados.** Se borran los locales de A cuyas ramas ya están en `loop9/pre`: primero se quita la junction de `node_modules` y después `git worktree remove`. No se borran ramas, ni locales ni remotas, ni nada de B. | (operación del lead, sin código) | `git worktree list` sin los de A ya integrados. Los de B y los que tengan cambios sin commitear quedan. |

**Decisiones del lead:**
- **C368:** de los `it.fails` de la pista entran solo los tres de números, porque se resuelven con lo que ya existe (`parseNumericAnswer` y la equivalencia de L13.3-a). Los de redacción («la opción A con cuidado», rodeos, números en palabras mayores que 100) quedan como están: arreglarlos sin el modelo da falsos positivos, y una pista buena descartada cuesta otra llamada.
- **C369:** L13.5-b va con una variable propia y no con `TURBOPACK_ROOT` a secas, para no chocar con otra herramienta. Si no está definida, no se agrega la clave `turbopack`.
- **C370:** en L13.5-c no se borran ramas. Las locales no molestan y las remotas son historia que Mauro puede querer. Solo se borran los worktrees, que ocupan disco y confunden.
