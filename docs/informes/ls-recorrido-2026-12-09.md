# Recorrido ux-ui de «Lo que sigue» (LS2, LS4, LS5, LS6) · 9/12

Lo hizo ux-ui sobre staging (:3000), rama `loop3/integracion`, sin IA. Las capturas están en [`docs/capturas/ls/`](../capturas/ls/). Personas: Mónica (390 px), Laura (1280 px), Valen (alumna con cuenta, 390 px) y Sofi (invitada, 390 px).

## Funciona
- **LS2 «Agregar alumno»:**
  - Con una materia pide nombre y materia, y entra en 390 px.
  - «Más datos (1 completado)» funciona.
  - Con 4 materias distingue las dos Matemáticas.
  - «Otra materia» muestra su error en el campo.
  - Hay foco visible, en modo claro y en oscuro.
- **LS6 renglón del área:** se entiende sin jerga en la ficha de la materia. En el asistente «Crear materia» no se pudo ver, porque necesita IA.
- **LS5 «N alumno rindiendo ahora · Ver en vivo»:** probado de punta a punta. Lleva a la tarea abierta, con el panel «En vivo».
- **LS4 `/practicar`:**
  - «Temas de tu profe» con botones que dicen solo el tema.
  - La franja de la invitada queda debajo de la cabecera.
  - El tope de prácticas se lee claro.

## Para arreglar (pasan a «Lo que sigue», LS10–LS13)
| # | Qué | Esfuerzo |
|---|---|---|
| LS10 | **Textos de la práctica.** «Elegí un tema para practicar» en `/aulas` y en `/practicar`. La guía de la invitada no le promete «practicar solo». | bajo |
| LS11 | **Pie fijo del diálogo «Agregar alumno».** Fondo y borde, porque a 1280×800, con «Otra materia» y «Más datos», asoman campos debajo del botón. «Otra materia» no hereda en silencio el nivel y el año de la materia anterior. «Secundario» entra en 390. | bajo |
| LS12 | **Renglón del área.** Apilado en 390, porque el menú lo tapa. «Cambiar» pasa a «Cambiar de materia» y el menú a «¿De qué tipo es esta materia?». «Complejidad: basico» se muestra como texto legible. | bajo |
| LS13 | **«Ver en vivo».** Mientras carga el panel en vivo (unos 10 s) se ve «Buscando al alumno que está rindiendo…». En «Rindiendo ahora» se esconde el «hace 58 h» cuando el latido es viejo. | medio |

## Dudas, sin arreglar
- Con «Docente QA Dos» no apareció la fila de LS5. Puede ser «Tus primeros pasos» o una condición de `leerRindiendoAhora`. Con Irina sí aparece.
- Hay temas cortados con «…» en el dato, por ejemplo «Distinción del tipo de número en función…». Es contenido, viene del temario.
- «Mi progreso» con 4 materias: los dos grupos de fichas no tienen rótulo. Con 5 materias pasa a desplegable con «Materia»; no se vio en staging porque no hay alumna con 5 materias.
- El botón flotante «¿Algo no anduvo?» tapa la nota al pie de `/aulas` en 390.
- El nombre automático de la tarea («Matemática - Teoría y ejercicios - 6/12/2026») es largo.

## Datos de staging que tocó
- Creó dos veces el invitado «LS Prueba Invitada» en el grupo YTNGBZ.
- Abrió tareas como la alumna de prueba, sin guardar intentos.
