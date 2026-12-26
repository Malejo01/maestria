# Recorrido EQB27 · 23/12 · Primera vez, docente de curso (persona Laura)

Staging en `localhost:3400`, usuario `eqb-nueva-3` (cuenta nueva, plan gratis). Profesora de secundaria con 2 cursos de 30 alumnos. Primero a 1280 × 800 (pasos 1 a 6) y después a 390 × 844 (pasos 2, 5 y 6). La generación se simuló en el navegador (`page.route` de `/api/generate-quiz`). No se mandaron mails ni se usó IA real.

**Resultado:** llega sola a materia, curso, tarea y envío. **No puede cargar su curso por nombre y la app no le dice cómo tenerlo gratis.** 1 P0, 4 P1, 6 P2 y 5 P3.

- **axe** (WCAG 2.1 AA, claro): sin serios ni críticos en las pantallas medidas. Una pasada marcó `aria-hidden-focus` en el botón de la barra, justo al cerrar «Crear materia»; no volvió a salir.
- **Consola e hidratación:** sin errores ni avisos, salvo el 402 esperado al sumar el tercer alumno. Sin desbordes horizontales a 390.
- **No probado:** «Hoy» vacío a 390 (la cuenta ya tenía datos y no se puede reiniciar), recorrido completo con teclado (16 `Tab` en la página del curso, con foco visible), `prefers-reduced-motion`, modo oscuro, y entregas reales (ningún alumno respondió).

## P0

### 1. Con 30 alumnos, «Importar una lista» deja entrar 2 y ofrece pagar un plan que no es el suyo
- **Dónde:** curso, 1280. `27-importar-con-csv-1280.png`, `28-mas-lugares-1280.png`, `33-muro-tercero-1280.png`.
- **Ve:** «Tu plan tiene lugar para 2 más: entran los primeros 2 de 5». Al tocar «Ver cómo sumar más lugares»: «Tu plan gratis llega hasta 2 alumnos», «Sumá hasta 5 alumnos con el plan Particular», «Ese plan todavía no tiene precio cargado» y «Por ahora el pago es con el link de Mercado Pago», **sin ningún link**. El único botón útil es «Volver».
- **Frena:** concluye que el gratis son 2 alumnos y abandona. No es así: **el tercer alumno entró sin problema por el link del curso** (`36-tercero-entro-por-link-390.png`). El gratis admite 1 curso de hasta 35 por link (`lib/planes.ts`, `cabeEnElGratis` y `decidirIngresoPorCodigo`); los que se cargan por nombre cuentan como «particulares» (tope 2). Ninguna de estas pantallas lo dice.
- **Propuesta (solo texto y botón, sin tocar precios ni cupos).** Con modalidad `curso`, en la vista previa de importar y en el muro (`MURO`, `lib/textos.ts` ~634):
  - título: `Para tu curso, pasales el link`
  - texto: `Con el plan gratis podés cargar 2 alumnos por nombre. Tu curso entra completo, hasta 35, si les pasás el link: cada uno escribe su nombre.`
  - botón primario: `Copiar el link del curso`; secundario: `Cargar solo 2 por nombre`.
  - no ofrecer «plan Particular» ni mostrar el formulario de pago.
- **Para Mauro (decisión de producto):** que los nombres importados a un curso cuenten en el cupo del curso, como los que entran por link.
- **Ojo:** la falta de precio y de link puede ser configuración de staging. Conviene verificarlo en producción; si allá tampoco están, el muro es un callejón sin salida para todos.
- Esfuerzo S/M. Impacto muy alto.

## P1

### 2. «+ Curso» no hace nada si ya está en «Cursos»
- **Dónde:** `/teacher?seccion=alumnos&vista=grupos`, 1280. `21-mas-curso-desde-cursos-1280.png`.
- **Ve:** toca el botón azul; cambia la URL (`crear=grupo`) y no se abre nada. Desde «Hoy» o entrando por la URL sí abre.
- **Frena:** es el botón principal en la pantalla donde más lo va a usar.
- **Causa:** `components/docente/grupo/crear-grupo.tsx:42`, `useState(abrirAlMontar)` solo lee el valor al montar.
- **Propuesta:** abrir también cuando la prop pasa a `true` (o `key` en `mis-grupos.tsx:154`) y sacar `crear=grupo` de la URL al cerrar.
- Esfuerzo S. Impacto alto.

### 3. Los alumnos que importó desaparecen del curso y los números no coinciden
- **Dónde:** curso, «Mandar la tarea» y «Hoy», 1280 y 390. `30-curso-con-alumnos-1280.png`, `37-curso-3-alumnos-1280.png`, `47-mandar-con-2-cursos-1280.png`, `50-hoy-con-tarea-1280.png`.
- **Ve:**
  - «Alumnos (2)» y abajo «Todavía no entró ningún alumno», sin los 2 nombres ni sus links.
  - Con 3: «Alumnos (3)», tabla y filtro «Todos (1)», «Quién falta (3)».
  - «Mandar la tarea» dice «EQB-27 3°A · 1 alumno» y, con 3°B elegido, «Todavía no tenés alumnos en esta materia».
  - En «Hoy» y en el contador, los 2 de 3°A figuran como «Particulares».
- **Frena:** cree que la importación se perdió y vuelve a cargarla.
- **Propuesta:** listar los invitados en la tabla del curso (estado `Todavía no entró`, con «Mandarle el link» y «Copiar el link»); contar lo mismo en el selector de curso; en `lib/textos.ts:1371`, decir `Este curso todavía no tiene alumnos.`; en modalidad `curso`, sacar la pestaña «Particulares» de «Esta semana».
- Esfuerzo M. Impacto alto.

### 4. Con dos cursos, la app elige el curso por ella, y con criterios opuestos
- **Dónde:** `47-mandar-con-2-cursos-1280.png`, `76-mandar-390.png`, `32-agregar-tercero-1280.png`.
- **Ve / mide:**
  - «Mandar la tarea» deja elegido **el curso más nuevo** (3°B, vacío), aunque 3°A tiene alumnos (`share-quiz-dialog.tsx:208`, lista por `created_at DESC`).
  - «Agregar alumno» no pregunta el curso y lo suma **al más viejo** (`lib/onboarding-docente-server.ts:91`; por lectura de código).
  - Desde 3°A, «Mandar tarea» → «Armar una tarea» pierde el curso (`mandar-tarea-al-grupo.tsx:121` pasa solo `materia`).
- **Frena:** con dos toques manda la tarea de 3°A a 3°B.
- **Propuesta:** con 2 o más cursos abiertos, no preseleccionar y deshabilitar «Mandar la tarea» con `Elegí el curso`; pasar `&grupo=<id>` al armar; sumar el campo `Curso` en «Agregar alumno».
- Esfuerzo M. Impacto alto.

### 5. Eligió «curso» y la app le habla de «grupo»
- **Dónde:** `22-url-crear-grupo-1280.png`, `20-cursos-vacio-1280.png`, `19-hoy-con-materia-1280.png`, `34-link-curso-alumno-390.png`.
- **Ve:** tocó «+ Curso» y se abre «Crear un grupo», «Cada grupo trabaja con una materia», «Nombre del grupo», «Ponele un nombre al grupo». Además, botón «Crear grupo», paso 4 «Mandáselo a un grupo», «Preparando el grupo…». El alumno lee «Al entrar al grupo aceptás».
- **Propuesta:** ya existe `vocabularioDe(modalidad)` (`lib/textos.ts` ~7205). Aplicarlo en `crear-grupo.tsx` (todos los `T.*`), en la guía (`lib/textos.ts:298`) y en `preparando` (`:1372`). En la pantalla del alumno, `Al entrar aceptás los …`.
- Esfuerzo S. Impacto alto.

## P2

### 6. «Listas para mandar (2)» y hay 1 sola
- `46-mis-tareas-1280.png`, `84-mis-tareas-390.png` (dice 3, hay 2). El número suma los borradores de «Sin terminar».
- **Propuesta:** `components/docente/mis-tareas.tsx:340`, contar `listas.length` sin filtrar en vez de `teacherQuizzes.length`.
- Esfuerzo S. Impacto medio.

### 7. «Recuperarlos» aparece tarde y, mientras no decide, no se guarda nada
- `13-materia-unidad-sumada-1280.png`, `15-materia-recuperar-borrador-1280.png`, `16-materia-recuperado-1280.png`.
- **Ve:** vuelve a «Crear materia», elige el camino y aparece «Tenés cambios sin guardar». Si sigue sin contestar, lo nuevo no se guarda (`hooks/use-borrador-local.ts`, `puedeGuardar` exige `!encontrado`). Probado: avanzó hasta el paso 4 con el cartel puesto y «Recuperarlos» la devolvió al paso 3 con 0 unidades.
- **Propuesta:** ofrecerlo antes de elegir el camino, con `Seguir donde quedé` y `Empezar de nuevo`; o descartarlo solo cuando edita.
- Esfuerzo S/M. Impacto medio.

### 8. «Hoy» vacío no la lleva a crear un curso
- `05-hoy-vacio-1280.png`, `05b-hoy-vacio-1280-full.png`, `20-cursos-vacio-1280.png`.
- **Ve:** ningún paso ni botón dice «Crear curso» (sí «Agregar alumno», que la lleva al muro). Dos primarios a la vez («Primero creá una materia» y «Generar»). «Mis cursos» vacío dice «Un curso se crea solo cuando sumás un alumno…» al lado de «+ Curso» y «Crear grupo».
- **Propuesta:** en modalidad `curso`, paso 2 = `Creá tu curso` / `Ponele nombre y pasales el link a tus alumnos.`; segundo acceso de «Hoy» = `Crear curso`; en el vacío, `Creá tu primer curso y pasales el link.`
- Esfuerzo M. Impacto medio/alto.

### 9. El contador en naranja parece un error
- `50-hoy-con-tarea-1280.png`, `70-hoy-390.png`: «Particulares 2 de 2 · Curso 1 de 35», arriba de todo, sin explicación ni enlace. Antes de crear el curso decía «0 de 2 alumnos · plan gratis».
- **Propuesta:** en modalidad `curso`, `Plan gratis · 1 curso de hasta 35 por link · 2 alumnos por nombre`, en `text-texto-suave`, con enlace `Ver qué incluye` (`contador-del-plan.tsx`, `lib/textos.ts:3097`).
- Esfuerzo S. Impacto medio.

### 10. El plan oficial es el de Salta y nadie se lo preguntó
- `12-materia-paso3-1280.png`. Elige «Usar el plan oficial de la provincia» y recién en el paso 3 lee «Secundario · 3er Año · Salta».
- **Propuesta:** `Usar el plan oficial de Salta` en la primera pantalla, mientras sea la única cargada (`lib/curriculum-config.ts`).
- Esfuerzo S. Impacto medio.

### 11. Si recarga en «Revisá y aprobá», Armar aparece vacío
- `43-armar-tras-recargar-1280.png`. La tarea queda en «Sin terminar (1)», plegada en otra pestaña. Lo más probable es que vuelva a generar.
- **Propuesta:** en Armar, un `Aviso` de `components/sistema/aviso.tsx`: `Tenés una tarea sin terminar.` con `Seguir revisando`.
- Esfuerzo S. Impacto medio.

## P3

12. **Singular en un curso** (`49-mandada-1280.png`): «Tu alumno entra con su nombre». `lib/textos.ts:1453`: `Cada alumno entra con su nombre. No necesita cuenta.`
13. **La hoja común no tiene «Curso»** (`57-imprimir-1280.png`); la de temas A y B sí (`58-imprimir-AB-1280.png`). Con dos cursos, sumar el renglón.
14. **Recargar entre «Soy docente» y «¿Cómo das clases?»** la devuelve a «¿Cómo entrás?».
15. **En el curso, el primario es «Armar diagnóstico»** y «Mandar tarea» queda secundario (`25-curso-creado-1280.png`). Con 0 alumnos el primario debería ser «Copiar link».
16. **Botón de comentarios encima del contenido a 390** (`70-hoy-390.png`, `83-banco-390.png`). Ya anotado en EQB23 (13/8); sigue.

## Lo que anda bien
- Bienvenida y modalidad: dos decisiones claras, con foco en el título y radios de verdad.
- Crear materia: el foco pasa a «Paso N de 4» y a «Tu temario» (arreglado desde EQB23).
- La vista previa de importar muestra nombre por nombre qué va a pasar antes de crear nada.
- «Revisá y aprobá»: foco al título, respuesta correcta marcada, barra fija con contador, bien a 390.
- «Quién hizo» ahora va primero, con «Recordarle» a mano.
- La ficha vacía dice «Ya le mandaste 1 tarea. Todavía no la entregó.»
- «Mandarle el link» y «Copiar el link» reemplazaron a la apertura de la pantalla del alumno (arreglado desde EQB23).
- Impresión (hoja común y temas A y B, con clave aparte) funciona en el gratis, a 1280 y a 390.

## 3 cambios de mejor impacto/esfuerzo
1. **Hallazgo 1:** en curso, reemplazar el muro de pago por «pasales el link» con «Copiar el link del curso».
2. **Hallazgo 2:** que «+ Curso» abra el diálogo también desde «Cursos».
3. **Hallazgo 5:** «curso» en todo el diálogo de crear y en la guía.

## Creado en staging (usuario `eqb-nueva-3`, docente, modalidad curso)
| Qué | Id |
|---|---|
| Materia Matemática (Secundario, 3er Año, «Álgebra y Funciones») | 4395 |
| Curso `EQB-27 3°A`, código `G5AWZ2` | 1284 |
| Curso `EQB-27 3°B`, código `YJHQ8E`, vacío | 1285 |
| Invitaciones `eqb-Ana Prueba` y `eqb-Bruno Prueba` | 1351, 1352 |
| Alumno invitado `eqb-Carla Prueba` (entró por el link) | `guest_dcb670ed8eccb76dc4be1a504d0dd242` |
| Tarea sin terminar | 1912 |
| Tareas mandadas a 3°A | 1913, 1914 |
