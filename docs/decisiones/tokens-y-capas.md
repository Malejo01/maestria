# Tokens tipográficos y capas de CSS: qué hacemos con los primitivos de shadcn

**Estado:** propuesta para que Mauro decida (LS192). Sin código cambiado.
**Recomendación:** opción C (`extendTailwindMerge` en `lib/utils.ts`). Más abajo, por qué.

## El problema, en dos partes

Las clases tipográficas del sistema (`.cuerpo`, `.cuerpo-s`, `.cuerpo-l`, `.nota`, `.etiqueta`, `.titulo-xl`, `.titulo-l`, `.titulo-m`) fijan **tamaño, interlineado, peso, familia y, a veces, espaciado de letras**. Viven en `app/tokens.css`, que `app/globals.css` importa así:

```css
/* En la capa `base`: las clases tipograficas del sistema (.titulo-l, .cuerpo-s...)
   quedan por debajo de las utilidades, asi `cuerpo-s font-bold` da 700 y no 400. */
@import './tokens.css' layer(base);
```

1. **La capa.** Las utilidades de Tailwind (`text-sm`, `font-bold`, `leading-none`…) están en `@layer utilities`, que le gana a `@layer base`. Por eso `cuerpo-s font-bold` da 700 (es lo que queremos), pero también por eso, **si un primitivo de shadcn trae su propio `text-*`, el token no hace nada**: la utilidad del primitivo gana.
2. **`twMerge`.** Los primitivos arman su clase con `cn(base, className)` y `cn` es `twMerge(clsx(...))`. `tailwind-merge` no conoce `cuerpo-s`: no sabe que choca con `text-sm`, así que no saca el `text-sm` del primitivo. Resultado: las dos clases llegan al DOM y la utilidad gana por capa.

Los primitivos afectados son los que traen su tamaño propio (`components/ui/`, vendored):

| Primitivo | Trae | Efecto de escribir `cuerpo-s` o `nota` en su `className` |
|---|---|---|
| `Button` | `text-sm font-medium` | ninguno (y `<Boton>`, que lo envuelve, hereda lo mismo) |
| `DialogTitle` | `text-lg leading-none font-semibold` | ninguno |
| `DialogDescription` | `text-sm` | ninguno |
| `Badge` | `text-xs font-medium` | ninguno |
| `Textarea` | su propio tamaño | ninguno |

## Cuántos lugares toca (medido sobre `loop4/integracion`, con grep sobre `app/` y `components/`, sin `components/ui/`)

- **82 usos de un token tipográfico dentro de un primitivo** donde no aplica, en 36 archivos: `DialogDescription` 39, `DialogTitle` 37, `AlertDialogTitle` 2, `AlertDialogDescription` 2, `Button` 2. Son los que hoy se ven con el tamaño del primitivo y no con el del token que dice el código. (LS191 los limpia con la guardia; LS182b ya limpió `explanation-modal` y el diálogo de la ficha.)
- **441 usos de `<Boton>` en 146 archivos.** `<Boton>` trae `cuerpo-s font-bold` en sus variantes, pero detrás está el `Button` con `text-sm`: se ve bien **de casualidad**, porque `cuerpo-s` (14 px) coincide con `text-sm` y el `font-bold` gana por ser utilidad. Un `nota` o un `cuerpo` en el `className` de un `<Boton>` no aplica.
- **2418 usos de tokens tipográficos en 298 archivos** en total: el resto (en `<p>`, `<span>`, `<h1>`…) anda bien, porque ahí no hay una utilidad que compita.
- **412 cadenas en 160 archivos** combinan un token con un `font-bold`, `font-semibold` o `font-medium` (más 5 con `leading-*` y 7 con `tracking-*`). Dependen de que las utilidades le ganen al token. Es lo que protege el comentario de `globals.css`, y condiciona la opción B.
- **0 cadenas** mezclan un token con un `text-xs`/`text-sm`/… en la misma cadena, y solo **6 cadenas en 1 archivo** escriben el peso *antes* del token (importa para la opción C).

## Las opciones

### A · Dejarlo como está y cuidarlo con guardias

Los primitivos usan `text-*` de Tailwind; los tokens, solo en el resto. Guardias de fuente: no más `text-*` sueltos fuera de los cinco primitivos (LS190), ningún token dentro de ellos (LS190b y LS191), y `<Boton>` incluido.

- **Costo de implementación:** ya hecho en gran parte. Quedan unos 82 sitios para revertir a `text-*`.
- **Cambio visual:** ninguno (se mantiene lo que hoy se ve).
- **Lo malo:** dos convenciones para escribir un título o una descripción, según de qué componente se trate. Cualquiera que escriba `DialogTitle` con `titulo-m` rompe la guardia y no ve por qué hasta leer este documento. Los títulos de diálogo (18 px) no coinciden con `titulo-m` (20 px): el sistema de diseño y la pantalla se desalinean sin avisar.

### B · Mover las clases tipográficas a `@layer utilities`

El token pasa a ser una utilidad más, y deja de perder contra los primitivos.

- **Lo que arregla:** el primitivo deja de ganarle al token por capa (en la misma capa decide el orden en el archivo, y `tokens.css` se importa después).
- **Lo que rompe:** el motivo por el que está en `base`. Como el token pasa a la misma capa que `font-bold`, y se emite después, **el token le ganaría a `font-bold`**: los 412 casos de `cuerpo-s font-bold`, `nota font-semibold`, etc. darían 400 en lugar de 700 / 600 (160 archivos, casi todo el producto: botones, títulos de tarjeta, etiquetas, la planilla). Habría que sacarles el peso a los tokens y poner `font-*` en cada uso, o pasar los tokens a `@utility` y comprobar el orden de emisión de Tailwind, que se decide por propiedades y no por el orden del archivo. Tampoco arregla a `twMerge`: `cn('text-lg …', 'titulo-m')` sigue dejando las dos.
- **Cambio visual:** grande y difícil de acotar. Habría que mirar, pantalla por pantalla, todo lo que combina un token con `font-*`, `leading-*` o `tracking-*` (421 cadenas en 161 archivos).
- **Costo:** alto y con riesgo. No lo recomiendo.

### C · `extendTailwindMerge` en `lib/utils.ts`

Le enseñamos a `twMerge` que los tokens son una familia propia que pisa al tamaño, el interlineado, el peso, la familia y el espaciado de letras. Así `cn('text-lg leading-none font-semibold', 'titulo-m')` resuelve a `titulo-m`, y `cn(base, 'cuerpo-s font-bold')` deja `cuerpo-s font-bold` (con `font-medium` y `text-sm` del primitivo fuera). Es lo que hace `twMerge` con todo lo demás.

Esquema (`tailwind-merge` 3.5, la versión instalada):

```ts
import { extendTailwindMerge } from 'tailwind-merge'

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'texto-del-sistema': ['cuerpo', 'cuerpo-s', 'cuerpo-l', 'nota', 'etiqueta', 'titulo-xl', 'titulo-l', 'titulo-m'],
    },
    conflictingClassGroups: {
      'texto-del-sistema': ['font-size', 'leading', 'font-weight', 'font-family', 'tracking'],
    },
  },
})
```

Cómo resuelve `twMerge` (procesa de derecha a izquierda; una clase se descarta si una **posterior** de un grupo en conflicto ya apareció):

| Entrada | Resultado | Igual que el CSS de hoy |
|---|---|---|
| `text-sm font-medium` + `cuerpo-s font-bold` | `cuerpo-s font-bold` | sí en el peso (700); el tamaño pasa a ser el del token (14/21, igual que `text-sm` salvo 1 px de interlineado) |
| `text-lg leading-none font-semibold` + `titulo-m` | `titulo-m` | **no a propósito**: hoy gana `text-lg` y el título sale de 18 px; con C sale de 20 px, como dice el código |
| `cuerpo-s text-xs` | las dos | sí |
| `font-bold cuerpo-s` (peso antes del token) | solo `cuerpo-s` | **no**: hoy gana `font-bold`. Son 6 cadenas en 1 archivo; se reordenan |

- **Lo que arregla:** los 82 sitios, los 441 `<Boton>` (con `nota` o `cuerpo` ya andaría) y cualquier primitivo nuevo que traiga su tamaño, sin guardias. Se pueden volver a escribir los títulos y descripciones de diálogo con tokens.
- **Lo que no toca:** la capa (`base` se queda, así que los 412 `cuerpo-s font-bold` siguen dando 700) ni los elementos crudos.
- **Cambio visual:** acotado y con nombre. Solo cambian los sitios donde hoy el código dice un token y la pantalla muestra otra cosa: los `DialogTitle` con `titulo-m` (de 18 a 20 px) y los `DialogDescription` con `nota` (de 14 a 12,5 px); los `<Boton>` quedan igual salvo 1 px de interlineado. Los sitios que LS181b y LS182b volvieron a `text-*` **no cambian** hasta que se decida migrarlos. Se revisa con las capturas de los diálogos.
- **Costo:** un archivo (`lib/utils.ts`), un test de `cn` con los casos de la tabla y la lista de tokens en un solo lugar (se puede derivar de `tokens.css` en un test, para que no se desactualice).
- **Riesgos:** (1) si se agrega un token nuevo a `tokens.css` hay que sumarlo a la lista (un test lo compara con el archivo); (2) el orden importa en los 6 casos de peso-antes-del-token; (3) los usos de `twMerge` que no pasan por `cn` (hoy no hay) no lo recibirían.

## Recomendación

**C, y después retirar la parte de A que sobra.**

1. Hacer C: `extendTailwindMerge` en `lib/utils.ts`, más el test de la tabla y un test que compare la lista de tokens con `app/tokens.css`.
2. Reordenar los 6 casos de peso antes del token y mirar las capturas de los diálogos (los 18 → 20 px de `DialogTitle` son el único cambio que se va a ver de verdad; si no gusta, se sigue usando `text-xl` ahí a propósito).
3. Mantener la guardia de LS190 contra los `text-*` sueltos, pero **soltar** la parte de los cinco primitivos y la guardia inversa cuando los tokens en primitivos ya apliquen: el problema que protegía deja de existir.
4. Dejar la capa `base` como está: es lo que hace que `cuerpo-s font-bold` dé 700 en 160 archivos, y cambiarla (B) es el camino caro.

**Por qué no A:** funciona, pero deja el sistema con una excepción permanente que hay que recordar, y el sistema de diseño dice una cosa (el título de un diálogo es `titulo-m`) y la pantalla otra. **Por qué no B:** rompe el motivo por el que los tokens están en `base` y su efecto se reparte en 160 archivos.

## Qué necesito de Mauro

- Elegir A, B o C (recomiendo C).
- Si es C: confirmar que los títulos de diálogo pasen de 18 a 20 px (o decir que se queden en 18 y se escriben con `text-lg`).
