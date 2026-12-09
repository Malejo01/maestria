# El código del instituto: pase gratis para los alumnos (BI4)

Qué logra: los alumnos del instituto entran por **un link**, suben el programa de su materia y el pase de esa materia (todo hasta el examen + 7 días) les sale **gratis**, sin pasar por Mercado Pago.

**Esto lo hacés vos en producción.** El equipo no creó nada ahí: la tanda BI dejó el código listo y estos pasos.

## Antes de crear el código

Tienen que estar corridas en producción las migraciones **038** (códigos de descuento), **039** (pagos), **040/041** (modo «Me preparo solo para un examen» y sus pases) y **043**. Sin la 038, `/admin/codigos` dice «Falta correr la migración 038»; sin la 039, el canje no se acredita sola y el alumno ve «escribile a Mauro». Revisalo antes de pasar el link.

También tiene que estar cargada `MAESTRIA_PRECIO_PASE_ALUMNO` en Vercel (ya está; sin ella el pase no tiene precio y no se puede calcular el descuento).

## Crear el código (pantalla de admin)

1. Entrá con tu cuenta de admin a **`/admin/codigos`** («Códigos de descuento»).
2. En «Crear un código» completá:

   | Campo | Valor |
   |---|---|
   | Código | uno que se pueda decir en voz alta, por ejemplo `INSTITUTO-2027` (letras, números y guiones, de 3 a 40) |
   | Descuento (%) | `100` |
   | Para | **Pase de alumno** |
   | Forma | **pase** |
   | Meses | vacío (sin límite de meses) |
   | Usos | el tope de **personas**, por ejemplo `60` (un uso es una persona, no un canje) |
   | Vence | `31/03/2027` (vale hasta las 23:59 de ese día, hora argentina) |
   | Marca Fundadora | sin tildar |
   | Nota | por ejemplo `Instituto, pase gratis, 2026-27` |

3. Tocá **Crear**. Si el nombre ya existe, avisa «Ya existe un código con ese nombre».

Si necesitás un comando en vez de la pantalla, no hay uno: se crea sólo desde ahí (o con `crearCodigo` de `lib/codigos-descuento-server.ts`).

## Verlo y seguirlo en `/admin`

- **`/admin/codigos`**: la lista muestra el código, «Pase de alumno», `100 %`, «N de M usos», «vence el 31/3/2027» y, debajo, **quién lo usó** (nombre) y cuándo fue la primera vez. Ahí mismo lo **desactivás** («Desactivar») si lo ves circulando de más, y lo volvés a activar.
- **`/admin/planes`**: «Últimos pagos» muestra cada canje como una fila con **$0**, el código y el estado «Acreditado».
- En la base, cada canje deja la fila en `pagos` con `monto = 0` y `detalle = {"canje": true, "materia": <id>}`.

## El link para compartir

```
https://<dominio>/preparar?codigo=INSTITUTO-2027
```

`<dominio>` es el que tenga `NEXT_PUBLIC_SITE_URL` en Vercel. Sin código también sirve: `https://<dominio>/preparar`.

Lo que ve el alumno desde el celular: una página corta que explica qué es → «Entrá con Google» → la declaración de mayor de 18 → «Subí el programa de tu materia». Cuando abre su materia, en la parte del pase dice **«Tu instituto te regala el pase de esta materia»** y un botón **«Activar mi pase»**. Con ese toque se acredita.

## Cosas que conviene saber

- **El tope es de personas y cada persona puede canjear un pase con el código.** Si lo toca de nuevo para la misma materia no pasa nada (no se acredita dos veces); para otra materia ve «Ya usaste este código para otra materia. Con el pase seguís en esta.». Los códigos de menos del 100 % no tienen esta regla.
- **Dos canjes a la vez no pasan del tope**: el uso se reserva dentro de una transacción con candado sobre el código.
- **Un código de menos del 100 %** (por ejemplo 50) sigue yendo a Mercado Pago por la diferencia; el alumno ve «Tu código te cubre el 50 % del pase».
- **Si el código vence o se agota**, el alumno ve el motivo («Ese código venció.», «Ese código ya se usó todas las veces que se podía.») y puede pagar el pase normal.
- El link guarda el código sólo en la pestaña del alumno (`sessionStorage`) hasta que ve el pase; el servidor lo vuelve a validar en cada paso.
