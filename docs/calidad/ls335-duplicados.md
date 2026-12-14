# LS335 · Código duplicado en lib/ y app/api/

Método: un script indexa cada función y flecha de `lib/`, `app/`, `components/` y `hooks/`, les saca el nombre y los comentarios y compara el cuerpo; después se revisaron a mano los grupos de cuerpo idéntico y las cadenas `normalize('NFD')` (41 sitios). Sin cambios de comportamiento ni de textos.

## Unificado (idénticas o equivalentes por test)

| Qué | Copias | Ahora vive en | Test |
|---|---|---|---|
| `faltaLaMigracion` (42703 o 42P01) | 12 archivos de lib/ (con 6 nombres distintos) | `lib/errores-de-base.ts` | `lib/errores-de-base.test.ts` |
| `faltaLaTabla` (42P01) | 6 archivos de lib/ | `lib/errores-de-base.ts` | ídem |
| `almacenDelNavegador` y el tipo `Almacen` (localStorage o null) | 5 (`algo-no-anduvo`, `modo-y-cantidad`, `perfil-de-inicio`, `primera-vez` como `localAlmacen`, `onboarding-docente` como `almacenLocal`) | `lib/almacen-local.ts` | cubierto por los tests de cada archivo |
| `sinTildesYEspacios` (NFD, minúscula, espacios juntos, trim) | 11 (`autodidacta`, `trabajo-practico` ×2, `calendario-examenes`, `extraer-preguntas`, `planilla-grupo`, `teacher-programs`, `area-para-generar`, `repaso`, `quiz-scope`, `pista`) | `lib/texto-comparable.ts` | `lib/texto-comparable.test.ts` |
| `sinTildesEnMinuscula` (NFD y minúscula) | 5 (`banco`, `inferir-area`, `validar-tipos-moodle`, `opciones-equivalentes`, `pista`) | `lib/texto-comparable.ts` | ídem |
| Fecha `d/m/aaaa` en hora de Argentina | 4 páginas (`admin/docentes` ×2, `reportes/[id]`, `admin/opiniones`) | `fechaCompletaAR` en `lib/fecha-ar.ts` | `lib/fecha-ar.test.ts` |
| «8 de diciembre de 2026» desde AAAA-MM-DD | 2 (`novedades` y `novedades/[slug]`) | `fechaDeDiaAR` | ídem |
| «8 de diciembre» desde AAAA-MM-DD | 2 (`informe/[token]`, `compartir-informe`) | `fechaLargaDeDiaAR` | ídem |
| `iso` (valor de la base a ISO o null) | 3 (`admin/docentes-server`, `embudo-server`, `avisos/lectura-server`) | `lib/a-iso.ts` | `lib/a-iso.test.ts` |
| `tokenConForma` (43 caracteres base64url) | 2 (`informe-familia`, `instituciones`); ambos siguen exportándolo | `lib/token-con-forma.ts` | los tests de ambos |
| `diaArgentino` = `hoyArgentino` | 2 (`avisos-guardados-server`, `preparacion`); `diaArgentino` sigue exportado | `hoyArgentino` en `lib/preparacion.ts` | los tests de ambos |
| `montoDe` (precio desde la variable de entorno) | 2 (`planes`, `precios`) | `planes.ts` (exportada) | los tests de precios |
| `sumar` (cuenta de mails por estado) | 2 (`mails-bienvenida-server`, `mails-seguimiento-server`) | `mails-seguimiento-server.ts` (exportada) | los tests de mails |
| `notaCsv` | 2 (planilla de tarea y del grupo) | `planilla-del-grupo.tsx` (exportada) | los tests de planilla |
| `ErrorDeCampo` | 2 componentes | `components/docente/error-de-campo.tsx` | los tests de ambos |
| `requireTeacher` (¿es DOCENTE en la base?) | 4 rutas de `teacher/programs` (extract, guide, raíz y `[id]`) | `lib/es-docente-server.ts` (`esDocenteEnLaBase`) | `lib/es-docente-server.test.ts` |
| `normalizeLine` | 3 (`extract`, `guide`, `leer-programa-ia`) | `lib/texto-de-programa.ts` | `lib/texto-de-programa.test.ts` |
| `isLikelyUnitLine` | 2 (`extract`, `guide`) | `lib/texto-de-programa.ts` | ídem |
| Id de ruta a entero de int4 (`leerId`, `idDe`, `idDelGrupo`) | 4 rutas | `idDeLaBaseDeRuta` en `lib/id-valido.ts` | `lib/id-valido.test.ts` |

## Distintas: NO se unificaron

- **`isLikelyUnitLine` de `lib/leer-programa-ia.ts`**: no reconoce «modulo» sin tilde; la de `extract`/`guide` sí. Unirlas cambiaría qué líneas se toman como unidad en el respaldo sin IA.
- **`idDe` de `teacher/classrooms/[id]/practica-invitados` y `practica-temas`**: usan `Number.isInteger(n) && n > 0` sin el tope de int4. Un id de 10 dígitos llega a Postgres y da 500. Es un hueco que LS298 no alcanzó (no son una copia de `idDeLaBaseDeRuta`); arreglarlo cambia 500 por 400/404. Propongo hacerlo como ítem aparte (LS298c).
- **`idPositivoDeRuta`** (solo dígitos) frente a `idDeLaBaseDeRuta` (acepta `Number('1e3')`): comportamientos distintos a propósito, cada ruta conserva el suyo.
- **Cadenas NFD con otro final** (no son la misma función): `a-reforzar`, `alumnos-docente` (ordena palabras), `area-interfaz`, `buscar-alumno` (`\p{M}`), `consigna-multiple`, `etiqueta-de-tarea`, `etiqueta-materia`, `filtrar-grupos` (trim sin juntar espacios), `practica-temas`, `progreso-compartido`, `question-dedup`, `referidos`, `short-answer-grading`, `subject-slug`, `temas-granulares`, `validar-tipos-moodle:67`, `guide/route:105`. Y los inline de `education-context` y `wizard-temario`, que siguen con su propio paso posterior.
- **`use-toast`**: `components/ui/use-toast.ts` y `hooks/use-toast.ts` son copias idénticas (reducer, toast, useToast, etc.). El primero no tiene importadores (ya anotado en LS323b) y está en `components/ui/` (vendored): no se tocó. Se puede borrar en un ítem aparte si Mauro lo confirma.
- **`faltaLaTabla` / código de error en otras formas** (`destinatario-server`, `fichas-server`, `intento-idempotente-server`): son funciones con cuerpo propio (`code === ... || ...`) y orden distinto; equivalentes a `faltaLaMigracion`, pero quedan como están para no ampliar el cambio. Candidatas a LS335b.
- **`mails-seguimiento-server:86`**: usa la lista inline en un `if`; también equivalente, también candidata.
- **Respuestas de error `Response.json` y lectura de la marca de staging**: no hay copias idénticas; cada ruta arma su mensaje y estado (textos distintos) y el marcador de entorno ya vive en `scripts/lib/db-target.ts`.
