# Tanda L40 · Las decisiones H1–H5 de Mauro (28/12)

Fuente: `docs/tandas/decisiones-mauro-2026-12-28.md` (rama `tanda-bj/00-encargo`), sección del 28/12 a las 11:15. Mandan sobre lo que diga «Para Mauro». Va en `loop10/pre`. Sin migraciones y sin IA real. Textos nuevos en `lib/textos.ts` como **Borrador L40**.

## L40-a · El pase de «Me preparo solo» (H1, H2)

- **H1:** con el examen ya pasado y sin cupo, no se ofrece el pase en ningún lado de «Me preparo solo» (lista, hoy de la materia, mensaje sin cupo, `PaseConCodigo` con `examenVencido`).
- **H2:** el pase se ofrece hasta el día del examen **inclusive**, en hora de Argentina. El día siguiente, H1.
- Con cupo y examen pasado ya no se ofrecía (L33): sigue igual.
- **Aceptación:** una sola función pura decide «se ofrece el pase» (fecha del examen, hoy en AR, cupo, pase vigente) y la usan todas las pantallas; tests de la función con el día anterior, el día del examen, el día después, sin fecha y con pase vigente; tests de componente donde hoy aparece la oferta. Pagar por URL directa después del examen sin cupo sigue andando del lado del servidor (no se rompe lo que ya funciona), solo no se ofrece.

## L40-b · Las preferencias de Mercado Pago vencen a los 7 días (H3)

- En `lib/mercadopago.ts`, la preferencia de Checkout Pro lleva `expires: true`, `expiration_date_from` (ahora), `expiration_date_to` (ahora + 7 días) y `date_of_expiration` (ahora + 7 días, para los medios en efectivo), en ISO con zona.
- Un pago `pendiente` con más de 7 días se muestra como vencido donde la persona o el admin ven pagos pendientes (texto en Borrador), sin escribir nada en la base.
- **Aceptación:** test del cuerpo que se manda a Mercado Pago con un reloj fijo; test del estado «vencido» a los 7 días y un minuto, y no a los 6 días y 23 horas. LS392 y LS443 siguen en verde.

## L40-c · Las docentes de un curso del instituto no pagan aparte (H4)

- Durante el piloto (`MAESTRIA_PILOTO_GRATIS_HASTA`, E2: hasta el 15/3/2027), en sus **cursos del instituto** la docente no ve «Terminó tu prueba» ni el bloqueo del plan, y puede usar todo lo del curso (generar, asignar, corregir) aunque su prueba personal haya terminado.
- Fuera de esos cursos, su plan personal sigue igual. Pasado el piloto, el curso del instituto vuelve a la regla de siempre (lo comercial que vaya más allá va a «Para Mauro»).
- **Aceptación:** una función pura «este curso cuenta para el plan de la docente» con tests (curso del instituto en piloto, después del piloto, curso propio, sin variable); los guardas del servidor que hoy bloquean por plan la usan (no solo la pantalla); test de `estado-del-plan` que no dibuja el bloqueo en la pantalla del curso del instituto. El consumo de IA se sigue registrando igual en `ai_usage_log`.

## L40-d · Los totales de los cursos con link en la coordinación (H5)

- **Primero el texto:** el texto de privacidad nuevo va a Borrador L40 en `lib/textos.ts` y a «Para Mauro» en el informe. Mauro lo aprueba.
- **Hasta que lo apruebe no se muestra nada:** los totales (sin nombres: cuántos alumnos, cuántas tareas entregadas, promedio) quedan detrás de `MAESTRIA_COORDINACION_TOTALES_LINK=1`, apagada por defecto. Con la variable apagada, la pantalla y el texto de privacidad son los de hoy, byte por byte.
- **Aceptación:** con la variable apagada, la guardia `supuestos-institucion` (pregunta 5) sigue igual y los tests de hoy no cambian; con la variable prendida, se ven los totales y el texto de privacidad nuevo, nunca un nombre ni un mail (test que lo busca); las consultas con `LIMIT` (LS443).

## L40-e · Retiros de la medición del 28/12 (M2)

- `docs/calidad/m2-retiros-2026-12-28.json`: las 2 cortas con consigna ambigua (1415 y 1604). El motivo del retiro dice «M2:». Hecho por el lead, con test.

## Verificación de la tanda

`tsc`, las áreas tocadas y `tests/`; la suite completa antes de llevarla a la PR. e2e de L40-a y L40-c contra :3100.

## L40-f · El básico del instituto sobrevive al borrado de la cuenta (H6, la parte de A)

Lo pidió B (`para-equipo-a.md` §26): con la 087 se conservan los cupos de IA, pero el básico mensual de la materia del instituto se cuenta con `autodidacta_usos`, que se va en cascada con la cuenta.

- **La 087 (de B) suma** `cuentas_borradas.usos_del_basico JSONB NOT NULL DEFAULT '[]'`: `{programa_compartido_id, tipo, creado_el}` de los últimos 31 días, sin `user_id` ni `program_id`.
- **A escribe** en `lib/autodidacta-server.ts`:
  - `usosDelBasicoParaConservar(userId)`: B la llama al borrar la cuenta;
  - `usosDelBasicoConservados(marca)`: `conElBasico` la suma a los usos del mes cuando la persona vuelve a la misma materia del instituto.
- **Sin la 087** (válvula) todo sigue como hoy.
- **No se conserva** lo gratis de las materias personales ni el tope de 5 materias. Hoy ya se reinician borrando la materia, así que la cuenta borrada no abre nada nuevo. Va a «Para Mauro».
- **Aceptación:** tests de las dos funciones con datos ficticios, de `conElBasico` con usos conservados y de la válvula sin la 087.
