# Menores que se preparan solos · BORRADOR para que Mauro apruebe (no está publicado)

Va a `/privacidad` (sección 3, después de «Registro por fuera de un aula») y a `/terminos` (obligaciones del alumno) solo si Mauro lo aprueba. Hoy esas páginas ya dicen que un menor con cuenta propia debe tener la autorización de sus padres o tutores y que no hay verificación de edad; falta lo específico de «Me preparo solo» y del pago. Al publicar, actualizar `LEGAL_LAST_UPDATED` en `lib/legal-config.ts`.

## Texto propuesto para `/privacidad`

**«Me preparo solo» y estudiantes menores de 18 años.** «Me preparo solo para un examen» está pensado para estudiantes de secundaria, terciario o universidad. No pedimos la fecha de nacimiento ni ningún dato para comprobar la edad, y no la verificamos. Quien tenga menos de 13 años debería usar MaestrIA solo dentro del grupo de un docente: es una condición de uso, no un control técnico. Guardamos solo lo que hace falta para el servicio (el programa que subís, la fecha del examen y tus respuestas de práctica). Desde las cuentas de alumno no se envían eventos a Meta. Si sos madre, padre o tutor y tu hijo o hija se registró sin tu conocimiento, escribinos al canal de la sección 6 y suprimimos sus datos.

## Texto propuesto para `/terminos`

**Pago del pase.** El pase de una materia lo paga una persona mayor de 18 años o un adulto responsable, y quien paga declara esa condición en el momento del pago. Un código que cubre el 100 % del pase no es un pago y no requiere la declaración. Si el pago se hace por fuera de la aplicación (link de Mercado Pago o WhatsApp), la aplicación no puede exigir la declaración.

## Qué hay detrás de cada frase (para que Mauro lo verifique)

- Sin fecha de nacimiento y sin verificación: es cierto, ninguna pantalla la pide.
- «Desde las cuentas de alumno no se envían eventos a Meta»: la API de conversiones solo manda hitos de docentes (rol DOCENTE). El píxel de las páginas públicas (`/profes`, `/precios`, ingreso) no se menciona a propósito: ahí no se sabe la edad de quien mira, así que no se promete nada.
- Menores de 13: hoy **no hay ningún control técnico**; por eso el texto dice «condición de uso».
- «Sección 6»: es «Derechos ARCO» de `/privacidad`, que indica el canal de contacto. Verificado en `app/(app)/privacidad/page.tsx`.
- Pago por fuera de la app: el servidor no puede exigir la declaración (se paga fuera); en la app, el enlace queda bloqueado hasta tildarla.

## Para decidir (Mauro)

- Aprobar o ajustar los dos párrafos.
- Si el límite de 13 años queda como condición de uso (lo propuesto, decidido por el lead) o se agrega una casilla en el ingreso de «Me preparo solo».
- El texto de `/preparar`: «Para estudiantes de secundaria, terciario o universidad.» (`PREPARAR.mayores`), que no afirma un piso de edad que nada hace cumplir.
