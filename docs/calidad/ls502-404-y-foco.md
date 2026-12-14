# LS502 · el not-found con HTTP 200 y el foco con la lista vacía

## 1. El not-found responde 200

Medido en el servidor de desarrollo de staging (`:3000`) con Playwright (`response.status()`) y el `<meta name="robots">`:

| Ruta | Sesión | Status | robots |
|------|--------|--------|--------|
| `/ayuda/x`, `/novedades/x`, `/probar/x` (sin `loading.tsx`) | no | 404 | `noindex` |
| `/no-existe-ruta` | docente | 404 | `noindex` |
| `/teacher/alumnos/<no existe>` (con `loading.tsx`) | docente | 200 | `noindex` |
| `/teacher/grupos/99999` (con `loading.tsx`) | docente | 200 | `noindex` |
| `/reportes/999999` | docente | 200 | `noindex` |
| `/teacher/institucion/unirse/xxxx` | docente | 200 | `noindex` |
| `/informe/x`, `/aula/ZZZZZZ` | no | 200 | `noindex` (no llaman a `notFound()`: dibujan su propio «no existe») |

Causa: es el comportamiento documentado de Next con streaming. Donde hay `loading.tsx` (o el `(app)/loading.tsx` del grupo), los encabezados ya salieron cuando la página llama a `notFound()`; Next solo puede agregar `noindex`. Donde no hay, responde 404 de verdad.

No pude medirlo en un build de producción: el ingreso `/sign-in/dev` no existe fuera de `next dev`, así que no hay forma de entrar como docente sin tocar la base real, y todas las rutas con 200 están detrás del login. Lo de arriba es la regla documentada de Next, no una medición en producción.

Impacto: ninguno práctico. Todas las rutas afectadas están detrás del login (`proxy.ts` redirige) y `app/robots.ts` ya las excluye; además llevan `noindex`. Un rastreador no las ve. Solo un monitor de disponibilidad autenticado vería 200 donde esperaría 404.

Decisión: no se cambió nada y no se sacó ningún `loading.tsx`. Propuesta si algún día importa: chequear la existencia en el `layout` de cada ruta dinámica o en `generateMetadata` (corre antes del streaming). Costo: una consulta más por navegación a esas rutas (o compartirla con `cache()`), y el `loading.tsx` dejaría de mostrarse mientras ese chequeo corre. No lo recomiendo.

Anotado aparte: `/teacher/alumnos/invitacion/<id inexistente>` muestra «Este alumno ya entró» (pantalla propia, no un not-found); está bien como diseño, solo se aclara que no es un 404.

## 2. El foco con la lista vacía

Causa: en «Mis alumnos», al quitar el último, React reemplaza todo el bloque de la lista (`<div class="flex flex-col gap-5">`) por el estado vacío. `destinoTrasQuitar` buscaba un hermano con el mismo tag (`div`) y con algo enfocable: encontró el `<div>` de ayuda con «¿Cómo funciona esto?» y fue ahí, saltándose el encabezado.

Arreglo en `lib/foco-tras-quitar.ts`:
- `seParecen(hermano, quitado)`: un hermano cuenta como «otra fila» si tiene el mismo tag y, para tags genéricos (`div`, `section`…), la misma clase; `li`, `tr`, `dt`, `dd`, `option` y `role="listitem"` siguen contando por tag.
- `contenedorDeLaLista`: en cada ancestro, además del `aria-labelledby`, se usa el primer encabezado (`h1`–`h4`) visible del propio contenedor. Eso lleva al foco al título del estado vacío que ocupó el lugar o al de la sección.

Tests (rojo, después verde): 2 nuevos en `lib/foco-tras-quitar.test.ts` (rojos antes del arreglo) y 1 de integración en `components/sistema/foco-tras-quitar.test.tsx` (lista reemplazada por un estado vacío con un bloque de ayuda al lado). Los 35 de los dos archivos pasan; tsc y eslint limpios.

No pude repetirlo en el navegador: el servidor de `:3000` sirve otra copia del repo, no esta rama. Al reiniciarlo con esta rama, el recorrido de LS498 punto 4 (quitar la última fila con el teclado) debería dejar el foco en el título del estado vacío.
