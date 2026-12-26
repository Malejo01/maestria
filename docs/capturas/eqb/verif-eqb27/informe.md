# Verificación de EQB27 en staging · 23/12

`localhost:3400`, usuario `eqb-nueva-3` (docente de curso, plan gratis), a 1280 y 390, modo claro, IA simulada (no se generó nada). No se importó, no se mandó ninguna tarea, no se compró nada y no se mandaron mails.

**Resultado:** 2 OK (H2, mandar a 3°B), 4 parciales (H1, H3, H5, H15). **Queda 1 P0 nuevo:** el link de 3°B, que la app ofrece como botón principal, rechaza a los alumnos.

| Punto | Estado | Resumen |
|---|---|---|
| 1 · H1 importar y muro | Parcial | Los textos están bien. En 3°B se copia un link que no recibe (P0). |
| 2 · H2 «+ Curso» | OK | Abre las 4 veces y con teclado. |
| 3 · H3 invitados | Parcial | Tabla, filtros y CSV coinciden. El selector de «Mandar» sigue contando 1. El impreso no se pudo ver. |
| 4 · H5 «curso» | Parcial | Diálogo y guía de «Hoy» bien. «Cómo hago» y la pantalla del alumno siguen con «grupo». |
| 5 · H15 «Copiar link» | Parcial | Es el único primario en 3°B. El vacío de Tareas no tiene ese botón. Y el link no recibe (P0). |
| 6 · Mandar a 3°B | OK | Dice «Este curso todavía no tiene alumnos. …». |
| 7 · Errores y axe | OK | Sin errores de consola ni de hidratación (solo el 402 esperado del muro). axe: 0 serios o críticos. Sin desborde horizontal. |

## Detalle por punto

### 1 · H1: parcial
- En 1284 y 1285, con el CSV de 5 nombres, se ven «Para tu curso, pasales el link», «Copiar el link del curso» y «El plan gratis recibe por link en un solo curso.». No aparece «plan Particular» ni pago (`03-importar-*`).
- El código copiado es el del curso elegido: 1284 `/aula/G5AWZ2`, 1285 `/aula/YJHQ8E` (`04-*`).
- Muro («Agregar alumno»): mismo texto, sin plan ni pago; copia `G5AWZ2` (`08-*`, `09-*`).
- «Cargar solo 2 por nombre»: la cuenta ya no tiene lugar por nombre, así que se probó cambiando `libres` en el navegador (simulado, sin importar). Se ve como secundario al lado de «Copiar el link del curso» (`06-*`).
- Lo que falla es 3°B: ver N1.

### 2 · H2: OK
«+ Curso» desde «Cursos» abre; se cerró con Cancelar, Escape, la X y Cancelar, y volvió a abrir siempre. Al cerrar queda `?seccion=alumnos`, el foco vuelve a «+ Curso» y al recargar no se reabre.

### 3 · H3: parcial
- Bien: Ana y Bruno en la tabla con «Todavía no entró»; «Alumnos (3)», «Todos (3)», «sin actividad 3», «Quién falta (3)», «Entregaron 0 de 3»; «Esta semana» sin pestaña «Particulares»; el CSV lista a los 3.
- **Sigue mal:** el selector «A qué curso» de «Mandar la tarea» dice «EQB-27 3°A · 1 alumno», y en el mismo diálogo «A quién» dice «Todo el curso (3)».
- **No verificado:** el informe para imprimir. En el gratis, `/teacher/grupos/1284/imprimir` muestra «…vienen con un plan pago.» (`16-*`). El código sí suma a los invitados y hay test (`informe-para-imprimir.test.tsx:54`); no se vio en pantalla.

### 4 · H5: parcial
- Bien: «Crear un curso», «Cada curso trabaja con una materia», «Nombre del curso», «Crear curso», «Ponele un nombre al curso.»; guía de «Hoy»: «Mandáselo a un curso».
- Falta: en «Cómo hago» se lee «Crear un grupo o curso» y «Mandar una tarea a un grupo» (`lib/como-hago.ts:92,126-133,166-179`); el alumno lee «Entrar al grupo» y «Al entrar al grupo aceptás» (`lib/textos.ts:145`).

### 5 · H15: parcial
En 3°B el único primario es «Copiar link» (cabecera). En «Tareas», el vacío solo tiene «Mandar tarea» (secundario) y en «Alumnos» tiene «Copiar el link» (secundario). A 390 el primario queda arriba, separado del vacío (`15-tareas-1285-390.png`).

### 6 · Mandar: OK
Con 3°B: «Este curso todavía no tiene alumnos. Te damos un link para que entren con su nombre.» No se mandó; se cerró con Escape. Sigue pendiente H4: 3°B viene preseleccionado y «Mandar la tarea» habilitado.

## Lo nuevo

### P0 · N1. El link de 3°B rechaza a todos, y la app lo ofrece como lo primero
- **Qué ve:** en 3°B, «Copiar link» como primario y «compartí el link o el código YJHQ8E»; en «Importar una lista» de 3°B, «Tu curso entra completo, hasta 35, si les pasás el link» y «Copiar el link del curso».
- **Qué pasa:** el alumno que abre ese link lee «Este curso está completo. Avisale a tu docente.» (probado, `05-alumno-link-3B-390.png`; no se creó el alumno). El curso tiene 0 alumnos: 3°A ya ocupa el único curso gratis (`lib/planes.ts`, `cursoTieneLugar`).
- **Por qué la frena:** pasa el link a 30 chicos y ninguno entra. «Recibe por link en un solo curso» no dice cuál.
- **Propuesta (solo pantalla, sin tocar cupos):** con gratis + curso, si otro curso abierto ya tiene `member_count > 0` y este 0:
  - en la cabecera y el vacío (`pagina-del-grupo.tsx`, `planilla-del-grupo.tsx`), la vista previa de importar (`importar-alumnos.tsx`) y «Cursos» (`mis-grupos.tsx`), no ofrecer copiar; mostrar un `Aviso` (`components/sistema/aviso.tsx`);
  - título: `Este curso todavía no puede recibir por link`
  - texto: `Con el plan gratis el link funciona en un solo curso, y ya lo está usando EQB-27 3°A.` (con el nombre real)
  - botón: `Ver los planes`.
  - Cuando ninguno tiene alumnos, decir en la cabecera y al crear el segundo curso: `Con el plan gratis, el primer curso donde entre un alumno es el único que recibe por link.`
- Esfuerzo M. Impacto muy alto. Para Mauro: si el segundo curso no debe recibir, ¿se avisa también al crearlo?

### P1 · N2. El selector de curso cuenta distinto que la página del curso
`components/share-quiz-dialog.tsx:541` usa `opcion.member_count`. La API ya devuelve `student_count` (`app/api/teacher/classrooms/route.ts:68`): usarlo ahí y revisar «sin alumnos» (un curso solo con invitados no está vacío). Esfuerzo S. Impacto alto.

### P2 · N3. La guía «Grupos y alumnos» contradice lo nuevo
`content/ayuda/grupos-y-alumnos.md:24` dice que al tercero se le ofrece el plan Particular y habla de «grupo». Agregar: `Si das cursos: con el plan gratis podés cargar 2 alumnos por nombre; el curso entra completo, hasta 35, por su link (un solo curso).` Esfuerzo S. Impacto medio.

### P2 · N4. El rechazo al alumno aparece lejos del botón y dice algo que no es
En `/aula/<código>` a 390 el error queda debajo de «Ya tengo cuenta», en texto chico. Ponerlo encima de «Entrar al grupo» y, si el curso no tiene a nadie, `Este link todavía no recibe alumnos. Avisale a tu docente.` (`app/api/classrooms/join/route.ts:132`). Esfuerzo S. Impacto medio.

### P2 · N5. El contador sigue llamando «Particulares» a los invitados del curso
«Particulares 2 de 2 · Curso 1 de 35», en naranja, al lado de un curso de «3 alumnos» (`contador-del-plan.tsx`). En curso: `2 de 2 por nombre · 1 de 35 por link`. Es el hallazgo 9, todavía abierto. Esfuerzo S. Impacto medio.

### P3
- N6. El muro dice «Copiar el link del curso» sin nombrar cuál, con 2 cursos abiertos. Usar `Copiar el link de EQB-27 3°A` cuando haya más de un curso abierto (`muro-del-tercer-alumno.tsx`).
- N7. «Imprimir informe» está en el menú sin avisar que es de plan pago. Agregar `components/sistema/distintivo-plan.tsx`.
- N8. El vacío de «Tareas» de un curso sin alumnos podría llevar el mismo «Copiar el link» que el de «Alumnos» (solo en el curso que recibe).

## No probado
Modo oscuro, `prefers-reduced-motion` (el scroll de importar lo respeta por código), contorno de foco en los botones nuevos (solo orden de `Tab` en importar), mensaje posterior al envío (hallazgo 12: el texto en singular y el de curso existen en `lib/textos.ts:1471-1473`) y el informe impreso.

## 3 cambios de mejor impacto/esfuerzo
1. **N2:** contar con `student_count` en el selector de «Mandar».
2. **N1:** no ofrecer el link de un curso que no recibe y decir cuál sí.
3. **N3 y H5:** «curso» en «Cómo hago», en la pantalla del alumno y en la guía de la ayuda.

## Qué quedó en staging
Sin cambios de datos buscados. Solo intentos rechazados: «Agregar alumno» `eqb-Ivan Demas` (402) y `eqb-Prueba Rechazo` en el link de 3°B.
