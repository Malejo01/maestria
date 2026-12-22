# COM3 a COM5 · Cómo accede y paga el alumno del instituto

Fecha: 22/12/2026. Es de la tanda [COM](../tandas/tanda-com-2026-12-21.md), con las decisiones de Mauro del 21/12, y los ítems están en el [plan de COM3 a COM8](../tandas/tanda-com-2026-12-22-plan-com3-8.md). Lo decidió el consejo (C273–C287). **Todo es reversible: lo nuevo queda apagado sin sus variables o sin la 081, y Mauro puede dar vuelta cualquier punto.** Los montos no están en el código ni acá: los de Mauro aparecen solo como ejemplo en el plan.

## Contexto
- Mauro, 21/12: el instituto no paga en 2027 y pagan los alumnos. Hay un piloto gratis para todos hasta las mesas de marzo de 2027. Después, un básico gratis (el diagnóstico y 4 prácticas del banco por materia y por mes) y tres pases con un beneficio del 40 %.
- Hoy hay dos reglas distintas para la misma materia del instituto:
  - el invitado del portal practica sin límite (`lib/autodidacta-server.ts:270`);
  - la cuenta (la misma alumna después de entrar con Google) tiene las reglas de «Me preparo solo», 2 y 2, y después el pase (`lib/autodidacta.ts:308`). Fue una decisión de BV4 que el 21/12 da vuelta.
- No hay fechas de mesa ni de cuatrimestre en la base. El portal no tiene fecha de examen.
- El cobro es uno solo, `pase_alumno`, con el `CHECK` de la 039 y la 038.

## Decisión

### 1. Qué es «una materia del instituto»
Una materia personal cuyo programa compartido tiene un instituto con `portal_activo = TRUE`. Lo decide el servidor con el id de la materia (`institutoDeLaMateria`), nunca el navegador ni un código. Vale igual para el invitado y para la cuenta, y para quien llegó por `/preparar` con un programa del instituto.

### 2. El orden de las reglas, para una materia del instituto
1. **Piloto vigente** (`MAESTRIA_PILOTO_GRATIS_HASTA` sin cargar, ilegible, o hoy es ese día o antes): sin límite para todos, y no se ofrece ningún pase. Sin la variable, el piloto sigue (C276).
2. **Pase vigente**, el de la materia (`teacher_programs.pase_hasta`) o uno del instituto (`pases_del_instituto`, 081): el acceso del pase, con la práctica personalizada (COM2, C265).
3. **El básico**: con `MAESTRIA_BASICO_TOPE=1`, 1 diagnóstico y 4 prácticas por materia por mes calendario argentino; sin la variable, sin tope. El TP pide el pase con el tope prendido (C286, para revisar). El simulacro es del pase.

Las demás materias de «Me preparo solo» no cambian: `GRATIS` y el pase de siempre.

### 3. El calendario del instituto (081)
`instituciones.calendario`, un `jsonb` con turnos `{ tipo: 'mesa' | 'cuatrimestre', nombre, desde, hasta }`, que el admin edita en `/admin/instituciones/[id]`. Lo usan los pases (la mesa o el cuatrimestre que contiene hoy o el próximo), el «¿Cómo te fue?» del portal (el último turno de mesa terminado) y la ventana del informe. Sin calendario no se ofrece ningún pase.

### 4. Los pases
| Alcance | Precio | Vale para | Hasta | Dónde queda |
|---|---|---|---|---|
| `mesa_materia` | `MAESTRIA_PRECIO_PASE_MESA_MATERIA` | esa materia | el fin del turno de mesa | `teacher_programs.pase_hasta` |
| `mesa_todas` | `MAESTRIA_PRECIO_PASE_MESA_TODAS` | todas sus materias del instituto, también las que empiece después | el fin del turno de mesa | `pases_del_instituto` |
| `cuatrimestral` | `MAESTRIA_PRECIO_PASE_CUATRIMESTRAL` | todas sus materias del instituto | el fin del cuatrimestre | `pases_del_instituto` |

- Sin la variable del precio, ese pase no se ofrece.
- El cobro sigue siendo `plan = 'pase_alumno'`, con `detalle.alcance`, `detalle.turno` y `detalle.hasta`: los `CHECK` no cambian (C279). La fecha se fija al cobrar (C280).
- La mayoría de edad es la declaración de BO2, al pagar.
- El invitado paga entrando con Google (C284).
- El canje del 100 % vale solo para `mesa_materia` (C282).
- En la materia del instituto, los tres reemplazan al pase de siempre (C281).

### 5. El beneficio
`MAESTRIA_DESCUENTO_INSTITUTO_PCT`, de 1 a 99, sobre el precio de lista, con `precioConDescuento`. No se suma a un código: gana el mayor, y el código que no se aplica no se gasta (C275). El texto es el de Mauro: «Beneficio para estudiantes de tu instituto: {n} % off».

### 6. Mercado Pago
La preferencia no excluye ningún medio (`lib/mercadopago.ts:43-56`). Según la documentación pública de Checkout Pro para Argentina, eso incluye el dinero en cuenta, Cuotas sin Tarjeta, el efectivo (que queda pendiente hasta que se paga) y la tarjeta, también sin cuenta de Mercado Pago. No se excluye nada (C283), y se comprueba con las credenciales `TEST-` cuando Mauro las cargue (BQ1).

## Consecuencias
- Una sola regla por materia del instituto, la misma para el invitado y la cuenta. Desaparece la sorpresa del 402 después de entrar con Google.
- Mauro carga dos cosas que no van al repo: los montos en Vercel y las fechas en el admin. Sin las dos, no se cobra.
- Lo que se compró no cambia si cambian las fechas o los precios.
- **Riesgos:**
  - el efectivo llega tarde: un pago hecho cerca del fin de la mesa puede acreditarse cuando ya pasó (texto en COM4d);
  - las cuotas no están probadas: si `transaction_amount` no fuera el precio, el pago queda «para revisar» y no se acredita solo (`motivoParaRevisar`);
  - un invitado que borra la cookie empieza el básico de cero (C287); lo acotan el pozo y COM1;
  - un solo porcentaje para todos los institutos (C273) hasta que haya un segundo.

## Cómo se vuelve atrás
- El piloto: cargar una fecha pasada lo termina; borrarla lo vuelve a abrir.
- Los pases: sacar las variables de los precios, o vaciar el calendario.
- El beneficio: sacar la variable.
- El básico: sacar `MAESTRIA_BASICO_TOPE`.
- La 081 es aditiva. Sin ella, no hay calendario ni pases del instituto, y el resto anda igual.
