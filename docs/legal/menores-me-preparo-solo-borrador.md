# Menores que se preparan solos · BORRADOR para que Mauro apruebe (no está publicado)

Va a `/privacidad` (sección 3, después de «Registro por fuera de un aula») y a `/terminos` (obligaciones del alumno) solo si Mauro lo aprueba. Hoy esas páginas ya dicen que un menor con cuenta propia debe tener la autorización de sus padres o tutores y que no hay verificación de edad; falta lo específico de «Me preparo solo» y del pago. Al publicar, actualizar `LEGAL_LAST_UPDATED` en `lib/legal-config.ts`.

## Texto propuesto para `/privacidad`

**«Me preparo solo» y personas de 13 a 17 años.** «Me preparo solo para un examen» puede usarlo cualquier estudiante desde los 13 años, con su cuenta de Google. No le pedimos la fecha de nacimiento ni ningún dato para comprobar la edad: guardamos solo lo que hace falta para el servicio (el programa que sube, la fecha del examen y sus respuestas de práctica). No usamos esos datos para publicidad. A las personas menores de 18 años no se les envían eventos a Meta ni se las incluye en audiencias publicitarias. Quien tenga menos de 13 años solo puede usar MaestrIA dentro del grupo de un docente. Si sos madre, padre o tutor y tu hijo o hija se registró sin tu conocimiento, escribinos a la casilla de la sección 6 y suprimimos sus datos.

## Texto propuesto para `/terminos`

**Pago del pase.** El pase de una materia lo paga una persona mayor de 18 años o un adulto responsable, y quien paga declara esa condición en el momento del pago. Un código que cubre el 100 % del pase no es un pago y no requiere la declaración.

## Qué hay detrás de cada frase (para que Mauro lo verifique)

- Sin fecha de nacimiento: es cierto, ninguna pantalla la pide.
- «No se envían eventos a Meta»: el píxel solo carga en `/profes`, `/precios` y el ingreso, y solo para quien no tiene sesión y aceptó la cookie; la API de conversiones solo manda hitos de docentes (rol DOCENTE). Un alumno con cuenta nunca dispara ninguno. Lo que no se puede garantizar es que una persona menor mire `/precios` o el ingreso sin sesión y acepte la cookie: ahí el sistema no sabe su edad. Por eso el texto dice «no se envían eventos» (los de la API) y no promete nada del píxel de esas tres páginas públicas.
- Menores de 13 solo con un docente: hoy **no hay ningún control técnico** que lo haga cumplir (ver informe de BO2). El texto lo declara como condición de uso, como ya hacen los términos.

## Para decidir (Mauro)

- Aprobar o ajustar los dos párrafos.
- Si el límite de 13 años se declara como condición de uso (lo propuesto) o se agrega una casilla en el ingreso de «Me preparo solo».
