# Tanda L25 · Que «Lo que tenés que reforzar» se lea y la primera devolución del portal (27/12)

Sale del recorrido de ux-ui por el portal y por L24, en :3100 a 390 y 1280 px. Las capturas quedaron fuera del repo, en el scratchpad (`l24-ux/`).

- **Rama:** `loop10/pre`.
- **Migraciones e IA:** ninguna.
- **Textos nuevos:** en Borrador (L25).

## Decisiones del consejo

### C434 (alcance)
- **Entran:** a (hallazgo 1), b (hallazgo 2) y c (el menor: la tarjeta de la lista en día de simulacro sin pase).
- **Queda afuera:** el hallazgo 3, la vista previa plegada. Es la misma pregunta que C429, que sigue en «Para Mauro» y no se reabre.

### C435 (se lee qué botón es de qué tema)
- **Qué:**
  - En «Lo que tenés que reforzar», cada tema es una fila con su separador (`divide-y divide-borde`).
  - Un tema sin botón porque ya se ofrece arriba (la sugerencia o «Qué cambió») dice «Lo practicás con el botón de arriba.», con `text-texto`, porque sobre `bg-flojo-fondo` el texto suave no llega a AA.
- **Por qué:** después de L24-a no se entendía de qué tema era el botón, ni por qué dos temas no tenían.

### C436 (la primera devolución del portal)
- **Qué:**
  - Si después de practicar ningún tema tiene nivel todavía, «Qué cambió» dice «Quedó anotado. Con otra práctica te decimos cómo vas en cada tema.», en lugar de «Tus temas siguen igual».
  - En el portal queda un solo párrafo de advertencia: el de «Practicaste N de M» con el enlace al diagnóstico. «Según lo que practicaste» y `sinBienAun` no se dibujan ahí.
- **Por qué:** una invitada que sacó 5 de 5 leía cuatro mensajes que la desanimaban y se pisaban. Es la primera devolución que recibe.

### C437 (la lista no esconde la acción del día de simulacro sin pase)
- **Qué:** en día de simulacro y **sin pase**, la tarjeta de «Mis materias» también ofrece «Practicar hoy» (lleva a la caja con «Repasar lo que hay que reforzar», C432).
- **Por qué:** solo ofrecía «Abrir».

## Ítems

### L25-ab · La lista de reforzar y la primera devolución (C435 y C436)
Los hace un solo programador, porque los dos tocan `progreso-por-unidad.tsx`.

- **Archivos:**
  - `components/autodidacta/progreso-por-unidad.tsx` y sus tests;
  - `app/(app)/autodidacta/[id]/page.tsx`, con un test nuevo `page.l25.test.tsx`;
  - `lib/textos.ts`, solo `AUTODIDACTA_PROGRESO.yaArriba` y el texto de la primera devolución (Borrador L25). Si el bloque de C436 vive en otra constante, va en esa.
- **Aceptación:**
  - **La lista:** tiene `divide-y`. Cada fila es flex-col con `py-2`.
  - **«Lo practicás con el botón de arriba.»:** se dibuja solo si el tema está en `yaOfrecidos` y `puedePracticar`. Sin cupo (sin botones), no.
  - **«Tus temas siguen igual» queda igual** cuando hay al menos un tema con nivel. La frase nueva sale cuando no hay ninguno.
  - **En el portal:** un solo párrafo de advertencia entre los tres. Fuera del portal, como hoy.
  - **Guardias en verde:** AM3 (voseo), LS467 (textos sin uso) y `sistema-de-diseno`.
- **Verificación:** `npx vitest run "app/(app)/autodidacta" components/autodidacta tests/a-reforzar-alumno-a.test.ts tests/textos-sin-uso.test.ts tests/voseo.test.ts tests/sistema-de-diseno.test.ts tests/region-vacia-ultimo-hijo.test.ts`

### L25-c · La tarjeta de la lista (C437)
- **Archivos:** `lib/autodidacta-lista.ts` y su test.
- **Aceptación:**
  - `puedePracticarHoy` también es verdadero en día de simulacro con `sinPase` y temas.
  - Con pase en día de simulacro, como hoy («Abrir»).
  - Probado con `RELOJ_DE_PRUEBA` en las tres fechas de siempre.
- **Verificación:**
  - `npx vitest run lib/autodidacta-lista components/autodidacta/tarjeta-de-materia`
  - `RELOJ_DE_PRUEBA=2027-01-15 npx vitest run --config vitest.reloj.config.ts lib/autodidacta-lista`

## Para Mauro
- **Textos en Borrador (L25):**
  - `yaArriba`: «Lo practicás con el botón de arriba.»;
  - la primera devolución: «Quedó anotado. Con otra práctica te decimos cómo vas en cada tema.».
