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
- «Gratis», en ninguna forma, hasta que Mauro decida qué se le promete a quien da clases en un curso (O4). Hoy el código deja un curso de hasta 35 con 10 tareas cada 30 días sin pagar [^6], pero `/cursos` no lo dice.
- Nada sobre cursos de un instituto adherido: ahí las tareas no les llegan a las alumnas (C347, abierta).
- El informe para imprimir o Moodle como si vinieran sin pagar: son de un plan pago [^7].
- «Corrige todo solo», «te ahorra X horas», «sin límites»: no está medido o no es así.
- La práctica libre como «revisada por vos»: genera sin revisión. Los textos hablan solo de las tareas.

## Público sugerido

- Argentina. Docentes de **secundario** con uno o más cursos.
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

- **Texto principal (Borrador L66):** Mandás la tarea y pasás un link. Cada alumno entra con su nombre, sin crear una cuenta, y la resuelve desde el celular. Si se traba, puede pedir una pista.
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
| Qué se promete sin pagar (O4) | (a) decir «un curso de hasta 35, sin pagar», que es lo que hace hoy el código; (b) no decir nada | (a): sin una palabra sobre el costo, quien llega no sabe si puede probar |
| Píxel y canal propio de `/cursos` (punto 8) | (a) píxel como en `/profes`; (b) medir solo por UTM en la base | Hoy es (b): Meta no puede optimizar por registro |
| Ángulo para arrancar | 1, 2 o 3 | 2: el link sin cuenta es lo que se entiende en un segundo |

## Falta antes de publicar

1. Capturas 1080 × 1350 y 1080 × 1920 de la app local con staging.
2. LCP de `/cursos` a 390 con red lenta: `node scripts/qa/medir-lcp.mjs --rutas=/cursos` sobre el build.
3. La respuesta de Mauro a O4 y al punto 8.

## Notas al pie: de dónde sale cada afirmación

[^1]: `CURSOS_LANDING` en `lib/textos.ts` y la creación de materia (programa propio o plan oficial).
[^2]: La pantalla «Revisá y aprobá»: `components/docente/revision-en-vivo.tsx`.
[^3]: `app/(aula)/aula/[codigo]/page.tsx` y `app/api/classrooms/join/route.ts` (invitado con nombre; hay un tope de 60 invitados nuevos por día y por grupo, `lib/classroom-guest-cap.ts`).
[^4]: `app/api/quiz/pista/route.ts`.
[^5]: La pestaña de temas del grupo, `components/docente/grupo/pagina-del-grupo.tsx`, con `/api/teacher/classrooms/[id]/report`. No pide plan.
[^6]: `lib/planes.ts`: `cabeEnElGratis`, `CURSOS_GRATIS` (1), `alumnosMaximosPorCurso` (35) y `CUESTIONARIOS_GRATIS_POR_DEFECTO` (10). Las variables de Vercel pueden cambiar esos números.
[^7]: `permiteImprimirYMoodle` en `lib/planes.ts`: todo estado menos el gratis.
