# MaestrIA · Recorrido de UX del 6/12/2026 (Claude, en Chrome)

Lo hizo Claude, después de publicar el loop del 5/12 (#276). Recorrió la app en Chrome sobre staging, con el código publicado y Claude Haiku real:
- como **docente nueva**: crear la materia, generar, revisar, mandar, agregar un alumno, buscarlo, la demo y «¿Cómo hago…?»;
- como **alumna invitada**: entrar con el link, hacer la tarea y ver la explicación del error;
- de nuevo como docente: el **seguimiento en vivo**.

El encargo que sale de acá es `docs/tandas/loop-2026-12-07.md`.

## Lo que funciona muy bien (no tocar)
- **Generar:** 10 preguntas en unos 13 s, que van apareciendo una por una, con buen nivel didáctico.
- **Revisar antes de guardar:** Editar, Rehacer (unos 10 s) y Borrar en cada pregunta.
- **El modo, la cantidad y «Generar»:** el − / +, los atajos y el botón que dice qué va a hacer.
- **Mandar la tarea:** link, «Copiar el link» y el mensaje de WhatsApp listo y editable.
- **Agregar alumno:** nombre, nivel, qué prepara y la fecha. Después aparece «Pasale este link a Lucía».
- **Entrada del alumno:** «¿Sos alguno de estos? → Soy Lucía», sin cuenta.
- **Explicación del error con IA:** clara, con voseo y paso a paso.
- **Seguimiento en vivo:** «Rindiendo · 1 2 3 … 10».
- **Buscador de alumnos:** encuentra sin tildes y Enter abre la ficha.
- **«Para hoy»:** «A Lucía le quedan 12 días para la mesa → Armar práctica».
- **«Tus primeros pasos»** con «Mostrame dónde».
- **Precios:** claros.

## P0 · Bloquean los anuncios
1. **Claves incorrectas: 3 de 11 preguntas** (2.º año, números racionales; incluye una rehecha):
   - −7/4 marcada «más cerca de −1» (es −2), y la explicación también estaba mal;
   - en notación científica, la opción correcta afirmaba que «−5 es mayor en valor absoluto que −6», y ninguna opción tenía una justificación correcta;
   - al ordenar −7/2, −3,6 y −10/3, la explicación daba el orden correcto, pero la clave marcaba otra opción.

   Como alumna, respondí el orden correcto y quedó marcado incorrecto. El barajado de opciones (`shuffleAndRenumber`) reasigna bien la clave: el error viene del modelo.
2. **Si la generación falla, no hay salida:** aparece «No pudimos armar el cuestionario…» con 0 preguntas, «Listo: guardar» queda deshabilitado para siempre y no hay «Reintentar».
3. **Mandar una tarea a un solo alumno:** el propio «¿Cómo hago…?» responde que hay que crear un grupo con solo ese alumno.
4. **La pista:** `/profes` promete «si se traba, recibe una pista», pero en las tareas no hay botón de pista.

## P1 · Le hacen perder a una docente nueva
5. **Crear materia:** la «metodología de enseñanza» es un campo de texto **obligatorio**.
6. **Subir el programa** está escondido en «Agregar temas personalizados», y el paso del temario vuelve a mostrar todas las materias del plan.
7. **Después de «Listo: guardar»,** las acciones quedan fuera de la vista. «Asignar a un grupo» y «Compartir» abren lo mismo.
8. **Contadores que no coinciden:** la barra dice «1 de 10» y el menú «0 de 10»; el grupo dice «0 alumnos» con uno invitado; «Volver al listado» lleva a Mis grupos.
9. **Vocabulario:**
   - Teórico/Práctico/Mixto contra Teoría/Ejercicios/Teoría y ejercicios;
   - el alumno ve «MODO MIXTO – …»;
   - la pestaña «Cursos» muestra «Mis alumnos»;
   - «Importar» y «Corregir» en Tareas son ambiguos.
10. **«¿Cómo hago…?»** está al fondo de un menú de 15 ítems y no conoce lo de AO y AP: a «imprimir la tarea» responde «Esto no lo sé contestar».
11. **La demo:**
    - ofrece «Ahora con tu materia» y «Borrar el ejemplo» al empezar;
    - no muestra el resultado por pregunta;
    - dice «para no gastar nada»;
    - la materia de ejemplo es de nivel Superior aunque la docente eligió Secundario;
    - el globo tapa botones.
12. **`/profes`:**
    - la tarjeta de ejemplo tiene una X que no hace nada;
    - aparece la insignia «sin verificar»;
    - todas las barras son naranjas, incluso la de 75 %;
    - no hay ninguna imagen ni video de la app real.
13. **Grupo:** el botón principal es «Armar diagnóstico» aunque haya diagnósticos, y «Cerrar grupo» queda muy a mano.
14. **«Hoy» con más de 70 alumnos:** «Esta semana» es una sola columna larga y dice «Nadie practicó todavía» encima de alumnos con entregas.

## P2 · Pulido
15. El globo de «Mostrame dónde» vuelve a aparecer en Mis alumnos aunque el paso ya esté hecho.
16. El link del grupo muestra la lista de nombres invitados. **Mauro decidió dejarlo así.**
17. Los temas le aparecen al alumno con el texto curricular completo, muy largo.
18. Con poca altura de pantalla, el pie fijo tapa contenido.
19. **Staging:** queda al menos un usuario con un nombre real sin anonimizar. Hay que volver a correr la anonimización.

## Lo que no se probó
- **El celular a 390 px:** no se pudo achicar la ventana. Va en AU2.
- **Mercado Pago:** va en AU3.
- **Qué plan recibe una docente recién registrada:** una cuenta de staging decía «prueba, quedan 10 días · 0 de 10», mientras que la oferta es «gratis con 2 alumnos». Va en AU5.
