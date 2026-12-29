# Tanda L46 · El instituto: coordinación y docente (28/12)

**De dónde sale:** del recorrido de ux-ui con la coordinación y dos docentes, a 390 y 1280, en claro y en oscuro.

- **Datos:** «Instituto Demo», con 5 alumnos ficticios, ya borrados. Las capturas están en el scratchpad, en `ux46/`.
- **Alcance:** sin migraciones y sin IA. Los textos van como Borrador L46.
- **Lo que anda:** invitar, sumarse, crear el curso, el seguimiento, cerrar y quitar. Los diálogos dicen qué va a pasar y devuelven el foco, no hay scroll horizontal y el modo oscuro se ve bien.

## Decisiones del consejo

| # | Qué | Prio. | Decisión |
|---|---|---|---|
| **C579** | La docente de un curso del instituto ve en Hoy «0 alumnos · plan gratis» y «Tus primeros pasos 0 de 5», aunque su curso tiene 5 | P2 | Si tiene un curso del instituto abierto y ninguna materia propia, Hoy no muestra la línea del plan ni los primeros pasos. En «Esta semana» dice «El avance de tus cursos del instituto está en su seguimiento.», con el botón «Ver seguimiento». Es la docente del lado de C512/C522. |
| **C580** | Al quitar a una docente no hay confirmación, y queda en pantalla «Listo, revocaste la invitación» | P2 | `quitar()` borra el aviso anterior y anuncia «Listo, quitaste a {nombre} del instituto.», en la pantalla y en `<Anuncio>`. |
| **C581** | Después de «Sumarme» solo dice «Ya integrás Instituto Demo.» | P3 | Cambia a «Listo, ya sos docente de {instituto}.», con «Armar mi primer curso» como botón principal. |
| **C582** | Si una docente que ya es miembro vuelve a abrir su invitación usada, lee «Este link ya no sirve» | P3 | Si ya es miembro, ve lo mismo que en C581. |
| **C583** | Se mezclan «alumnas» y «alumnos» en el mismo flujo | P3 | Unificar en «alumnos» (`lib/textos.ts`, alrededor de las líneas 1524, 9610 y 9664). |
| **C584** | El botón para volver de Coordinación y de Cursos del instituto dice «Mi cuenta», pero se llega desde Hoy | P3 | Que diga «Hoy» y lleve a Hoy. |
| **C585** | El Hoy de la coordinación no tiene `h1` a 1280 (axe page-has-heading-one) | P3 | Agregar un `h1`. Puede ser visualmente oculto si el diseño ya tiene un título. |
| **C586** | La lista de invitaciones vacía muestra igual «No se muestra el link...» | P3 | Esa frase va solo cuando hay invitaciones. |

**Queda para revisar:** el rótulo «¿Para quién es?» en las invitaciones. Pide una migración y puede esperar.

**Para Mauro:** sigue lo de L37. Un instituto que usa solo cursos con link deja vacía la pantalla de la coordinación.

**Para B:** un curso cerrado dice «Pedile a tu docente un link nuevo», pero ese curso ya no puede tener uno. Va en para-equipo-b §32.

**Aceptación:**
- cada ítem tiene un test que falla antes del cambio;
- C579 y C580 tienen un e2e en `e2e/l46-el-instituto.spec.ts`, con datos `eqa-l46-`;
- `tsc`, las áreas y `tests/` pasan.
