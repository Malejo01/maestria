# LS360 · Parámetros de búsqueda con basura

Se revisaron las 15 `page.tsx` que leen `searchParams` y las ~26 rutas de `app/api` que leen `?x=` de la URL, con valores basura: NaN, letras, negativo, decimal, `1e3`, fuera de int4, vacío, repetido (`?a=1&a=2`, que llega como array) y fecha inválida.

## Corregido
| Dónde | Qué pasaba | Ahora |
|---|---|---|
| `/teacher/diagnosticos/cargar/[quizId]` e `/imprimir/[quizId]` | sin un destino válido armaba `invitacion=NaN` (y `grupo=NaN`) y lo mandaba al cliente, que lo pedía a la API; un `?alumno=` repetido viajaba como `x,y` | `consultaDeDestino` (nuevo, `lib/id-valido.ts`): alumno, grupo (solo imprimir) o invitación válidos, y si no 404. Uno presente pero basura no cae al siguiente |
| `/precios/gracias?pago=` | `Number(...)`: un id fuera de int4 llegaba a la consulta (se tapaba con `.catch`); `1e3` valía 1000 | `idPositivoDeConsulta`: no consulta |
| `/precios/pagar?plan=pase_alumno&materia=99999999999` | `leerPedido` aceptaba el id y el resumen de pago pegaba un 500 en la base | `leerPedido` pide un id de la base |
| `/teacher/tareas/[id]/revisar?volver=a&volver=b` | `destinoDeVuelta` llamaba a `.startsWith` de un array: TypeError, 500 | vale el primero; si no es texto, al panel |
| `GET /api/teacher/quizzes?programId=` | `99999999999` pasaba el chequeo y la base daba un 500 | 400 «Esa materia no es válida» (`esIdDeLaBase`) |
| `GET /api/quiz/history?antesDe=<fecha>\|<id>` | un id fuera de int4 en el cursor llegaba a la consulta | el cursor se ignora (como un cursor mal formado) |
| `DELETE /api/teacher/quizzes/[id]/valoraciones?indice=` | `1e21` o `99999999999` pasaban y la base daba 500 | 400 «Índice inválido» (0 a 999; un cuestionario tiene como mucho 100 preguntas) |

Un test por caso en `tests/search-params-basura.test.tsx` (en rojo antes del arreglo) y en `lib/id-valido.test.ts` para los helpers.

## Ya estaba bien (se dejó)
- `?alumno=`, `?invitacion=` de `/api/teacher/fichas`, `/diagnosticos`, `/diagnosticos/impreso`, `/mandar-a-alumno`; `?grupo=` de impreso; `?diagnosticoId=` de `/grupos/[id]/reparto`; `?programa=` de `diagnostic-report`; `?asignacion=` de `practica-extra`; `?materia=` de `banco`: todos con `esIdDeLaBase` / `esIdDeTexto` y 400, o ignorados.
- `?createdAfter=` (quizzes, programas): la fecha se compara en JS y una fecha inválida (`NaN`) no filtra.
- `?code=` (join), `?t=` (baja de mails), `?names=`, `?materia=` (repaso, recortado a 200), `?estado=` de admin, `?momento=`, `?ahora=` de un cron (solo fuera de producción real, y una fecha inválida usa la real), `?nivel=`/`?grado=`/`?carrera=` de currículo (texto con `trim`, van como parámetros, no concatenados).
- Páginas: `?pestana=`, `?codigo=` (preparar, aulas), `?programa=`, `?camino=`, `?rol=`, `?campana=`/`?anuncio=`, `?t=`, `?seccion=`/`?vista=`: aceptan el array (toman el primero) y descartan lo que no reconocen.
- La cookie de origen que arma el proxy desde `?ref=`/`?origen=` se normaliza antes de guardarse.

## Criterio
Un id en una consulta que no puede existir se trata como ausente o 404/400, como hace la ruta hermana de la API. Nada se deriva de un parámetro sin validar.
