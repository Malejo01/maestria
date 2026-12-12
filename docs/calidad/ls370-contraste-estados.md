# LS370 · Contraste de los estados, en los dos temas

La app tiene modo oscuro (`[data-theme="oscuro"]` en `app/tokens.css`), así que todo se calculó en los dos temas. Criterio AA: 4,5:1 en texto normal, 3:1 en texto grande, íconos, bordes de campo y anillo de foco. Cálculo en `tests/lib/contraste.ts`; guardia en `tests/contraste-de-estados.test.ts`. Ningún valor de token cambió: se cambió qué token usa el componente.

## Pares que ya pasaban (la guardia los fija)

| Par (frente / fondo) | Claro | Oscuro | Uso |
|---|---|---|---|
| texto-suave / superficie-base | 4,64 | 7,38 | botón deshabilitado (principal, secundario, ícono) |
| texto-sobre-accion / accion | 5,18 | 5,60 | botón principal «parece habilitado» |
| texto-suave / superficie-tarjeta | 4,97 | 6,79 | placeholder (sin opacidad) |
| flojo / superficie-tarjeta | 5,18 | 7,39 | texto y borde (3:1) del campo con error |
| logrado / logrado-fondo | 4,59 | 5,89 | aviso de éxito |
| flojo / flojo-fondo | 4,64 | 6,35 | aviso de alerta/error |
| foco / superficie-tarjeta | 5,18 | 7,41 | anillo de foco (3:1); sobre base, suave y estados también pasa |
| accion / superficie-tarjeta | 5,18 | 5,00 | enlace sobre tarjeta |
| accion / accion-tenue | 4,80 | 4,66 | enlace sobre fondo tenue |

## Lo que bajaba de AA y se corrigió

| Dónde | Par | Antes (claro / oscuro) | Ahora |
|---|---|---|---|
| Placeholder de los 15 campos (`placeholder:opacity-70`) | texto-suave al 70 % / tarjeta | 2,79 / 4,00 | sin opacidad: 4,97 / 6,79 |
| Iniciales en `menu-usuario`, `ficha-alumno`, `ficha-invitacion`, `mis-alumnos` (texto 15–17 px) | accion / superficie-suave | 4,63 / **4,07** | `text-accion-hover`: 7,13 / 6,03 |
| `diagnostic-report-card` (título y párrafo del aviso técnico) | flojo y flojo/80 / bg-flojo/10 | 4,48 y menos / ok | `text-texto`: 15,4+ |
| `results-screen` «Tu respuesta» incorrecta | flojo / bg-flojo/10 | 4,48 / ok | `text-texto` |
| `diagnostic-course-report` (4 párrafos) | texto-suave / bg-flojo/5 | 4,33 (sobre la página) / ok | `text-texto` |

Enlaces sobre fondo de estado: en oscuro `accion` sobre logrado-fondo da 3,96, sobre flojo-fondo 4,30 y sobre superficie-suave 4,07. Hoy no hay ningún enlace en esos fondos; si aparece uno, la guardia lo marca y el token es `accion-hover` (5,86 / 6,37 / 6,03 en oscuro; más de 7 en claro).

## Excepciones justificadas

- Envoltorios de un ícono suelto con `text-accion` sobre `bg-superficie-suave` (6 lugares, 5 archivos, lista `SOLO_ICONO` en la guardia): un ícono pide 3:1 y da 4,07 en oscuro. La excepción falla si deja de usarse.
- Íconos sueltos (`<AlertTriangle className="w-4 h-4 text-flojo" />`) sobre fondos translúcidos: 3:1 pasa (el peor es flojo sobre bg-flojo/15, 4,17 en claro).
- Campos y botones con `disabled:opacity-*`: WCAG 1.4.3 exime los componentes inactivos. Los botones del sistema no usan opacidad: su texto deshabilitado pasa 4,5 (tabla de arriba).

## Para mirar en el navegador

Cualquier campo de texto vacío (por ejemplo «Código» en `/unirse` o «Agregar alumno»): el placeholder se ve más oscuro que antes, en claro y en oscuro. Iniciales del menú de usuario: un azul más profundo en claro y más claro en oscuro.

## Para Mauro

- `bg-flojo/10` con `text-flojo` pasa por muy poco en tarjeta (4,48 en claro, justo debajo de 4,5): se evitó con `text-texto`; subir el 4,45 de `texto-suave` sobre `*-fondo` o el valor de `flojo` en `tokens.json` arreglaría el origen, pero es decisión de diseño.
- No se tocó ningún valor de token.
