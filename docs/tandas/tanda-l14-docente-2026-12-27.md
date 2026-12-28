# Tanda L14 · El lado docente: armar, corregir, seguir (27/12)

Foco 3 del encargo del 19/12. ux-ui recorrió `loop9/pre` en :3100, a 390 y 1280, con una docente nueva y con otra que vuelve a la semana. Encontró 8 trabas; entran las 4 de mejor impacto sobre esfuerzo. Rama: `loop9/pre`. Sin migraciones, sin IA y con textos nuevos en Borrador (L14).

| Ítem | Qué | Archivos | Criterio de aceptación |
|---|---|---|---|
| L14-a | **El repaso de un alumno y la tarea importada.** Con una tarea importada de Moodle, la ficha muestra un tema «Importadas» que no está en el temario. «Armarle una tarea nueva» llega con `temas=Importadas` y no tilda nada. «Armarle un repaso con estas (2)» carga las 2 preguntas del banco, pero «Generar la tarea» queda apagado con «Elegí al menos 1 tema». Además dice «que más erró el grupo» cuando el repaso es de una alumna | `components/subject-content.tsx`, donde se arma el link de la ficha (buscalo), `lib/textos.ts` (el bloque del repaso) y sus tests | Si lo cargado del banco cubre la cantidad pedida, se puede mandar sin elegir tema. Un tema que no está en el temario no viaja en `temas=` ni se muestra como tema: aparece como «Sin tema». Con un solo alumno, el texto lo nombra («Cargamos las 2 preguntas que erró Ana. Se pueden mandar así.»). El repaso del grupo sigue igual |
| L14-b | **«Subir programa» sin archivo.** Una materia nueva queda sin programa y la única salida es elegir un archivo. Debajo se suman «¿No tenés archivo?» y dos botones secundarios: «Usar el plan oficial» y «Escribirlo yo». Abren lo mismo que ya ofrece el lápiz «Editar» de la materia | `components/temario/seccion-temas-propios.tsx` (rama `modoSubirPrograma`), el wizard si hace falta, `lib/textos.ts` (`SUBIR_PROGRAMA`) y sus tests | Desde «Subir programa» se llega al plan oficial y a escribir el temario sin pasar por Atrás. El archivo sigue siendo la primera opción. Lo de AE3 («Lo subo más tarde», «Sin programa», la espera del alumno) no cambia |
| L14-c | **Lo que erró, legible, y «falta corregir» con salida.** «La correcta» muestra LaTeX crudo (`$\frac{5}{2}$`). Pasan por `LaTeXRenderer` la consigna, lo que marcó y la correcta. En la ficha, «falta 1 por corregir» pasa a llevar un enlace «Corregirla» (o «Corregirlas») a `/teacher/correcciones?alumno=<id>` | `components/docente/preguntas-erradas.tsx`, `components/docente/ficha-alumno.tsx` (solo esa nota), `lib/textos.ts` y sus tests | Sin `$…$` a la vista en lo que erró. El enlace tiene `min-h-11` y su nombre contiene el texto visible (LS473). Con 0 por corregir no aparece |
| L14-d | **Una nota baja aparece en «Para hoy».** Con «Debajo de 6», el mismo umbral que usa el grupo, «Hoy» suma una línea: «Ana sacó 2,5 en «…».» y «Ver lo que erró». Con varios: «3 alumnos sacaron menos de 6 en «…».». Solo tareas de los últimos 7 días, una línea por tarea y como mucho 3 | la pantalla «Hoy» del docente (buscala), su consulta, `lib/textos.ts` y sus tests | Una alumna con 2,5 hace 2 días aparece; con 7 no. Una de hace 10 días no aparece. Con más de 3 tareas se ven 3. Sale el umbral de la constante que ya usa el grupo, no un 6 escrito a mano. No suma consultas por alumno (N+1) |

**Decisiones del lead (con ux-ui):**
- **C371:** de las 8 trabas entran la 1, la 2, la 3 con la 4 y la 5. La 6 (TP a mano), la 7 (corrección larga) y la 8 (curso o grupo) quedan para L15. La 8, además, pide confirmar primero con una cuenta particular de verdad, porque el contador ya se arregló en LS2 23.3.
- **C372:** en L14-a, un tema que no está en el temario se muestra como «Sin tema», no como «Importadas». La categoría de Moodle se guarda igual; solo cambia cómo se muestra y lo que viaja en la URL. Es reversible y no toca datos.
- **C373:** L14-b no cambia AE3, que pedía subir el programa o dejarlo para después. Suma dos salidas que ya existían en otra pantalla.
- **C374:** en L14-d, «nota baja» usa el mismo umbral que el grupo y solo los últimos 7 días, para que «Hoy» no se llene con lo viejo. Como mucho 3 líneas.

**Para B** (lo vio ux-ui y no es de A): el invitado pasa por «Primeros pasos» antes de su primera tarea; el alumno ve el nombre de categoría «Importadas»; el botón flotante de comentarios tapa contenido a 390; «Confirmar» deshabilitado sin `aria-describedby` en la corrección de TP.

## Revisión (27/12)
- **L14-a, achicado (C375, reemplaza a C372).** «Sin tema» como regla general mezclaba errores de temas distintos: después «Ya lo superó» los marcaba todos juntos y escribía en la base. También escondía temas reales que la IA había parafraseado (el puente solo acepta igualdad o contención clara) y cambiaba el informe para la familia, incluidos los links ya compartidos. Quedan:
  - el botón habilitado cuando el Banco cubre la cantidad;
  - el texto del repaso que nombra al alumno;
  - el nombre sugerido;
  - «Agregar otra pregunta» oculto si no hay tema real;
  - la categoría por defecto de Moodle filtrada solo en el link `temas=`.

  Lo que se muestra no cambia. Para Mauro: una clave de tema estable antes de mostrar «Sin tema».
- **L14-c (C376):** el enlace va a `/teacher/correcciones` sin filtro, porque `filtroDeRevision` pide alumno y tarea juntos. Filtrar solo por alumno queda para L15.
- **L14-d (C377):** usa el mejor intento, como la planilla, y no la última entrega. Así quien sacó 8 y en un reintento 3 no aparece como «sacó 3».
- **L14-b:** al pasar al plan oficial, se sacan las unidades vacías que dejó «Escribirlo yo».
