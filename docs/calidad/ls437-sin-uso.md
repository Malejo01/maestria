# LS437 · Código y textos que nadie usa

Método: el compilador de TypeScript (la API de `typescript` que ya está instalada, sin dependencias nuevas) arma el programa entero según `tsconfig.json` y resuelve cada símbolo con el verificador de tipos. Un script en el scratchpad, no versionado, hizo tres pasadas:

1. **Archivos**: grafo de importaciones (`import`, `export … from`, `import()`, `require`, `import type`, `vi.mock`) sobre todo el programa, con `app/`, `scripts/`, `e2e/`, `tests/` y la raíz como importadores.
2. **Exports**: para cada export de `components/`, `lib/` y `hooks/`, en qué archivos distintos del propio aparece el símbolo ya resuelto (los alias y los reexports se siguen hasta la declaración).
3. **Claves de `lib/textos.ts`**: cada propiedad de cada objeto de textos, con cuántas veces se la lee (por acceso `T.a.b`, por desestructuración, o porque se pasa el objeto entero).

## 1. Archivos sin importador

Solo tres, y ninguno es código muerto de verdad:

| Archivo | Qué pasó |
|---|---|
| `components/ui/use-toast.ts` | **Borrado.** Copia idéntica de `hooks/use-toast.ts` (que sí se usa); nadie importaba ésta. Ya lo había señalado LS323/LS363, pero seguía en el árbol. Está en `ui/` (vendored): si se regenera con shadcn, reaparece, y la guardia lo va a avisar |
| `lib/question-migration.ts` | **Queda.** `CLAUDE.md` la nombra como compatibilidad con datos anteriores a la 013. Tiene test propio |
| `lib/pregunta-alumno.ejemplos.ts` | **Queda.** Fixture de ocho tests que vive en `lib/` |

`hooks/` y `app/` no tienen ningún otro archivo huérfano. Lo que carga Next por convención (`page`, `layout`, `route`, `loading`, `error`, `not-found`, `proxy.ts`, `instrumentation`, íconos) no cuenta como huérfano porque queda fuera de `components/`, `lib/` y `hooks/`.

## 2. Exports que nadie importa

1109 exports no se importan desde otro archivo de producción. Se reparten así:

- **418 son tipos o interfaces.** No pesan en tiempo de ejecución; no se tocan.
- **404 los usan solo tests** (reinicios de estado, funciones puras con test, constantes que el test fija). No son código muerto: el test las fija.
- **~280 los usa el propio archivo** (constantes y ayudantes que se exportan «por si»). Bajar el `export` no cambia nada en ejecución; se dejan. Una guardia por esto generaría ruido sin valor.
- **Sin ningún uso (ni propio, ni de tests): cuatro, y se borraron**:

| Export | Archivo | Motivo |
|---|---|---|
| `isAlumno` | `lib/auth-session.ts` | Simetría de `isDocente` que nunca se usó (`results-screen.tsx` tiene una variable local con ese nombre) |
| `GUEST_DAILY_GENERATION_LIMIT` | `lib/classrooms.ts` | Marcada `@deprecated`: la política vive en `lib/ai-rate-limit.ts`. Solo queda mencionada en un comentario de ese archivo |
| `resolveSubjectMeta` | `lib/subjects.ts` | Versión de una sola materia; todo el código usa `resolveSubjectMetaBatch`. Un comentario de `scripts/backfill-subjects-registry.ts` la nombra, pero no la importa |
| `grupoTieneLugarPara` | `lib/planes-server.ts` | Envoltorio booleano de `motivoSinLugarEnElGrupo`, que es lo que llama el ingreso por código. Su documentación pasó a la función que queda. La cadena `'grupoTieneLugarPara'` del aviso de error se dejó: es el nombre de la operación en los registros de Sentry |

### Sin uso, pero quedan (con el motivo)

- `getUserId` (`lib/auth-session.ts`): sin importadores, pero `tests/rutas-con-sesion.test.ts` la reconoce como forma válida de leer la sesión sin `auth()` directo, y el encabezado del archivo manda a usarla. Es API documentada.
- `VOCABULARIO` (`lib/textos.ts`): el vocabulario oficial que documenta `CLAUDE.md` (decidido en LS323/LS363).
- `PROVISORIO` (`lib/topes-por-plan.ts`): bandera que documenta que los topes son de partida (LS331). La lee quien revise el archivo, no el código.
- `lib/question-migration.ts → normalizeLegacyQuestions`: compatibilidad de datos viejos.

## 3. Claves de `lib/textos.ts` que nadie lee

4719 claves analizadas. **Sin leer: 7, todas de `VOCABULARIO`** (`temario`, `grupo`, `tarea`, `desde`, `hasta`, `planOficial`, `comoDasLaMateria`). Es el vocabulario oficial: queda por la misma razón que el export.

Otras 385 claves no se leen por nombre pero cuelgan de un objeto que se pasa entero (por ejemplo `FICHA_PEDAGOGICA.campos`, `TIPO_DE_MOODLE`, `EMBUDO.pasos`: se recorren con `Object.entries` o se indexan con una variable). El compilador no puede saber cuáles se leen en ejecución, así que se cuentan como usadas. Si alguna vez hay que podar ahí, hay que hacerlo con un test que recorra los objetos.

## Guardia

`tests/sin-uso.test.ts` (4 tests):

- falla si aparece un archivo de `components/`, `lib/` o `hooks/` sin importador de producción (los tests no cuentan);
- falla si una entrada de `CON_MOTIVO` ya no es huérfana o ya no existe (la lista no junta polvo);
- exige que cada entrada tenga su motivo escrito;
- prueba el analizador de importaciones (`from`, `import()`, `require`, `vi.mock`, `@/`, relativos).

Es un análisis de texto, no el compilador: corre en unos 4 segundos, sin armar el programa de TypeScript. Se probó en rojo agregando `lib/zz-huerfano-temporal.ts` (falló nombrándolo) y se sacó.

La guardia se limita a archivos. Los exports sin uso no tienen guardia: son demasiados (y la mayoría es legítima), y un test que los exija obligaría a listar cientos.

## Verificación

`npx tsc --noEmit -p .` limpio; `eslint` limpio sobre lo tocado; tests de `tests/`, `lib/classrooms`, `lib/subjects`, `lib/planes`, `lib/auth-session` y `app/api/classrooms` en verde (ver el informe al lead).
