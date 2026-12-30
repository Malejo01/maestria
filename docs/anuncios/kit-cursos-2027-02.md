# Kit de anuncios · docentes de curso, febrero 2027 (L66-5) · Borrador

> **Borrador L66.** Nada de esto está publicado ni gastó plata, y los textos los aprueba Mauro. Se revisó cada frase contra el código de `loop10/pre`, sin levantar la app: **faltan las capturas**. El recorrido de `/cursos` al primer alumno pasa en la app local (`e2e/l66-cursos.spec.ts`, con la generación simulada). La campaña sale antes del 15/2 y depende de dos decisiones de «Para Mauro».

## Lo que se puede decir (y lo que no)

Se puede:
- Las preguntas de la tarea salen del programa y los temas que carga la docente [^1].
- La docente puede revisarlas antes de mandarlas [^2].
- El curso entra con un link o un código; cada alumno pone su nombre y no necesita cuenta [^3].
- Si el alumno se traba, puede pedir una pista [^4]. (No: «nunca la respuesta». Tampoco hay pista en diagnósticos, ni con tiempo límite, ni con devolución al final.)
- Totales del curso tema por tema [^5].

No se puede:
- «Gratis», en ninguna forma, hasta que Mauro decida qué se le promete a quien da clases en un curso (O4). Hoy el código deja sin pagar **un solo curso** de hasta 35 alumnos y 10 usos de la IA cada 30 días [^6], pero `/cursos` no lo dice. Ojo: los 10 no son tareas. Cuenta cada pedido a la IA: armar una tarea, regenerar una pregunta en «Revisá y aprobá», corregir tipos y los diagnósticos. Una docente que arma 5 tareas y regenera 5 preguntas llega al tope. Hasta que Mauro decida si regenerar descuenta, el kit no dice «10 tareas».
- Nada sobre cursos de un instituto adherido: ahí las tareas no les llegan a las alumnas (C347, abierta).
- El informe para imprimir o Moodle como si vinieran sin pagar: son de un plan pago [^7].
- «Corrige todo solo», «te ahorra X horas», «sin límites»: no está medido o no es así.
- La práctica libre como «revisada por vos»: genera sin revisión. Los textos hablan solo de las tareas.

## Público sugerido

- Argentina. Docentes de **secundario**. Sin pagar entra con link **un solo curso**: en el segundo, el alumno ve «Este curso todavía no recibe alumnos por link. Avisale a tu docente.», y en el primero, el alumno 36 ve «Este curso está completo.».
- Intereses: «Educación», «Docentes», «Educación secundaria», «Google Classroom». Sin listas ni datos de contacto.
- Edad 25 a 55. Celular primero (4:5 y 9:16).
- Sin remarketing: `/cursos` no tiene píxel.

## Ángulo 1 · «La práctica de tu curso, con tu programa»

- **Texto principal (Borrador L66):** Cargás el programa de tu materia, elegís los temas y MaestrIA arma las preguntas de la tarea. Podés revisarlas antes de mandarla a tu curso.
- **Título (≤ 40):** `La práctica de tu curso, con tu programa` (40)
- **Descripción (≤ 30):** `Vos podés revisarlas` (20)
- **Captura:** pendiente. La pantalla «Revisá y aprobá» de una tarea, con sus botones por pregunta [^2].
- **UTM:** filas 1 a 4.

## Ángulo 2 · «Tu curso entra con un link»

- **Texto principal (Borrador L66):** Mandás la tarea y pasás un link. Cada alumno entra con su nombre, sin crear una cuenta, y la resuelve desde el celular. En las tareas de práctica, si se traba, puede pedir una pista.
- **Título (≤ 40):** `Tu curso entra con un link` (26)
- **Descripción (≤ 30):** `Sin crear cuentas` (17)
- **Captura:** pendiente. La pantalla del link del curso a 390 px, con un grupo de ejemplo [^3].
- **UTM:** filas 5 a 8.

## Ángulo 3 · «Qué repasar, tema por tema»

- **Texto principal (Borrador L66):** Cuando tu curso resuelve las tareas, ves los totales tema por tema y decidís qué volver a explicar. Sin armar planillas.
- **Título (≤ 40):** `Qué repasar, tema por tema` (26)
- **Descripción (≤ 30):** `Los totales del curso` (21)
- **Captura:** pendiente. La pestaña de temas del curso, con datos de ejemplo de staging [^5].
- **UTM:** filas 9 a 12.

## Todas las UTM completas

Dominio: `https://maestria-edu.vercel.app` (el de `lib/sitio.ts`). Ruta: `/cursos`. `utm_medium=paid` y `utm_campaign=cursos-2027-02` van siempre.

| # | Canal | Formato | utm_source | utm_content | Link |
|---|---|---|---|---|---|
| 1 | Instagram | 4:5 | instagram | a1-programa-feed45 | `https://maestria-edu.vercel.app/cursos?utm_source=instagram&utm_medium=paid&utm_campaign=cursos-2027-02&utm_content=a1-programa-feed45` |
| 2 | Instagram | 9:16 | instagram | a1-programa-story916 | `https://maestria-edu.vercel.app/cursos?utm_source=instagram&utm_medium=paid&utm_campaign=cursos-2027-02&utm_content=a1-programa-story916` |
| 3 | Facebook | 4:5 | facebook | a1-programa-feed45 | `https://maestria-edu.vercel.app/cursos?utm_source=facebook&utm_medium=paid&utm_campaign=cursos-2027-02&utm_content=a1-programa-feed45` |
| 4 | Facebook | 9:16 | facebook | a1-programa-story916 | `https://maestria-edu.vercel.app/cursos?utm_source=facebook&utm_medium=paid&utm_campaign=cursos-2027-02&utm_content=a1-programa-story916` |
| 5 | Instagram | 4:5 | instagram | a2-link-feed45 | `https://maestria-edu.vercel.app/cursos?utm_source=instagram&utm_medium=paid&utm_campaign=cursos-2027-02&utm_content=a2-link-feed45` |
| 6 | Instagram | 9:16 | instagram | a2-link-story916 | `https://maestria-edu.vercel.app/cursos?utm_source=instagram&utm_medium=paid&utm_campaign=cursos-2027-02&utm_content=a2-link-story916` |
| 7 | Facebook | 4:5 | facebook | a2-link-feed45 | `https://maestria-edu.vercel.app/cursos?utm_source=facebook&utm_medium=paid&utm_campaign=cursos-2027-02&utm_content=a2-link-feed45` |
| 8 | Facebook | 9:16 | facebook | a2-link-story916 | `https://maestria-edu.vercel.app/cursos?utm_source=facebook&utm_medium=paid&utm_campaign=cursos-2027-02&utm_content=a2-link-story916` |
| 9 | Instagram | 4:5 | instagram | a3-temas-feed45 | `https://maestria-edu.vercel.app/cursos?utm_source=instagram&utm_medium=paid&utm_campaign=cursos-2027-02&utm_content=a3-temas-feed45` |
| 10 | Instagram | 9:16 | instagram | a3-temas-story916 | `https://maestria-edu.vercel.app/cursos?utm_source=instagram&utm_medium=paid&utm_campaign=cursos-2027-02&utm_content=a3-temas-story916` |
| 11 | Facebook | 4:5 | facebook | a3-temas-feed45 | `https://maestria-edu.vercel.app/cursos?utm_source=facebook&utm_medium=paid&utm_campaign=cursos-2027-02&utm_content=a3-temas-feed45` |
| 12 | Facebook | 9:16 | facebook | a3-temas-story916 | `https://maestria-edu.vercel.app/cursos?utm_source=facebook&utm_medium=paid&utm_campaign=cursos-2027-02&utm_content=a3-temas-story916` |

`utm_content` solo se guarda con la migración 067 corrida; sin ella queda la campaña y se pierde el detalle por anuncio.

## Para Mauro

| Decisión | Opciones | Mi sugerencia |
|---|---|---|
| Qué se promete sin pagar (O4) | (a) decir «un curso de hasta 35, sin pagar». Es lo que el código ya le da hoy a quien entra por `/cursos`, se diga o no, aunque el comentario de `CURSOS_LANDING` diga que está sin decidir; (b) no decir nada | (a): sin una palabra sobre el costo, quien llega no sabe si puede probar |
| Píxel y canal propio de `/cursos` (punto 8) | (a) píxel como en `/profes`; (b) medir solo por UTM en la base | Hoy es (b): Meta no puede optimizar por registro |
| Ángulo para arrancar | 1, 2 o 3 | 2: el link sin cuenta es lo que se entiende en un segundo |

## Falta antes de publicar

1. Las capturas de la tabla de abajo (L67-5), todavía sin correr.
2. LCP de `/cursos` y `/profes` a 390 con red lenta, sobre el build (abajo), todavía sin correr.
3. La respuesta de Mauro a O4 y al punto 8.

## Capturas y peso (L67-5): cómo se corren

Antes, en tres terminales o en segundo plano (las levanta el lead):

1. El build en :3200, ya compilado: `MAESTRIA_RAIZ_ENV="<repo principal>" node scripts/qa/prod-contra-staging.mjs --puerto=3200 --sin-ia`
2. El ingreso de desarrollo en :3100 (`npm run dev:staging` en ese puerto): el build no tiene `/sign-in/dev`.

`<repo principal>` es la carpeta que tiene `.env.staging.local`. El script siembra una docente, un curso «2.º B» y ocho alumnos ficticios (`eqa-l67-…`), y los borra al terminar. Cada comando deja las dos medidas, 1080 × 1350 (`-feed45`) y 1080 × 1920 (`-story916`), en la carpeta de `--salida`, fuera del repo (es obligatoria).

| Captura que pide el kit | Ángulo | Pantalla | Archivos | Comando |
|---|---|---|---|---|
| «Revisá y aprobá» de una tarea, con sus botones por pregunta | 1 | `/teacher?seccion=tareas&revisar=<borrador>` | `a1-programa-*.png` | `MAESTRIA_RAIZ_ENV="<repo principal>" npx tsx scripts/qa/capturas-cursos.ts --env=staging --salida="<carpeta temporal>/l67-5" --solo=revisar` |
| El link del curso, con un grupo de ejemplo | 2 | `/teacher/grupos/<id>` | `a2-link-*.png` | `MAESTRIA_RAIZ_ENV="<repo principal>" npx tsx scripts/qa/capturas-cursos.ts --env=staging --salida="<carpeta temporal>/l67-5" --solo=link` |
| La pestaña de temas del curso, con datos de ejemplo | 3 | `/teacher/grupos/<id>?pestana=temas` | `a3-temas-*.png` | `MAESTRIA_RAIZ_ENV="<repo principal>" npx tsx scripts/qa/capturas-cursos.ts --env=staging --salida="<carpeta temporal>/l67-5" --solo=temas` |

Sin `--solo` salen las tres de una vez. El ancho es 360 px a densidad 3 (no 390) para que la imagen mida exactamente 1080. La dirección del link se escribe con la del sitio en lugar de `localhost:3200`.

Peso de carga, sobre el mismo build (solo lee; no necesita :3100):

`node scripts/qa/medir-lcp.mjs --base=http://localhost:3200 --rutas=/cursos,/profes`

Meta: LCP de 2,5 s o menos a 390 con red lenta.

## Notas al pie: de dónde sale cada afirmación

[^1]: `CURSOS_LANDING` en `lib/textos.ts` y la creación de materia (programa propio o plan oficial).
[^2]: La pantalla «Revisá y aprobá»: `components/docente/revision-en-vivo.tsx`.
[^3]: `app/(aula)/aula/[codigo]/page.tsx` y `app/api/classrooms/join/route.ts` (invitado con nombre; hay un tope de 60 invitados nuevos por día y por grupo, `lib/classroom-guest-cap.ts`).
[^4]: `app/api/quiz/pista/route.ts`.
[^5]: La pestaña de temas del grupo, `components/docente/grupo/pagina-del-grupo.tsx`, con `/api/teacher/classrooms/[id]/report`. No pide plan.
[^6]: `lib/planes.ts`: `cabeEnElGratis`, `CURSOS_GRATIS` (1), `alumnosMaximosPorCurso` (35) y `CUESTIONARIOS_GRATIS_POR_DEFECTO` (10). Las variables de Vercel pueden cambiar esos números.
[^7]: `permiteImprimirYMoodle` en `lib/planes.ts`: todo estado menos el gratis.
