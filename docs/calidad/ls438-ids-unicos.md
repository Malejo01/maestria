# LS438 · Ids repetidos

## Qué se buscó

Con el compilador de TS (`tests/lib/ids.ts`): todo `id`, `htmlFor`, `aria-describedby`, `aria-labelledby`, `aria-controls`, `aria-owns` y `aria-errormessage` con texto literal en `app/` y `components/` (también dentro de un condicional). Lo armado con `useId()`, con `${}` o con una función no cuenta: ya es propio de cada instancia.

## Resultado

71 archivos con ids literales:
- 24 son `page.tsx`/`layout.tsx`: una instancia por ruta.
- 47 son componentes o pantallas cliente. Por cada uno se miró dónde se monta (`<Componente`): ninguno aparece dos veces en una misma pantalla, salvo uno. Quedaron en la lista `UNICOS` de `tests/ids-unicos.test.ts`, cada uno con su motivo (panel del docente: una sección por panel; administración; diálogos que se abren de a uno; pasos del asistente de temario; layouts con `#contenido`; etc.).
- Dentro de un `.map`: ninguno. Entre archivos, ningún id se define dos veces, salvo `contenido` (un layout distinto cada vez, nunca conviven).
- Los ids repetidos dentro de un mismo archivo (`autodidacta-generando` ×4, `practica-invitados` ×2, `numeric-input-error` ×2) son ramas excluyentes de un condicional; se comprobó leyendo cada una.

## Lo que se cambió

`components/quiz-answer-inputs/numeric-input.tsx`: `numeric-input-ayuda` y `numeric-input-error` pasan a `useId()` (`${id}-ayuda`, `${id}-error`). Es el único componente de campo que puede aparecer varias veces en la misma pantalla: la revisión del docente (`teacher-quiz-review`, `VistaDePregunta`) muestra varias preguntas juntas, y el campo apuntaba con `aria-describedby` al primer párrafo con ese id de la página, no al suyo. Nadie más buscaba esos ids (ni tests ni e2e).

## Ids que se mantienen literales y por qué

Los que usan tests o e2e (`join-code`, `program-file`, `ingreso-email`, `ingreso-codigo`, `ficha-prepara`, `detalle-probar`), las anclas (`#entrar`, `#contenido`, `plan-filas`) y los que son únicos por diseño. Cambiar uno de estos obligaría a tocar e2e sin ganar nada: el componente se monta una vez.

## Guardia

`tests/ids-unicos.test.ts` (7 tests: 2 autotests del analizador y 5 reglas): archivo nuevo con ids literales falla hasta que se decida `useId()` o se lo agregue con motivo; la lista no puede tener archivos ya sin ids; ningún id literal en `.map`; ningún id definido en dos archivos (salvo `contenido`); toda referencia literal apunta a un id del mismo archivo.

Tests puntuales: `components/quiz-answer-inputs/numeric-input.test.tsx` (2): dos campos numéricos juntos señalan cada uno su propia ayuda y su propio error, y cada id existe una sola vez.

## Notas

- Los 2 tests del campo numérico se escribieron junto con el cambio (no se vieron en rojo antes): con los ids viejos la primera aserción (`destinos[0] !== destinos[1]`) falla por construcción.
- Esta guardia no ve ids armados dentro de funciones; esos ya están cubiertos por no ser literales.
