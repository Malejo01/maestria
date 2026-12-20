# BZ0 · Cursos del instituto: el consentimiento de BR3 hacia la docente del curso

Fecha: 20/12/2026. Tanda [BZ](../tandas/tanda-bz-2026-12-20.md), decisión C19 del [informe del 19/12](../informes/loop-2026-12-19.md). Decide el lead con el consejo; aceptación: revisado por el revisor antes de BZ1. **Todo es reversible y Mauro puede dar vuelta cualquier punto** (las 15 preguntas de [instituciones.md](../diseno/instituciones.md) siguen abiertas).

## Contexto
- El consentimiento de BR3 vive en la materia personal (`compartir_con_profe`, `compartido_en`, `retirado_en`, `scripts/071-programas-compartidos.sql`); vigente si está marcado y no se retiró después (`lib/progreso-compartido.ts`). Su destinatario hoy es implícito: **el admin**, que lo lee en `leerVistaDelPrograma` y en `decideNombreConsentido` (`/admin/opiniones`), ambos en `lib/progreso-compartido-server.ts`.
- Una materia activa por persona y programa (073). El programa ya tiene instituto (074) y nivel (071, con `CHECK` y `'Superior'` por defecto).
- La coordinación cuenta solo `classrooms` de sus miembros (`lib/instituciones-server.ts`).

## Opciones
| | Modelo | A favor | En contra |
|---|---|---|---|
| **(a)** | `cursos_institucion` + `teacher_programs.curso_id` | Una sola fila de consentimiento; el destinatario sale de una columna; borrar la cuenta del alumno no deja nada | La FK pide cuidado (1) |
| (b) | `cursos_institucion` + `alumnos_del_curso` | Historial de quién se sumó | Otra tabla con datos del alumno; invita a un segundo `compartir` (lo que rechazó el consejo) |
| (c) | Reusar `classrooms` | Nada nuevo | La coordinación los contaría, entran en cupos y planes y en el mundo de invitados de `/aula` |

## Decisión: (a)

### 1. El modelo
- **El destinatario es una columna.** `curso_id IS NULL`: BR3 de siempre (el admin). `curso_id = X`: la docente del curso X y nadie más. Ninguna otra tabla tiene `compartir`.
- **El admin no ve a quien está en un curso:** `leerVistaDelPrograma` y `decideNombreConsentido` suman `AND curso_id IS NULL` (el texto que aceptó el alumno nombra a la docente). El conteo sin nombre de `/admin/programas` los sigue sumando. El filtro depende de la 076, no de la variable (apagarla no le devuelve nada al admin); sin la 076 la consulta va sin el filtro (`tieneLa076()`).
- **La FK es `ON DELETE RESTRICT`, no `SET NULL`:** con `SET NULL`, un curso borrado dejaría `curso_id` en NULL con `compartir` en TRUE y el consentimiento pasaría solo al admin. La app no borra cursos: los cierra. **Toda sentencia que pone `curso_id = NULL` pone `compartir_con_profe = FALSE` en la misma** (test guardián que lee el código). Borrar la cuenta de la docente deja `docente_id` en NULL: ese curso no lo ve nadie.

### 2. Cómo convive con BR3
- **Sumarse a un curso apaga el consentimiento** (cambió el destinatario): `compartir = FALSE`, `retirado_en = NOW()` si estaba vigente, en la misma sentencia que fija `curso_id`. Reabrir el link del mismo curso no toca nada (`curso_id IS DISTINCT FROM`). Pasar a otro curso es salir y sumarse.
- **Salir, que la docente lo quite o que se cierre el curso:** `curso_id = NULL`, `compartir = FALSE`, `retirado_en = NOW()`. Los resultados siguen siendo del alumno.

### 3. El link del curso
En la fila del curso: `token_hash` (sha256, con los helpers de `lib/instituciones.ts`), `vence_el` (30 días, como `links_personales`), `revocado_el`, `cerrado_el`. Multiuso. «Nuevo link» pisa el hash y el vencimiento: hay un solo link vigente por construcción. El token se muestra una vez; `/i/<slug>/c/<token>` va con `referrer: no-referrer`; el `POST` para sumarse lleva el token en el cuerpo y no va a Sentry. Topes: 20 cursos abiertos por docente, 200 materias por curso.

### 4. Solo nivel Superior
Crear un curso y sumarse exigen `p.nivel = 'Superior'`, `p.estado = 'publicado'` y `p.institucion_id = c.institucion_id`; la vista lo vuelve a exigir al leer. Si el admin cambia el nivel o desasigna el programa, el curso da 404 (no se tocan filas: el admin tampoco lo ve).

### 5. Solo cuentas
- Sumarse: el invitado recibe 401 («Guardá tu progreso con Google para sumarte») y la sentencia exige `users.is_guest = FALSE`. La docente no se suma a su propio curso.
- La vista filtra `u.is_guest = FALSE`.
- **Claim a Google** (`traspasarMateriasPersonales`, `lib/destinatario-server.ts`) y **unión de BS0b** (`consultasDeUnion`, `lib/links-personales-server.ts`): antes de mover, `compartir_con_profe = FALSE` y `curso_id = NULL` (con su válvula). Un invitado nunca tiene curso; si lo tuviera, la cuenta se suma de nuevo y decide de nuevo.

### 6. Borrado y retención
| Caso | Qué pasa |
|---|---|
| El alumno borra su cuenta | CASCADE desde `users` borra la materia y sus resultados; en la 076 no queda nada suyo |
| Sale del curso o la docente lo quita | `curso_id = NULL`, `compartir = FALSE`, `retirado_en = NOW()`; sus resultados siguen siendo suyos |
| Retira el consentimiento | Sigue en el curso; la vista se calcula al leer: desaparece en el próximo pedido |
| La docente sale del instituto | `quitarDocente` pasa a ser una transacción: suelta las materias de sus cursos y los cierra; toda lectura exige su fila en `miembros_institucion` |
| Baja del instituto | Sin camino en la app; el `DELETE` falla por RESTRICT mientras queden materias en cursos: primero `cerrarCursosDeInstitucion(id)` (runbook) |

### 7. Frente a `classrooms`
Los cursos son otra tabla y sus alumnos no son `classroom_members`: la coordinación no los ve (supuesto 5, ni la lista), y cupos y planes siguen contando `classrooms`. Test: 6 alumnos que comparten en un curso dejan igual la vista de coordinación.

### 8. Qué lee la vista docente
Una consulta por curso: `cursos_institucion` ⋈ `miembros_institucion` ⋈ `programas_compartidos` (condiciones de 4) ⋈ `teacher_programs` (`curso_id = c.id`) ⋈ `users`, `LEFT JOIN autodidacta_resultados` agrupado por materia. **El consentimiento va en el `WHERE`**: a quien no comparte ni se lo lee.

| Campo | De dónde | Sale de la base |
|---|---|---|
| Nombre | `users.name` | texto |
| Prácticas | `COUNT(r.id) FILTER (WHERE r.tipo = 'practica')` (incluye el TP) | número |
| Actividad | `MAX(r.creado_el)` contra `NOW()` **en el SQL**: `esta_semana` (< 7 días), `1_2_semanas` (7–14), `mas_de_2`, `sin_actividad` | solo el tramo, nunca la fecha |
| Nivel por tema | `jsonb_agg(r.por_tema)` → `progresoPorUnidad` → `nivelDeProgreso` | bien / regular / flojo / sin datos |

Nunca se leen `nota`, `fecha_examen`, `quiz_answers`, `comoTeFue` ni `ultimoUso`; no se reusa `armarVistaDelPrograma` (arma justo esos campos). `por_tema` trae `{tema, correctas, total}`, con `total` en respuestas (cada consigna del TP vale 2).

**Temas para reforzar:** la sección aparece solo si comparten ≥ 5; un tema entra con los alumnos que tienen ≥ 3 respuestas en él y solo si son ≥ 5; es «para reforzar» si menos de la mitad está en `bien`; hasta 5 nombres de temas, sin cantidades ni porcentajes.

### 9. Riesgos
- La casilla de BR3 «Compartir con tu profe» seguiría apareciendo en materias de programas del instituto fuera de un curso (ahí «tu profe» es el admin): con la variable prendida, BZ2 la oculta si el programa tiene `institucion_id` y muestra solo la del curso.
- `'Superior'` es el valor por defecto de la columna y no prueba mayoría de edad (`users.mayor_de_18_el`, de la 040, existe sin uso).
- Un alumno quitado puede volver con el mismo link hasta que se renueve: la pantalla de «Quitar» lo dice y ofrece «Nuevo link».
- RESTRICT hace fallar los borrados de `programas_compartidos` e `instituciones` que tengan cursos con materias (e2e `bp-br`, `br1`, `br15`, `br2`, `br3-br4`, `br7` y las siembras de instituto, cuando BZ4 cree cursos): BZ4 suelta los cursos antes. Borrar `teacher_programs` o `users` **no** falla (la materia es la hija; `docente_id` es `SET NULL`).
- El token queda en los logs de acceso de Vercel (como el de `unirse/[token]`). Se acepta.
- La docente ve el nivel por tema de pocos alumnos: es lo que cada uno consintió con su nombre; el umbral protege solo el agregado.
- El runner de migraciones parte el archivo por `;` al final de línea: ningún comentario del SQL termina en punto y coma.

## Revisión del 20/12 (revisor): cambios antes de BZ1
Lo de abajo **manda sobre** lo de arriba donde se contradigan.

1. **Los dos sentidos del consentimiento.** `cambiarConsentimiento` (`lib/progreso-compartido-server.ts`, ruta `PUT /api/autodidacta/[id]/compartir`) es el de BR3: con la 076 suma `AND curso_id IS NULL` y, si la materia está en un curso, no cambia nada y la ruta responde 409. El consentimiento hacia la docente tiene su propia función (`cambiarConsentimientoDelCurso`) y su propia ruta, con el texto que la nombra. **Test guardián de los dos sentidos:** ninguna sentencia que ponga `compartir_con_profe = TRUE` corre sin `curso_id IS NULL`, salvo la del curso (que exige `curso_id = <curso>`); y toda sentencia que ponga `curso_id = NULL` pone `compartir_con_profe = FALSE`.
2. **Archivar es salir.** Archivar una materia de un curso (el alumno, o el claim que archiva duplicadas) pone `curso_id = NULL`, `compartir = FALSE`, `retirado_en = NOW()` en la misma sentencia. Además, por las dudas, la vista y el tope de 200 materias por curso exigen `status = 'active'`.
3. **Dónde va el filtro del admin.** No en el `WHERE` de `leerVistaDelPrograma` (sacaría a los alumnos de curso de los conteos sin nombre, que siguen sumándolos), sino en el `CASE` del nombre, en `consentimientoDe` y en el `WHERE` de `decideNombreConsentido`.
4. **Qué ve la docente de quien no comparte: nada.** Ni nombre, ni conteo de «N en el curso» (reidentifica por diferencia). «Quitar» aparece solo en las filas que ve (las que comparten). Quien se sumó y no comparte no recibe ni aporta nada (no ve a nadie, no entra en ningún agregado): si el link se filtró, la salida es «Nuevo link», que no saca a nadie pero corta las nuevas altas.
5. **Consentimiento dormido.** Un curso nunca se reabre ni cambia de docente. Desasignar el programa del instituto, cambiar su nivel o despublicarlo **cierra** sus cursos (y cerrar suelta las materias, como en §2). Un curso con `docente_id` NULL (cuenta borrada) no lo lee nadie y no se puede revivir. Así, si el programa vuelve a cumplir §4, no hay consentimientos viejos esperando.
6. **Claim y unión de BS0b sin tocar BR3.** El reseteo va solo donde `curso_id IS NOT NULL` (`curso_id = NULL, compartir = FALSE`); el consentimiento de BR3 de un invitado hacia el admin sigue como hoy. En la unión, sobre la materia de `nuevo`, con una válvula que mire también `curso_id`.
7. **`quitarDocente`** pasa a `sql.transaction([...])` (el driver HTTP de Neon no tiene transacciones interactivas): soltar las materias de sus cursos, cerrar los cursos, borrar la membresía. Se reescriben los mocks de `lib/instituciones-gestion.test.ts` y el comentario que decía lo contrario.
8. **Sumarse** reusa la materia **activa** de ese programa (única por la 073) o la crea con `crearMateriaDelPrograma`; las archivadas no cuentan.
9. **Versión del texto.** La 076 suma `teacher_programs.consentimiento_version TEXT NULL`: la clave del texto aceptado en el curso (se guarda al marcar; al cambiar el texto, se vuelve a pedir).
10. **Lo que no es anonimato.** El umbral de 5 protege solo «Temas para reforzar»: la docente ve con nombre lo que cada uno consintió. La UI y `/privacidad` no lo venden como anónimo. Leído a diario, el paso de un tramo de actividad al siguiente revela un día: bajo, aceptado y escrito. La regla de ≥ 3 respuestas cuenta `total` (una consigna de TP vale 2).
11. **El runner** de BZ1 usa `resolveDbTarget` y `recordMigration(sql, '076')`, como el de la 075; `tests/migrations.test.ts` en verde (BZ1 sale de `loop6/pre`, que ya tiene la 075: no hay hueco).

## SQL de la 076 (`scripts/076-cursos-institucion.sql`)
```sql
CREATE TABLE IF NOT EXISTS cursos_institucion (
  id                     SERIAL      PRIMARY KEY,
  institucion_id         INTEGER     NOT NULL REFERENCES instituciones(id) ON DELETE CASCADE,
  docente_id             TEXT        NULL REFERENCES users(id) ON DELETE SET NULL,
  programa_compartido_id INTEGER     NOT NULL REFERENCES programas_compartidos(id) ON DELETE CASCADE,
  nombre                 TEXT        NOT NULL CHECK (char_length(nombre) BETWEEN 1 AND 80),
  token_hash             TEXT        NULL,
  vence_el               TIMESTAMPTZ NULL,
  revocado_el            TIMESTAMPTZ NULL,
  cerrado_el             TIMESTAMPTZ NULL,
  creado_el              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (token_hash IS NULL OR vence_el IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_cursos_institucion_token ON cursos_institucion (token_hash) WHERE token_hash IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_cursos_institucion_docente ON cursos_institucion (docente_id, institucion_id);
CREATE INDEX IF NOT EXISTS idx_cursos_institucion_institucion ON cursos_institucion (institucion_id);
ALTER TABLE teacher_programs ADD COLUMN IF NOT EXISTS curso_id INTEGER NULL REFERENCES cursos_institucion(id) ON DELETE RESTRICT;
ALTER TABLE teacher_programs ADD COLUMN IF NOT EXISTS consentimiento_version TEXT NULL;
CREATE INDEX IF NOT EXISTS idx_teacher_programs_curso ON teacher_programs (curso_id) WHERE curso_id IS NOT NULL;
```
Aditiva e idempotente: una tabla, una columna nullable, índices; no toca datos. Válvula: sin `MAESTRIA_INSTITUCIONES_CURSOS=1` (y `MAESTRIA_INSTITUCIONES=1`) las rutas de cursos dan 404; sin la 076, no hay cursos y BR3 lee como hoy. Solo staging (`--env=staging`).

## Archivos por ítem
- **BZ1:** la 076 y su runner; `anonymize-staging` (nombre → `'Curso ' || id`, hash y vencimiento a NULL); `lib/cursos-institucion.ts` (variable, tramos, umbrales) y `-server.ts` (`tieneLa076`, `cursosDisponibles`); los dos filtros de `lib/progreso-compartido-server.ts`; el claim en `lib/destinatario-server.ts`; tests, incluido el guardián de `curso_id = NULL`.
- **BZ2:** crear, renovar el link, cerrar, sumarse, salir, quitar; `quitarDocente` transaccional; rutas `app/api/teacher/institucion/cursos/**`, `app/(portal)/i/[slug]/c/[token]`, `app/api/i/[slug]/cursos`, `app/api/autodidacta/[id]/curso`; la casilla del curso en la materia; textos y topes; la unión de BS0b.
- **BZ3:** `leerVistaDelCurso`, `armarVistaDelCurso`, `temasParaReforzar`; `/teacher/institucion/seguimiento` (la docente con cursos ve los suyos, BV6 sigue para el admin y para quien no tiene cursos); test que falla si el SQL lee `quiz_answers`, `nota`, `score`, `fecha_examen` o `comoTeFue`.
- **BZ4:** siembra de cursos ficticios, la limpieza de staging suelta los cursos antes de borrar, `e2e/bz-seguimiento.spec.ts`.

## Para Mauro
Las 15 preguntas (sobre todo la 4, menores, y si un invitado puede compartir); el texto del consentimiento y la sección nueva de `/privacidad`; si sumarse pide la declaración de mayor de 18; si un alumno de un curso usa «Me preparo solo» con lo gratis y el pase de siempre; revisar el nivel de cada programa asignado (`'Superior'` es el valor por defecto); el procedimiento de baja de un instituto; correr la 076 y prender las variables en producción.
