# LS485 · Orden de Tab, imágenes e idioma

## 1. `tabIndex`

Guardia nueva: `tests/orden-de-tab.test.ts` (compilador de TypeScript, `app/` y `components/`; 4 tests, dos de ellos del propio analizador).
- **Ningún `tabIndex` positivo** (`tabIndex={1}`, `tabIndex="2"`, `{ tabIndex: 3 }`, `el.tabIndex = 4`, `setAttribute('tabindex', '5')`, ni un condicional con una rama positiva). Hoy: ninguno.
- **Un `tabIndex` que puede valer 0 va en algo que se opera**: etiqueta interactiva (`a`, `button`, `input`, `Link`, `Boton`…), o con `role`, `onKeyDown`, `onKeyUp` o `onClick`. Hoy no hay ninguno suelto. Los usos que hay: regiones con scroll con `role="region"` y nombre (`app/admin/ai-usage/page.tsx`, `app/admin/embudo/page.tsx`, `components/sistema/desplazable.tsx`) y los roving tabindex de radiogrupos y calendario (`activa ? 0 : -1`, con `role`). Todo lo demás es `-1` (foco por código: títulos, `<main id="contenido">`, avisos).
- No hubo nada que arreglar. Sin cambios visibles.

## 2. Imágenes e íconos

Ya estaba cubierto por `tests/alt-e-iconos.test.ts` (LS348) y `tests/iconos-y-alt.test.ts` (LS236), y pasan: toda `<img>` / `<Image>` lleva `alt` (vacío si es decorativa); el `alt` no empieza con «imagen de», «foto de», «ícono de» ni repite el texto que lo acompaña; todo `<svg>` es decorativo (`aria-hidden`) o tiene nombre (`role="img"` + `aria-label`, o `<title>`); botones y enlaces que solo tienen un ícono llevan nombre. Los íconos de lucide dentro de un botón con texto: la versión usada pone `aria-hidden="true"` sola cuando no llevan `aria-label`, `title` ni `role` (la guardia lo comprueba contra el código de la librería), así que no hay que repetirlo. Las 5 imágenes de `app/` hoy son decorativas con `alt=""` (portada, profes, ayuda) y el ícono de la PWA. Se corrieron junto con la nueva: verdes. Sin cambios.

## 3. Idioma

- `<html lang="es-AR">` en `app/layout.tsx` y en `app/global-error.tsx` (lo exige `tests/proposito-e-idioma.test.ts`, LS432, que además verifica que ningún texto de interfaz quede en inglés sin `lang="en"`).
- **Anotado, no cambiado:** en una materia de Inglés, las preguntas, opciones y textos de ejemplo se generan en inglés (`REGLAS_INGLES` en `lib/education-context.ts`: la consigna y la explicación van en castellano) y se dibujan sin `lang="en"`. Un lector de pantalla los lee con la voz en castellano. No hay ningún `lang=` en componentes. Arreglarlo es mecánico pero toca el motor de preguntas (`quiz-engine`, las entradas de respuesta, la revisión del docente): envolver el enunciado y las opciones con `lang="en"` cuando la materia es Inglés (o, mejor, cuando el generador marque el idioma de cada ítem, porque la consigna va en castellano y el enunciado en inglés). Propuesta para el siguiente ítem, no visible.

## Para Mauro

Nada de producto; no hay migraciones ni variables.
