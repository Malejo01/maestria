# Tanda L45 · El visitante sin cuenta (28/12)

**Origen:** el recorrido de ux-ui como visitante por las 13 pantallas públicas, a 390 y 1280 px, en claro y en oscuro. Las capturas están en `ux45/`, en el scratchpad. No se escribieron datos ni se usó IA. Los textos van como Borrador L45.

**Lo que está bien:**
- el titular y los tres casos;
- «Probá cómo es» sin cuenta;
- axe sin violaciones en las 13;
- sin scroll horizontal;
- el foco y «Saltar al contenido»;
- los errores de código.

## Decisiones del consejo

| # | Qué | Prio. | Decisión |
|---|---|---|---|
| **C571** | Desde `/` no hay enlaces a Precios, Ayuda ni Novedades | P2 | El pie suma «Precios · Ayuda · Novedades» (`min-h-11`). Es navegación a páginas que ya existen. La frase de precio en el héroe es comercial: queda **para Mauro**. |
| **C572** | Quien ya tiene cuenta no encuentra «Ingresar» en la portada | P2 | «Ingresar» junto al botón de tema, que va a `/sign-in`, como en `/privacidad` y `/terminos`. |
| **C573** | Sin JS, `/privacidad` y `/terminos` se quedan en «Cargando la pantalla…» | P2 | Se mueven a `app/(publica)/`, con el mismo contenido y la misma ruta. No se toca `app/layout.tsx` ni su banner. |
| **C574** | `/terminos` tiene palabras pegadas («propiacon», «laRepública») | P2 | Se agrega `{' '}` junto a las etiquetas. El texto no cambia. |
| **C575** | La barra de `/probar` es un `<progress>` sin estilo | P3 | Usa los tokens, como el resto de las barras. |
| **C576** | `/sign-in?error=AccessDenied` sugiere pedir un código por mail aunque esa opción no esté | P3 | La frase depende de `conEmail`. Si no hay mail, dice «Probá con otra cuenta.». |
| **C577** | `/ayuda` sin cuenta muestra 19 guías mezcladas | P3 | Dos títulos: «Para docentes» y «Para alumnos». |
| **C578** | Sin JS, `/probar` no responde y no avisa | P3 | `<noscript>`: «Para responder, activá JavaScript.» |

**No van ahora, quedan para revisar:**
- La 404 de la raíz manda a `/sign-in`. Arreglarlo toca `proxy.ts` y el límite de auth, y es más riesgo que beneficio.
- Las capturas de la portada no se leen. Es un trabajo mediano.

**Para Mauro** (legal o comercial):
1. `/privacidad` §4 dice que a la IA «solo» va el texto, pero también se mandan los programas, los apuntes y los exámenes viejos que se suben. No menciona Mercado Pago ni los mails, y está fechada en «Agosto 2026».
2. Si se muestra el precio, o «Gratis con 2 alumnos», en la portada.
3. La tarjeta de curso promete «Exportás a Moodle cuando quieras», y eso no está en el plan gratis.
4. `/precios` en producción: hay que confirmar que tiene las variables (en staging sale «Precio a confirmar»). A primera vista muestra solo Particular.
5. El contacto legal es una casilla personal.

**Aceptación:**
- cada ítem con un test que falle antes del cambio;
- para C573, un e2e sin JS que lea el texto de `/privacidad` y `/terminos`;
- `tsc`, el área y `tests/` en verde.
