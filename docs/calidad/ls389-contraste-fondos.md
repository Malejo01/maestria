# LS389 · Texto sobre fondos de estado con transparencia

Guardia de fuente: `tests/contraste-fondos-translucidos.test.ts` (analizador en `tests/lib/combinaciones-de-contraste.ts`, con el compilador de TypeScript). Busca en `app/` y `components/` cada `text-<token>` que comparte cadena de clases con un `bg-<token>/<N>`: una cadena entre comillas (mapas, `cn()`, ternarios) o la unión de las cadenas de un mismo `className`. No cuentan las variantes (`hover:`, `dark:`, `sm:`…). El fondo se mezcla con la página y con la tarjeta (el peor de los dos), en claro y en oscuro, con los valores de `app/tokens.css`. Mínimo 4,5:1; 3:1 si el texto es grande (≥ 24 px, o ≥ 18,66 px en negrita; `titulo-xl/l/m` cuentan).

## Resultado: ninguna combinación del mismo `className` baja de AA

Se corrió sobre `origin/loop4/integracion` (antes) y sobre esta rama, que parte de LS370 (después). Las 9 combinaciones que existen son las mismas y pasan.

| Texto | Fondo | Usos | Peor contraste (tema) | Mínimo | Antes | Después |
|---|---|---|---|---|---|---|
| texto-suave | superficie-base/40 | 1 | 4,64 (claro) | 4,5 | 4,64 | 4,64 |
| flojo | flojo-fondo/60 | 1 | 4,72 (claro) | 4,5 | 4,72 | 4,72 |
| texto | flojo/20 | 1 | 11,04 (oscuro) | 4,5 | 11,04 | 11,04 |
| texto | flojo/15 | 2 | 12,13 (oscuro) | 4,5 | 12,13 | 12,13 |
| texto | logrado/10 | 2 | 13,23 (oscuro) | 4,5 | 13,23 | 13,23 |
| texto | flojo/10 | 4 | 13,41 (oscuro) | 4,5 | 13,41 | 13,41 |
| texto | accion/10 | 1 | 13,84 (oscuro) | 4,5 | 13,84 | 13,84 |
| texto | flojo-fondo/60 | 2 | 14,49 (oscuro) | 4,5 | 14,49 | 14,49 |
| texto | superficie-tarjeta/80 | 2 | 15,67 (oscuro) | 4,5 | 15,67 | 15,67 |

El caso que LS370 dejó anotado (`text-flojo` sobre `bg-flojo/10`, 4,20 sobre la página y 4,48 sobre tarjeta, en claro) ya no está en ningún `className` compartido: LS370 pasó esos textos a `text-texto`. La guardia lo mide (autotest) y fallaría si vuelve.

## Combinaciones que el analizador rechazaría (peor caso, claro)

| Texto sobre fondo | Contraste | Mínimo |
|---|---|---|
| flojo / flojo/5 | 4,50 | 4,5 (justo) |
| flojo / flojo/10 | 4,20 | 4,5 falla (pasa como texto grande: 3) |
| flojo / flojo/15 | 3,90 | 4,5 falla |
| flojo / flojo/20 | 3,63 | 4,5 falla |
| flojo / flojo/30 | 3,09 | 4,5 falla |
| logrado / logrado/10 | 4,26 | 4,5 falla |
| accion / accion/10 | 4,21 | 4,5 falla (oscuro: 4,42 sobre tarjeta) |
| texto-suave / flojo/5 | 4,33 | 4,5 falla |

La corrección, si aparece, es `text-texto` (no hay un texto «fuerte» de estado en los tokens) o subir la opacidad del fondo; nunca el valor de un token.

## Alcance
No cubre el texto de un hijo sobre el fondo de su contenedor (eso es `tests/contraste-de-estados.test.ts`, LS370) ni fondos opacos.

## Para mirar en el navegador
Nada visible: no hubo cambios de código de la app.

## Para Mauro
Sin migraciones ni variables. La rama sale de LS370: se mergea después de él.
