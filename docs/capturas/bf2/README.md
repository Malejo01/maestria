# BF2 · El primer día de Carla (390 px, IA real)

Carla es profe de Lengua de secundario y llega desde un anuncio de Instagram en el celular. Recorrido de punta a punta en staging con `e2e/bf2-carla.spec.ts` (viewport 390 × 844, video `carla.webm`, una captura por paso y los números en `pasos.json`).

- **Corrida con IA real** (`BF2_IA_REAL=1`): verde, 1,8 min. Haiku lee el PDF y genera, Sonnet verifica, Haiku da la pista.
- **Corrida simulada** (sin variable): verde, 1,7 min, USD 0. Sirve para el CI de staging.
- Las capturas y `pasos.json` son de la corrida real.
- **Gasto de la corrida real: USD 0,0394** (tope USD 0,50). Salió de `ai_usage_log` de la docente y del alumno invitado, antes de borrar:

| Endpoint | Modelo | Llamadas | USD |
|---|---|---|---|
| `program_extraction` (leer el PDF) | claude-haiku-5-5 | 1 | 0,0007 |
| `quiz_generation` (5 preguntas) | claude-haiku-5-5 | 1 | 0,0045 |
| `verificar_pregunta` | claude-sonnet-5-5 | 12 | 0,0342 |
| `hint` (la pista) | claude-haiku-5-5 | 1 | 0 (sin tokens registrados) |

  El verificador es el 87 % del gasto: 12 llamadas para 5 preguntas, o sea que reintenta o repasa. La pista no registró tokens, así que su costo real no se ve (ver Dudas, punto 5).

## Por paso

Los clics son los de Carla (o del alumno en el 7) que cuenta el spec: cada botón y cada campo que escribe cuenta uno. El tiempo es el del paso, con la IA esperando incluida.

| # | Paso | Clics | Tiempo | Dudas | Captura |
|---|---|---|---|---|---|
| 1 | Llega desde el anuncio (`/profes?utm_…`). La cookie `maestria_origen` queda con los 4 campos: `meta\|\|2026-12-09\|instagram\|paid\|prueba1\|a1-falta-story916` | 0 | 0,6 s | Ninguna: el título y el botón «Empezar gratis con 2 alumnos» se ven en la primera pantalla. | `01-profes-desde-instagram.png` |
| 2 | Se registra: toca «Empezar gratis…» y llega a `/sign-in?rol=docente&…`. El alta se simula (ver Límites) | 1 (con Google serían ≥ 3) | 0,2 s | La URL de ingreso lleva `modalidad=particular` aunque Carla da clases en un curso. | `02-ingreso.png` |
| 3 | «Tus primeros pasos» | 1 | 0,1 s | Llega plegada: «Tus primeros pasos · 0 de 5» es una franja, y hay que tocarla para ver el paso 1. | `03-primeros-pasos.png` |
| 4 | Sube el PDF de Lengua. «Mostrame dónde» → «Listo» (guía) → botón del temario → nivel, 2.º año, nombre de la materia → «Sí, subirlo» → elegir archivo → «Leer el archivo» → «Continuar» → «Crear materia». La IA lee en **7,5 s**: 4 unidades y 16 temas | 14 | 13 s | Es el paso más largo. La guía («Tocá este botón…») y el asistente se superponen: son dos pantallas seguidas para llegar al mismo botón. La materia hay que nombrarla a mano antes de subir el PDF. «Área: Lengua, literatura e idiomas · las preguntas prácticas van a ser textos y uso» + «Cambiar» + «?» es jerga para una profe. La lectura (7,5 s) tuvo aviso en pantalla. | `04a-programa-leido.png`, `04-materia-creada-desde-el-pdf.png` |
| 5 | Agrega 2 alumnos: «Agregar alumno» → nombre → «Agregar alumno» → «Volver al listado», dos veces | 8 | 12,8 s | El diálogo pide nivel, año, materia, «Qué prepara» y «Para cuándo» para un alumno que sólo necesita nombre. El segundo alumno tiene el botón a la vista en el listado: no hizo falta volver a «Hoy». | `05a-agregar-alumno.png`, `05b-alumno-agregado-con-su-link.png`, `05-dos-alumnos.png` |
| 6 | Genera 5 preguntas, las revisa, guarda y manda. «Crear cuestionario» → unidad → «Generar cuestionario» → enfoque → cantidad → «Generar» → «Listo: guardar» → «Mandar la tarea» ×2. Las preguntas aparecen enseguida y el verificador tarda **10,7 s** más antes de dejar guardar | 9 | 26 s | «Listo: guardar» está deshabilitado mientras verifica, y se entiende por el aviso en pantalla. El diálogo de mandar dice «Va para tu grupo de…» y «Preparando el grupo…»: Carla nunca creó un grupo, no sabe que se crea solo. Las preguntas reales de Lengua llegan con «Observa» en vez de «Observá» (voseo). | `06a-…`, `06b-revisa-tu-cuestionario.png`, `06c-mandar-la-tarea.png`, `06-tarea-mandada.png` |
| 7 | El alumno invitado entra con el código del grupo (`/aula/…`), toca «Soy …», empieza la tarea, responde 2 y en la 3 pide **una** pista (**2,5 s**) | no medido (el spec no cuenta los del alumno; son unos 10 hasta la pista) | 15 s | «Pedir una pista» se ve sin scroll en la pregunta 3. La pista llegó como «Pista general: sirve para empezar cualquier pregunta como esta. Pista: Buscá lo que te genera dudas y preguntate por qué…»: no habla del cuento. Ver Dudas, punto 5. | `07a…`, `07b…`, `07c-alumno-con-la-pista.png` |
| 8 | Carla lo ve en vivo y en «Hoy». En vivo: el grupo → «Tareas» → «1 rindiendo ahora» → fila del alumno con ✓ ✓ y la 3 abierta, **«pidió pista»** en la 3. En «Hoy», cuando termina: «1 entregó la tarea» y 5 de 5 | 1 (el spec entra por URL; a mano son unos 4: Cursos → grupo → Tareas → «rindiendo ahora») | 27 s | «1 rindiendo ahora» está a 875 px del tope: no se ve sin scroll (la pantalla mide 844). «Hoy» no dice nada del alumno que está rindiendo: sólo se ve dentro del grupo. «Hoy» dice a la vez «Alumno y Alumna no practicaron esta semana» y «1 entregó la tarea». Encabezado «Particulares 1 de 2 · Curso 1 de 35». «Hoy» no nombra a quien entregó (hay que tocar «Ver quién»). | `08a…` a `08d-hoy-con-la-tarea-hecha.png`, `08-hoy.png` |

**Total:** 34 clics y 1,8 minutos desde que Carla toca el anuncio hasta que ve a su alumno entregar. Es sólo lo que hace Carla (el alumno no está en la suma) y el paso 8 entra por URL.

## Hitos en staging (`hitos_docente`)

Cinco hitos, una fila cada uno, ninguno duplicado:

| Hito | Cuándo | Canal / UTM |
|---|---|---|
| `registro` | 08:57:30 | canal **`meta`**, `utm_source=instagram`, `utm_medium=paid`, `utm_campaign=prueba1`, `utm_content=a1-falta-story916` (la 067 está) |
| `primera_materia` | +22 s | sin canal (ver nota) |
| `primer_alumno` | +32 s | sin canal |
| `primera_tarea` | +61 s | sin canal |
| `primera_entrega` | +100 s | sin canal |

Dos aclaraciones sobre lo pedido:

1. **El canal guardado es `meta`, no `instagram`.** Un `utm_source=instagram` cuenta como anuncio de Meta (`lib/origen.ts`, `UTM_SOURCE_DE_META`); `instagram` queda en `utm_source`. En `/admin/embudo` se ve como «Anuncio de Meta». La campaña `prueba1` no empieza con `AD-`, así que va en `utm_campaign` y `ref` queda vacío (por diseño; sólo `AD-…` va en `ref`).
2. **Sólo `registro` lleva el origen.** Los demás hitos se guardan sin canal ni UTM a propósito (`lib/hitos-server.ts`: `SIN_DATOS_DE_REGISTRO`); `/admin/embudo` los une al `registro` por `user_id`. Si se espera ver el canal en cada fila, no está.

`/admin/embudo` no se miró: sigue sin haber `ADMIN_EMAILS` en staging para entrar como admin (límite de aw4). La verificación fue por SQL.

## Lo que BLOQUEA (Carla no puede seguir sola)

**Nada bloquea en esta corrida.** Carla llega a la tarea mandada, su alumno la hace con una pista y ella lo ve en vivo y en «Hoy», sin ayuda.

No se pudo probar el registro real (ver Límites): puede haber un bloqueante ahí.

## Dudas (no bloquean; van al informe)

Ordenadas por lo que más puede costar un abandono.

1. **Paso 4, 14 clics.** Guía + asistente son dos pantallas para el mismo botón. Cambio posible: `lib/textos.ts` y `components/teacher-subject-wizard.tsx`: con PDF, pedir primero el archivo y sugerir el nombre desde la lectura.
2. **Pista genérica en Lengua.** La respuesta fue la «pista general» (`general: true` en `app/api/quiz/pista/route.ts`, rama `deterministica`/`deEstrategia` de `lib/pista-ia.ts`) y el registro `hint` no tiene tokens: la IA no armó una pista de ese fragmento. Lo que promete `/profes` es «el alumno recibe una pista, nunca la respuesta»: la «pista» que vio no ayuda con el conflicto del cuento. Vale revisar con más preguntas de Lengua: es una sola muestra.
3. **«Hoy» sin el alumno en vivo.** En «Hoy» no aparece que un alumno esté rindiendo; sólo está en el grupo → «Tareas», con «1 rindiendo ahora» fuera de la primera pantalla (875 px).
4. **Mensajes que se contradicen en «Hoy».** «Alumno y Alumna no practicaron esta semana» arriba y «1 entregó la tarea» abajo. «Particulares 1 de 2 · Curso 1 de 35» para una profe con 2 alumnos en un grupo.
5. **Costo de la pista sin medir.** El registro `hint` guarda 0 tokens: el gasto de la pista no se ve en `ai_usage_log`.
6. **Verificador:** 12 llamadas de Sonnet para 5 preguntas (USD 0,034, casi todo el gasto), y 10,7 s extra antes de poder guardar.
7. **Texto.** Preguntas con «Observa» en vez de «Observá» (voseo). «Tus primeros pasos» plegada en la primera pantalla. Ingreso con `modalidad=particular` para una profe de curso.

## Límites (no probado)

- **El registro.** `/sign-in/dev` sólo entra a usuarios que ya existen y `registro` se marca únicamente cuando el alta crea la fila (callback `signIn` de `auth.ts`, `xmax = 0`). El spec crea la docente con `crearDocente` (@staging.invalid, `modalidad: 'curso'`) y escribe el hito `registro` con los datos de la cookie, igual que `aw4-hitos`. **[NO PROBADO]** el alta real con Google desde el celular, ni cómo la cookie viaja por el OAuth, ni la pantalla «¿Cómo das clases?» de una docente nueva.
- **`/admin/embudo`:** sin `ADMIN_EMAILS` en staging no se entra como admin. Verificado por SQL.
- **Sin `BF2_IA_REAL`** la pista es una respuesta simulada en el navegador: el servidor no la registra y el «pidió pista» del seguimiento en vivo no se prueba (queda anotado en el spec). Con la variable sí se prueba.
- **Los clics del alumno** no se cuentan.

## Cómo correrlo

Con `npm run dev:staging` en `http://localhost:3000` (el lead lo levanta):

```
npx playwright test e2e/bf2-carla.spec.ts --project=escritorio                    # simulado, USD 0
BF2_IA_REAL=1 npx playwright test e2e/bf2-carla.spec.ts --project=escritorio      # IA real, unos USD 0,04
```

La config sólo tiene el proyecto `escritorio`; el spec fuerza el viewport de 390 px. El PDF se regenera con `node qa-fixtures/bf2/generar.mjs`. La docente (`stg-bf2-carla-…@staging.invalid`) y todo lo que crea se borran al final, aunque falle.
