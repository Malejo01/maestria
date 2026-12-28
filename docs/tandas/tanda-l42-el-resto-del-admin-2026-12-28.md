# Tanda L42 · El resto del admin (28/12)

**De dónde sale:** del recorrido de ux-ui por lo que L39 dejó afuera.
- **Pantallas:** Docentes, Opiniones, Embudo, Uso de IA, Códigos, el informe del piloto y el modo oscuro.
- **Cómo:** a 1280 y a 390 px, en claro y en oscuro.
- **Capturas:** en el scratchpad, en `ux42/`.

**Sin migraciones ni IA.** Los textos van en Borrador L42.

**Lo que está bien:** el contraste en oscuro, que no haya scroll horizontal salvo C543, el informe del piloto y la ficha del docente sin datos de alumnos.

## Decisiones del consejo

| # | Pantalla | Qué | Prio. | Decisión |
|---|---|---|---|---|
| **C542** | Códigos | Sin márgenes ni ancho máximo | P1 | El div raíz como en las otras pantallas: `mx-auto max-w-5xl space-y-6 px-4 py-8 md:py-10`. |
| **C543** | Opiniones | Una palabra larga, como una URL, rompe la página con scroll horizontal | P1 | `[overflow-wrap:anywhere]` en el comentario y `min-w-0` en el `li`. Lo mismo en la nota de un código y en Reportes. Va con un test. |
| **C544** | Uso de IA | «Llamadas hoy 0 · 52 sin costo medido» cuenta 30 días bajo «hoy» | P1 | Sale de la tarjeta de hoy y pasa a «Últimos 30 días»: «52 llamadas sin costo medido». |
| **C545** | Uso de IA | El encabezado habla de la factura de Google, de *thinking tokens* y de un archivo | P1 | «Gasto estimado de los últimos 30 días, calculado con la tarifa de cada modelo. Es una estimación: la factura de cada proveedor puede diferir.» En el tope: «Se alcanzó el tope de hoy: la IA no responde hasta que pasen 24 h desde el gasto. Para subirlo, cambiá AI_DAILY_BUDGET_USD.» |
| **C546** | Opiniones, `/admin` y el detalle de instituto | Dos regiones con el mismo nombre (axe, landmark-unique) | P2 | La región de la tabla pasa a llamarse con `etiquetaDeTabla(...)`. Se ajusta `tabla-con-region.test.tsx`. |
| **C547** | Embudo | Cohortes con porcentajes de más de 100 | P2 | Cada porcentaje se calcula sobre «Registro», con la frase «qué parte de los que se registraron esa semana». La última columna no se corta (`max-w-7xl`). |
| **C548** | Embudo | El texto de los trabados dice «para contactarlos», pero el mail no es un enlace | P2 | `mailto:` con `min-h-11`. |
| **C549** | Docentes | No se puede buscar y no se ve qué atender | P2 | El buscador de Planes en el navegador, sin `?q=`, y arriba «{n} vencidos · {n} en prueba». En la ficha, el mail con `mailto:` y el enlace «Ver en Planes». |
| **C550** | Códigos | «Desactivar» falla sin avisar, los botones se llaman todos igual y los campos miden 40 px | P2 | Aviso con `role="alert"`: «No se pudo cambiar el código. Probá de nuevo.» Más `aria-label={`Desactivar ${codigo}`}`, campos `h-11` y la «Forma» con la misma mayúscula que «Para». |
| **C551** | Opiniones | Muchos comentarios seguidos, y a 390 la tabla pierde la materia | P2 | 20 comentarios y «Ver más comentarios»; `primeraFija` en la tabla. |
| **C552** | Uso de IA | Las tablas muestran ids internos bajo «Nombre» | P2 | Columnas «Función» y «Modelo», con un mapa en `lib/textos.ts` (lo propone ux-ui). Una función sin nombre muestra su id. Las barras van en `bg-accion`. |

**Para revisar, sin cambio:**
- «Por canal» de Instagram: 0 docentes y 3 alumnos.
- El admin no tiene selector de modo.
- Sin cubrir: los diálogos en oscuro, la impresión del informe, y los vacíos de Códigos y Docentes.

## Aceptación
- Cada ítem tiene un test de componente o de función que falla antes del cambio.
- C543 y C546 llevan un e2e en `e2e/l42-el-resto-del-admin.spec.ts`: axe sin landmark-unique en Opiniones con datos, y sin scroll horizontal con un comentario largo.
- `tsc`, las áreas tocadas y `tests/` en verde.
