# CU3 · Vocabulario de niveles y de cursos: la tabla para elegir

Estado: **pendiente de decisión de Mauro (C150, C163)**. Esta tanda no cambia ningún texto: deja la tabla, las opciones con su costo y una guardia que impide que el vocabulario crezca mientras tanto.

Líneas citadas: `lib/textos.ts` en `1fb1076e`. Pantallas: salida de `node scripts/qa/textos-por-pantalla.mjs --json` (CT1), que lista qué exportaciones de `lib/textos.ts` alcanza el código de cliente de cada ruta. Tres bloques (`ALUMNOS_DEL_PROGRAMA`, `PROFES`, `TITULOS`) el script los marca «solo servidor»: la pantalla sale de buscar quién importa la exportación.

## 1. Cómo se nombra «cómo le va a alguien en un tema»

| Bloque (ruta) | Línea | Etiquetas | Pantallas y quién la ve |
|---|---|---|---|
| `CHIP_TEMA` | `:385-389` | Dominado / Flojo / Sin datos | Ficha del alumno y temas del grupo: `/teacher/alumnos/[userId]`, `/teacher/alumnos/invitacion/[id]`, `/teacher/grupos/[id]`. **Docente.** |
| `PROGRESO_POR_TEMA.estados` | `:7026` | Bien / Regular / A reforzar / Poca práctica | `/aulas` y `/history` (progreso por tema). **Alumno.** |
| `AUTODIDACTA_PROGRESO.niveles` | `:7258` | Bien / Regular / Flojo / Sin datos | `/autodidacta/[id]` y `/history` (progreso por unidad, mensajes de «subiste / bajaste»). **Alumno (autodidacta).** |
| `ALUMNOS_DEL_PROGRAMA.nivel` | `:7407` | Bien / Regular / Flojo / Sin datos | `/admin/programas/[clave]/alumnos`. **Administración.** |
| `PROFES.ejemplo.niveles` | `:4497` | Bien / Regular / Flojo (sin «sin datos») | `/profes` y `/profes/[angulo]`, tarjeta de ejemplo. **Visitante (landing).** |
| `SEGUIMIENTO_EJEMPLO.ficha.nivel` | `:7149` | Bien / Regular / Flojo (sin «sin datos») | `/teacher/institucion/seguimiento`, ficha de ejemplo. **Docente / coordinación.** |
| `SEGUIMIENTO_CURSO.nivel` | `:7924` | Bien / Regular / Flojo (sin «sin datos») | `/teacher/institucion/cursos`, `/teacher/institucion/seguimiento` y `/autodidacta/[id]` (lo que comparte el alumno). **Docente / coordinación; el alumno ve lo que comparte.** |
| `RESULTADO_DEL_DIAGNOSTICO` (`marcaBien`, `marcaReforzar`) | `:2322-2323` | Bien / A reforzar | `/aulas`, resultado del diagnóstico. **Alumno.** |

Aparte, `MIS_ALUMNOS` (`:566-567`) dice «Tema más flojo» y «Sin datos»; está en el caparazón (35 rutas) y no es un mapa de niveles (solo una de las siete etiquetas), así que la guardia no lo mira. «A reforzar» además es el **nombre de una función** (`A_REFORZAR`, `:1878`, `:3044`): cambiarlo como etiqueta no lo cambia como nombre.

El resumen: tres vocabularios en uso («Dominado / Flojo», «Bien / Regular / Flojo», «Bien / Regular / A reforzar / Poca práctica») más la pareja «Bien / A reforzar» del diagnóstico. El docente ve «Dominado» en la ficha y «Bien» en la institución; el alumno ve «Flojo» en autodidacta y «A reforzar» en la materia del aula.

## 2. «Mis cursos» y «Cursos del instituto»

| Bloque (ruta) | Línea | Texto | Dónde y quién |
|---|---|---|---|
| `TITULOS.cursos` | `:7165` | Mis cursos | Título de pestaña (`lib/titulos.ts`). **Docente.** |
| `MIS_GRUPOS.titulo` | `:1560` | Mis cursos | Encabezado de «Hoy» en la modalidad curso (`components/docente/panel-del-docente.tsx:307`). **Docente.** |
| `MI_INICIO.opciones.cursos` | `:2260` | Mis cursos | Menú de usuario (caparazón, 35 rutas). **Docente.** |
| `ACCESOS_GRANDES.misCursos` | `:4272` | Mis cursos | Acceso grande de `/teacher` (`components/docente/accesos-grandes.tsx:44`). **Docente.** |
| `CURSOS_INSTITUTO.titulo` | `:7749` | Cursos del instituto | `/teacher/institucion/cursos`, `/teacher`, `/autodidacta/[id]`, `/teacher/institucion/seguimiento`, `/i/[slug]/c/[token]`. **Docente, coordinación y alumno que se suma.** |
| `CURSOS_INSTITUTO.docente.enCuenta.titulo` | `:7753` | Cursos del instituto | `/cuenta`. **Docente.** |
| `CURSOS_INSTITUTO` (otro título) | `:7756` | Cursos del instituto | Mismo bloque, segundo título. |

«Mis cursos» (los grupos de la modalidad curso, del propio docente) y «Cursos del instituto» (cursos con link, de la institución) conviven en la misma pantalla de «Hoy»: el docente de una institución ve las dos cosas con nombres parecidos.

## 3. Opciones

### Niveles

- **A. «Bien / Regular / Flojo / Sin datos» en todas.**
  - Claves que cambian: `CHIP_TEMA.dominado` (Dominado a Bien), `PROGRESO_POR_TEMA.estados.a_reforzar` (a Flojo) y `.poco` (a Sin datos), `RESULTADO_DEL_DIAGNOSTICO.marcaReforzar` (a Flojo) = **4 claves**. Además `PROFES`, `SEGUIMIENTO_EJEMPLO` y `SEGUIMIENTO_CURSO` no tienen «sin datos»: agregarlo es código, no solo texto (3 mapas).
  - Tests que mencionan la etiqueta que se va (búsqueda de la cadena exacta en `*.test.ts(x)` y `*.spec.ts`): «Dominado» 6 archivos / 8 líneas; «A reforzar» 10 archivos / 14 líneas (varios son del nombre de la función y no cambian); «Poca práctica» 0. Total: unos **12 a 16 archivos**.
  - Cuesta: «A reforzar» es la palabra más amable y la de la función del mismo nombre; el alumno pasaría a leer «Flojo» en la materia del aula.
- **B. Igual para la docente; para el alumno, lo de `PROGRESO_POR_TEMA` («A reforzar», «Poca práctica»).**
  - Claves que cambian: `CHIP_TEMA.dominado` (a Bien), `AUTODIDACTA_PROGRESO.niveles.flojo` (a A reforzar) y `.sin_datos` (a Poca práctica), `ALUMNOS_DEL_PROGRAMA.nivel` (idem, si administración sigue el criterio del alumno; si no, queda) = **3 a 5 claves**. Docente: queda «Bien / Regular / Flojo / Sin datos».
  - Tests: «Flojo» en los archivos de progreso del autodidacta (6 archivos: `lib/autodidacta-bi7d`, `autodidacta-progreso-bk4`, `autodidacta-progreso`, `progreso-del-alumno`, `components/autodidacta/progreso-por-unidad`, `semana-del-final`) más «Dominado» (6 archivos). Unos **10 a 12 archivos**. Hay 56 archivos que mencionan «Flojo» en total: la mayoría son de la vista docente y no cambian.
  - Cuesta: dos vocabularios (uno por rol) en vez de uno, pero cada rol ve el suyo coherente; el alumno es quien más se beneficia del tono suave.
- **C. Dejarlo como está.**
  - Claves y tests: **0**. La guardia (`tests/vocabulario-de-niveles.test.ts`) impide que se sume un mapa nuevo. Cuesta: el docente sigue viendo «Dominado» en una pantalla y «Bien» en otra.

### Cursos

- **Dejarlo como está.** 0 claves.
- **Renombrar uno de los dos.** «Mis cursos» está en 4 claves y 5 archivos de tests (`tests/bd11-titulos`, `tests/estados-vacios`, `lib/titulos.test`, `components/caparazon/menu-usuario.test`, `components/docente/accesos-grandes.test`); «Cursos del instituto» está en 3 claves de `CURSOS_INSTITUTO` y 5 archivos de tests (`components/docente/panel-del-docente.cr2.test`, `app/(app)/cuenta/page.test`, `.../institucion/cursos/page.test`, `app/(app)/teacher/page.test`, `tests/topes-de-campo`). Cuál y con qué texto es de Mauro (C27); acá no se propone ninguno nuevo.

## 4. La guardia

`tests/vocabulario-de-niveles.test.ts` recorre lo que exporta `lib/textos.ts` y falla si:

- aparece un objeto con **2 o más** valores del conjunto {Bien, Regular, Flojo, Dominado, A reforzar, Poca práctica, Sin datos} en una ruta que no está en la lista congelada (los ocho mapas de la sección 1; son los siete de la tabla de CS más `RESULTADO_DEL_DIAGNOSTICO`, que también cumple la regla);
- el valor exacto «Mis cursos» aparece en una ruta fuera de las cuatro de la sección 2.

La lista **solo puede achicarse**: si unificás o borrás un mapa, el test pide sacarlo de la lista. Corre en milisegundos (recorre el objeto ya importado, sin leer archivos).

Mutación probada: agregar `export const PRUEBA_CU3 = { nivel: { bien: 'Bien', flojo: 'Flojo' } }` a `lib/textos.ts` pone el test en rojo («vocabulario de niveles pendiente de Mauro (C150): usá uno de los mapas existentes … Mapas nuevos: PRUEBA_CU3.nivel»); sin ella, en verde.

Para decidir en cinco minutos: elegí A, B o C para niveles y «igual» o «renombrar» para cursos; con eso la tanda siguiente toca solo las claves de arriba y achica las listas del test.
