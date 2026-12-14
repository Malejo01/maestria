# LS465 · Código muerto en `lib/`, `components/` y `hooks/`

Tercera pasada (las anteriores: `ls323-codigo-muerto.md` y `ls363-codigo-muerto.md`). Se buscó lo que se agregó desde entonces.

## Método

1. Con el compilador de TypeScript se listó cada `export` de `lib/`, `components/` y `hooks/` (sin tests ni `components/ui`), y para cada nombre se buscó en todo el repo (app, components, lib, hooks, scripts, e2e, tests, raíz) si aparece fuera de su propio archivo.
2. Se armó el grafo de imports (alias `@/`, relativos, `import()` y `dynamic(() => import(…))`) para ver qué archivos no importa nadie desde código de producción.
3. `tsc --noEmit --noUnusedLocals` y `eslint` sobre las tres carpetas, para locales e imports sin uso.

## Resultado: no hay nada claramente muerto, no se borró nada

- **Archivos sin importador (producción):** solo dos, los de siempre, y ninguno se borra:
  - `lib/question-migration.ts`: `CLAUDE.md` pide no tocarlo (compatibilidad con datos anteriores a la migración 013); tiene test propio.
  - `lib/pregunta-alumno.ejemplos.ts`: es el conjunto de ejemplos que usan 8 tests (fixture que vive en `lib/`).
- **Locales e imports sin uso:** `tsc --noUnusedLocals` y `eslint` no marcan nada en `lib/`, `components/` ni `hooks/`.
- **Exports que ningún otro archivo usa:** 272, de los cuales solo 10 no se usan ni dentro de su propio archivo. Ninguno cumple «sin referencias en ningún lado», porque 9 los usa un test y 1 es documentación:

| Export | Quién lo toca | Veredicto |
|---|---|---|
| `lib/como-hago.ts` · `ID_DE_ACCIONES` | `scripts/qa/medir-como-hago.test.ts` | Dudoso: lo fija un test de QA |
| `lib/dos-poblaciones.ts` · `fraseDeTareas`, `fraseDePractica` | `lib/dos-poblaciones.test.ts` | Dudoso: no las llama ninguna pantalla |
| `lib/embudo-filtro.ts` · `SIN_FILTRO` | `lib/bf3-utm.test.ts` | Dudoso: es el valor «sin filtro» de los tests |
| `lib/hitos.ts` · `NOMBRE_DEL_HITO`, `hitoDelEvento` | `lib/hitos.test.ts` | Dudoso: contrato de los hitos del embudo |
| `lib/muestra.ts` · `TIPOS_DE_MUESTRA` | `lib/muestra.test.ts` | Dudoso: el test verifica que la muestra use solo esos tipos |
| `lib/pwa.ts` · `VERSION_DEL_CACHE` | `lib/pwa.test.ts` (que la busca en `public/sw.js`) | No es muerto: es el contrato con el service worker |
| `lib/rutas-publicas.ts` · `RUTAS_PUBLICAS_DE_API` | `lib/rutas-publicas.test.ts`, `lib/decidir-proxy.test.ts` | No es muerto: es el contrato que prueban esos tests |
| `lib/textos.ts` · `VOCABULARIO` | nadie (documenta el vocabulario que cita `CLAUDE.md`) | Se deja (decidido en LS323/LS363) |

Los nueve con test ya figuraban en el informe LS323; no apareció ninguno nuevo desde LS368 hasta LS459. `normalizeLegacyQuestions` (compat de datos viejos) también se deja.

## Dudoso, para decidir (no se borró)

- Las funciones puras con test que no llama ninguna pantalla (las de arriba y las del informe LS363, unos 35 símbolos): borrarlas obliga a borrar su test; es decisión de Mauro si esos contratos todavía importan.
- **262 exports innecesarios:** se usan solo dentro de su propio archivo (en su mayoría constantes de tope o umbral, como `UMBRAL_DOMINADO` o `MAX_OPCIONES`). Bajar el `export` no cambia nada en ejecución, pero muchas son constantes que los tests de otros archivos podrían querer importar; no se tocó nada.

## Verificación

- `tsc --noEmit` y `eslint lib components hooks`: limpios.
- Suite completa con `--maxWorkers=2`: 1019 archivos (1014 verdes, 5 omitidos), 10952 tests verdes, sin rojos. Sin cambios de código.
