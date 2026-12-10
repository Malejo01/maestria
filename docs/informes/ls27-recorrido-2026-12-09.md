# LS27: recorrido ux-ui de la página de la materia después de LS22, LS23 y LS24

**Recorrido:** agente ux-ui, 9/12/2026.
**Servidor:** staging, en `loop3/integracion` (8f37a5b).
**Personas y pantallas:**
- Agus, a 390 px, en la materia 470.
- Laura, a 1280 px, en la materia 472.

**Gasto: USD 0.** Se apretó «Empezar» una sola vez, con Agus. Como tiene el tope agotado, el pedido dio 429 sin costo.

**Capturas:** en [`docs/capturas/ls27/`](../capturas/ls27/).

**Estado que quedó en staging:** el nombre de la materia 472 se cambió y después se restauró.

## Resultado

| Qué | Antes (BI8) | Ahora |
|---|---|---|
| Alto a 390 px, todo plegado | 5.813 px | **3.450 px** (−41 %) |
| Tab hasta el formulario de práctica | unos 18 | 13 |
| axe: 470 y 472, a 390 y 1280 px, en claro y oscuro | 0 | 0 (8 combinaciones, con los desplegables abiertos) |
| Un 429 al apretar «Empezar» | la página quedaba vacía | la página sigue entera y el aviso `role="alert"` aparece junto al botón |

Además:

- **«Reforzar»:** muestra 3 temas y el enlace «Ver los otros 7 temas».
- **«Cómo vas»:** cada unidad está plegada, con chevron, y se abre y se cierra con teclado.
- **Plan:** va en grilla, con la fecha en un solo renglón y el separador antes de los simulacros.
- **Aviso de «Sin datos»:** dice 4 + 8 = 12 temas, que coincide con lo que se ve en las unidades.
- **«Cambiar el nombre»:** el foco entra al input al abrir y vuelve al botón al cancelar y al guardar.

## Hallazgos nuevos y dónde se resuelven

| # | Hallazgo | Gravedad | Ítem |
|---|---|---|---|
| 1 | A 1280 px, en «Reforzar», el nombre del tema se parte a mitad de palabra porque el botón queda al lado | Importante | LS28 |
| 2 | Después de un error de generación, el foco se va al `body` | Menor | LS28 |
| 3 | Escape no cierra «Cambiar el nombre» | Menor | LS28 |
| 4 | «Cambiar la fecha» y «Cambiar el nombre» van apilados y ocupan unos 100 px | Menor | LS28 |
| 5 | Los títulos viejos de staging están en minúscula y sin tildes | Menor | Se arregla a mano con LS24; no se toca |
| 6 | Con el nombre vacío, «Guardar» queda deshabilitado sin explicación | Menor | LS28 |
| 7 | «Práctica de hoy» queda después de todo el formulario «Practicá lo que quieras» en el orden de Tab | Menor | Pendiente: cambia el orden de la página |
