# Informe general · Cadena AE → AL (29/11/2026)

Encargo: paso 0 (secretos fuera del repo) → [AE](../tandas/tanda-ae-2026-11-28.md) → [AD](../tandas/tanda-ad-2026-11-28.md) (AD5 se saltea, lo cubre AF) → [AF](../tandas/tanda-af-2026-11-29.md) → [AG](../tandas/tanda-ag-2026-11-29.md) → [AH](../tandas/tanda-ah-2026-11-29.md) → [AI](../tandas/tanda-ai-2026-11-30.md) → [AJ](../tandas/tanda-aj-2026-11-30.md) → [AK](../tandas/tanda-ak-2026-11-30.md) → [AL](../tandas/tanda-al-2026-11-30.md), sin parar entre tandas. Base: `main` en `f4d8f8e` (AA + AB + AC, #180; la 050 en producción). Reglas: [reglas-equipo.md](../tandas/reglas-equipo.md) y las de cada tanda; ningún merge a `main`. Un equipo nuevo de 3 teammates por tanda; la base de cada tanda es la integración de la anterior; una rama y una PR por ítem; la PR final de integración junta AE a AL. El encargo de AI, AJ, AK y AL se commitea en la primera rama de su tanda (solo ese archivo). Mails solo a direcciones de prueba.

Staging: proyecto Neon `noisy-smoke-23995229`, branch `staging` (`br-winter-hall-ambi8pet`), `deployment_env = staging`, última migración 050 al arrancar.

Reemplaza a `cadena-ae-af-2026-11-29.md` y a `cadena-ae-ah-2026-11-29.md` (la cadena sumó AG, AH y después AI a AL).

Dependencias a tener en cuenta: AI necesita Resend andando (AH1); AJ usa `lib/modelos-ia.ts` (AH2) y el crédito promocional de Anthropic que vence el 4/12/2026; AK no rehace lo de AG8.

## Avance (se actualiza al cerrar cada ítem; si la sesión se corta, se retoma desde la primera fila sin PR)

| Tanda | Ítem | Rama | PR | Estado |
|---|---|---|---|---|
| — | Paso 0 · secretos fuera del repo (cubre AH5) | `cadena/paso0-secretos` | [#181](https://github.com/Malejo01/maestria/pull/181) | mergeada (`589625a`, autorizado por Mauro) |
| AE | AE1 · datos (051) | `tanda-ae/ae1-datos` | [#182](https://github.com/Malejo01/maestria/pull/182) | PR abierta; 051 corrida en staging; revisor sin bloqueantes |
| AE | AE2 · el modal nuevo | `tanda-ae/ae2-modal` (sobre AE1) | [#183](https://github.com/Malejo01/maestria/pull/183) | PR abierta; revisor sin bloqueantes; ux-ui: 2 bloqueantes resueltos |
| AE | AE3 · materia nueva: subir el programa o después | `tanda-ae/ae3-materia-nueva` (sobre AE2) | [#184](https://github.com/Malejo01/maestria/pull/184) | PR abierta; 1 bloqueante del revisor resuelto (generate-quiz filtraba nombres de materias ajenas); ux-ui: flujo completo con subida real |
| AE | AE4 · fecha y qué prepara a la vista | `tanda-ae/ae4-a-la-vista` (sobre AE3) | [#185](https://github.com/Malejo01/maestria/pull/185) | PR abierta; revisor sin bloqueantes (se corrigió que la ficha pisaba la preparación de todos los grupos); ux-ui sin bloqueantes |
| AE | AE5 · recorrido | `tanda-ae/ae5-recorrido` (sobre AE4) | — | corrida real en verde (58 s, 5 unidades y 38 temas leídos); en revisión |

Equipo de AE: `programador-ae`, `qa-ae`, `ux-ui-ae` (definiciones de `.claude/agents/`); el lead coordina, commitea y abre las PR. En AE3 se sumó `programador-ae-2` (rutas y vista del alumno), con archivos que no se pisan con los de `programador-ae` (pantallas del docente).

## Paso 0 · secretos fuera del repo

- `.mcp.json` lee la clave de Neon de `NEON_API_KEY`; `.vscode/mcp.json` la pide con un input de contraseña.
- `scripts/lib/staging-branch.test.ts` tenía la connection string de **producción con su contraseña**: ahora es ficticia.
- `.env.local.example`: el marcador de Gemini ya no parece una clave.
- `tests/sin-secretos.test.ts` falla si un archivo versionado vuelve a tener una clave (`napi_`, `npg_`, `sk-ant-`, `AIza`, `re_`) o una connection string de Neon con contraseña. Nunca imprime el valor.
- Las claves viejas **siguen en el historial de git**: hay que rotarlas (ver pasos de Mauro).

## Migraciones nuevas (para producción, en orden)

1. **051** · preparación del alumno (AE1): `npx tsx scripts/run-migration-051.ts` (después de la 050). Corrida en staging el 29/11.

## Gasto de modelos (topes: Gemini USD 0,20 entre AE, AD y AF · AG USD 0 · AH USD 0,50 · AI USD 0 · AJ USD 15 en Claude + USD 0,50 en Gemini · AK USD 0,30 · AL USD 0)

| Hora | Tanda · ítem | Llamadas | USD |
|---|---|---|---|
| 19:03 (AR) | AE · AE3 (ux-ui sube `10-fya-mate-3ro.docx`, `program_extraction`, gemini-3.1-flash-lite) | 1 | 0,0012 |
| 19:06 (AR) | AE · AE3 (misma subida, esta vez hasta guardar: autorizada por el lead) | 1 | 0,0012 |
| 19:56 (AR) | AE · AE5 (recorrido de Playwright con lectura real de `05-milagro-myd1-2024.pdf`) | 1 | 0,0030 |
| 19:59 (AR) | AE · AE5 (recorrido de nuevo tras corregir dos capturas que pasaban en falso) | 1 | 0,0032 |
| | **Acumulado AE** | 4 | **0,0085** de 0,05 |

## Decisiones tomadas por el lead

- **AE4 · dos fechas de examen.** La 027 ya guarda `fichas_alumno.fecha_examen` (y Mis alumnos la mostraba desde J2); AE1 sumó `fecha_examen` en la membresía y la invitación. Con la 051 **manda la de la preparación**; si es null, se lee la de la ficha pedagógica. En la ficha hay un solo campo (el editor de qué prepara); el de la ficha pedagógica se oculta con la 051 y su valor viejo sirve de inicial. No se migra ni se borra nada.

## Pendientes de UX (no bloqueantes)

- AE2: con una materia existente elegida, el primer error puede ser «Materia» aunque nivel y año estén vacíos.
- AE2: sombra leve sobre el pie fijo del modal en 390.
- AE3: banda de cupo «Particulares 0 de 2 · Curso 1 de 35» en una docente particular tras entrar su alumno (de AC1, no de esta tanda).
- AE3: con un invitado, `/aulas` ya no ve la espera tras subir el programa, pero la práctica de invitado recién vuelve con AG8.
- AE4: el encabezado de la ficha no repite la etiqueta de qué prepara (hay que mirar el formulario).
- AE4: la ficha pedagógica (027) sigue teniendo «Qué rinde > Materia», que con la 051 se superpone con la materia de cada grupo.
- AE4: si el docente borra a propósito la fecha nueva, al recargar vuelve la de la ficha pedagógica (consecuencia de la regla de respaldo).
- AE4: el aviso «Esa fecha ya pasó. ¿Es la correcta?» va en texto normal y pasa casi inadvertido (sumar peso o un ícono).
- AE4: al llegar a la ficha desde «Cargar qué prepara y para cuándo», el foco queda en el body; llevarlo al selector «Qué prepara».
- AE2: la barra se entera de la 051 al cargar Mis alumnos (vista por defecto de `/teacher`); entrando directo a otra pantalla, sin materias, sigue ofreciendo «+ Materia» hasta pasar por Mis alumnos.

## Pasos manuales de Mauro

1. **Rotar la contraseña de `neondb_owner` del proyecto de producción** (Neon → Roles → Reset password) y actualizar `DATABASE_URL` y `DATABASE_URL_UNPOOLED` en Vercel y en `.env.local`. Estuvo versionada en `scripts/lib/staging-branch.test.ts`.
2. **Revocar en Neon la API key vieja** que estuvo versionada en `.mcp.json` y `.vscode/mcp.json`.
3. Cuando #181 entre en `main`: `setx NEON_API_KEY <clave nueva>` y reiniciar Claude Code y VS Code.

_(el resto se completa al cerrar)_
