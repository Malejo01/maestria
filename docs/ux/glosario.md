# Glosario de MaestrIA

Una palabra para cada cosa, en toda la app. Los textos viven en `lib/textos.ts`; si dudás cómo llamar a algo, buscá acá antes de escribir. Parte de `design-reference/sistema/voz-y-textos.md` ("Palabras que usamos y las que no") y lo completa con lo que AG6 encontró al recorrer la app (30/11/2026).

Voz: voseo siempre («subí», «elegí», «tenés»), frases cortas, sin jerga técnica. Se dice qué pasó y qué hacer, no qué falló.

## Las cosas

| Decimos | Cuándo | No decimos | Por qué |
|---|---|---|---|
| **Temario** | La lista de unidades y temas de una materia, una vez cargada o escrita. «Tu temario», «Fuera del temario», «Practicar este temario». | Programa de la materia, plan de estudios, currículum, contenidos | Es como lo llama un profe particular. |
| **Programa** | Sólo el **documento** que se sube o se lee: «Subí el programa», «Falta el programa de Física». Al leerlo, se convierte en temario. | «el programa» para hablar de la lista de temas ya cargada | Evita que «programa» y «temario» signifiquen lo mismo. |
| **Materia** | Lo que se enseña y se rinde: Física, Matemática. Una materia tiene un temario. Pantalla: «Mis materias». | Asignatura, disciplina, curso (como sinónimo) | Es lo que dice cualquier alumno. |
| **Grupo** | El conjunto de alumnos de una materia con su link o código. Es siempre el nombre en pantalla. | Aula, clase, división, comisión | «Aula» suena institucional y se crea sola. |
| **Curso** | Sólo la **modalidad** de quien da clases en una escuela o instituto («Doy clases en un curso», plan Aula, precios). Dentro de la app, ese curso es un grupo. | «curso» para el grupo en una pantalla de trabajo | Es una forma de trabajar, no un objeto de la app. |
| **Plan Aula** | El nombre propio del plan para cursos. | — | Nombre comercial; «aula» queda sólo ahí. |
| **Tarea** | Lo que el docente **manda** a un grupo o a un alumno, con desde/hasta e intentos. Pantallas: «Mis tareas», «Armar tarea», «Mandar tarea». | Asignación, trabajo práctico, deber | Nadie manda una «asignación». |
| **Cuestionario** | El **conjunto de preguntas** que se arma, se revisa, se cuenta en el plan («60 cuestionarios por mes») o se resuelve. Una tarea lleva un cuestionario. | «quiz», «test», «evaluación» | Es el objeto; la tarea es el encargo. Para el alumno: «tarea» si se la mandaron, «cuestionario» si la hizo por su cuenta. |
| **Práctica** | Lo que el alumno hace por su cuenta, sin que se la manden («Practicar este temario», «práctica extra»). | Ejercitación, entrenamiento | Verbo corto y conocido. |
| **Diagnóstico** | El cuestionario que mide de dónde parte cada uno, sin devolución hasta el final. | Evaluación diagnóstica, test de nivel | — |
| **Pregunta** | Cada ítem de un cuestionario. | Ejercicio, ítem, consigna (salvo en «respuesta larga», donde sí es la consigna) | — |
| **Banco de preguntas** | Todas las preguntas del docente, sin repetidas. | Repositorio, biblioteca | — |
| **Ficha** | Lo que sabe el docente de un alumno particular. | Perfil, legajo | — |
| **Reporte / informe** | «Reporte» = lo que un alumno avisa sobre una pregunta. «Informe» = el resumen de un grupo o de un alumno para imprimir o para la familia. | Usar uno por el otro | Dos cosas distintas. |

## Las personas

| Decimos | Cuándo | No decimos |
|---|---|---|
| **Docente** | A la persona que usa el panel, cuando se habla de ella en tercera persona o en pantallas de administración. | Profesor, maestro, tutor |
| **Tu profe** | Hacia el alumno: «Te invitó tu profe», «Tu profe cerró este grupo». | «el docente» hacia un alumno chico |
| **Alumno** | Quien practica o rinde, tenga o no cuenta. | Estudiante, chico, usuario |
| **Invitado** | El alumno que entró a un grupo con su nombre, sin cuenta. | «anónimo», «visitante» para quien está en un grupo |
| **Visitante** | Quien mira la portada o prueba la muestra, sin cuenta ni grupo. Casi no aparece en pantalla. | Invitado (es otra persona) |
| **Con cuenta / sin cuenta** | Para distinguir los dos tipos de alumno. | «registrado», «logueado» |

## Las acciones

Un verbo y un objeto, nunca «Aceptar» ni «Enviar» solos: «Armar tarea», «Agregar alumno», «Mandar tarea», «Subir programa». «Ingresar» y «Entrar» sólo para sesión y códigos de grupo; «Crear mi cuenta» para registrarse (no «Registrarse», no «Sign up»).

## La IA en los textos

Al usuario no se le habla de «IA», «modelo», «prompt», «token» ni «Gemini». El sujeto es **MaestrIA** («MaestrIA arma las preguntas», «Sugerencia de MaestrIA: revisala»). Se nombra la IA sólo cuando es inevitable, y hoy son estos casos (en `lib/textos.ts` y componentes):

- **Transparencia al corregir o explicar:** los botones del alumno «Explicar con IA» y «Explicar mi error con la IA» (`components/quiz-engine.tsx`), y el aviso del tope («Como invitado podés usar la IA N veces por día», `lib/ai-rate-limit.ts`, y «La práctica con IA para invitados llegó al límite de hoy», `lib/ai-guard.ts`): dicen qué se está usando y por qué hay un límite.
- **Muestra sin cuenta:** «no usa inteligencia artificial» (`PRACTICA_SIN_CUENTA.muestra.sinGuardar`): es justamente la garantía.
- **Pantallas de administración y de plan:** «Uso de IA», «Gasto de IA» (`ADMIN`, `SALUD`): las lee Mauro, no un docente.
- **Textos legales:** `app/(app)/terminos/page.tsx` y `app/(app)/privacidad/page.tsx` nombran la IA porque es una obligación de transparencia, y usan «aula» y «Plataforma»; son textos de Mauro, no se tocaron.

## Lo que cambió AG6

Textos: «las asignaciones» pasó a «las tareas» (`CORREGIR_TIPOS`); «programa» como lista de temas pasó a «temario» (`VALORACIONES`, `DIAGNOSTICO_DEL_CURSO`, `REPARTO`); los resultados de la lectura de archivos (`LECTURA_DE_ARCHIVO`) ya no muestran «confianza», «método heurístico» ni «estrategia híbrida»; se sacó «IA» de la lectura de archivos, el banco, el ensayo, la separación en temas, el wizard del temario y la marca; en los componentes, las esperas («Armando tus preguntas…», «Corrigiendo tu respuesta…», «Preparando la explicación…», «Leyendo el archivo…») y el modal de explicación.

Nada pendiente de vocabulario: `DIAGNOSTICO` y `MIS_MATERIAS` ya dicen «temario». Para el alumno, el vacío de «Mis tareas» habla del temario («Tu profe está armando el temario del grupo»), no de «material».
