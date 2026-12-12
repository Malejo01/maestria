# LS475 · Pantallas de error por sección

## Inventario

| Dónde | Archivo | Qué dibuja |
|---|---|---|
| `(app)` (alumno y docente; cubre `autodidacta`, `history` y el resto de sus layouts anidados) | `app/(app)/error.tsx` | `PantallaDeError`, Inicio `/` |
| `(focus)` | `app/(focus)/error.tsx` | ídem |
| `(entrada)` | `app/(entrada)/error.tsx` | ídem |
| `(aula)` | `app/(aula)/error.tsx` | ídem |
| `(publica)` | `app/(publica)/error.tsx` | ídem |
| `admin` | `app/admin/error.tsx` | ídem, Inicio `/admin` |
| raíz | `app/global-error.tsx` | solo cuando revienta el layout raíz: trae su propio `<html>`, estilos escritos a mano (la hoja de estilos no cargó) y «Recargar» |

Las seis secciones ya tenían su `error.tsx` desde LS390 (componente compartido `components/layout/pantalla-de-error.tsx`; `CargaFallida` es para fallas de una carga dentro de una pantalla, no para toda la sección, así que no se usó). Cada uno se dibuja dentro de su marco, con título y detalle de `ERROR_DE_SECCION` (`lib/textos.ts`), «Probar de nuevo» (`reset()`), «Ir al inicio», `role="alert"`, y avisa a Sentry con la sección y el digest sin mostrarlos.

## Lo que faltaba y se hizo

- **Foco al título al aparecer** (`PantallaDeError`): el `<h1>` lleva `tabIndex={-1}` y recibe el foco al montar; antes el foco quedaba en el botón que ya no existía.
- **Guardia** `tests/error-por-seccion-cobertura.test.ts` (compilador de TS): todo `layout.tsx` (salvo el raíz) tiene un `error.tsx` en su carpeta o en una de arriba; existe `global-error.tsx`; ningún `error.tsx`, `PantallaDeError` ni `global-error` muestra `error.message`, `.stack` ni `.digest` (en Sentry sí); y cada `error.tsx` usa `PantallaDeError`. Sin excepciones.
- **Tests** (`tests/errores-por-seccion.test.tsx`, ya existía por sección): se agregó el del foco. Quedan los de LS390 (se dibuja con un solo h1, «Probar de nuevo» llama a `reset`, salida a Inicio, Sentry, no muestra el mensaje).

## Decisiones

- El botón sigue diciendo «Probar de nuevo» (texto de LS390, con aprobación en curso) y no «Reintentar»; si se prefiere la otra palabra es un cambio de `ERROR_DE_SECCION.probarDeNuevo`.
- `global-error.tsx` queda aparte a propósito (no tiene el sistema de diseño disponible); su botón recarga la página. No lleva foco al título porque reemplaza el documento entero y el navegador lo empieza desde arriba.
- Los layouts anidados de `(app)` (`autodidacta`, `autodidacta/[id]`, `history`) heredan el `error.tsx` de `(app)`: un error en ellos se ve dentro del marco de `(app)`.

## Para Mauro

Sin textos nuevos. Cambio de comportamiento: al aparecer la pantalla de error, el foco va al título.
