# MaestrIA y Moodle: qué datos llegan (L64-0d)

**Borrador interno. No publicar.** No es texto legal aprobado ni describe algo que ya funcione: el ingreso desde Moodle todavía no
existe. Lo lee Mauro junto con el punto 5; la redacción final y su revisión legal son de Mauro. No toca la política publicada.

## Cómo leer las marcas

Cada frase que depende de una de las seis decisiones pendientes lleva su punto. Está escrita con lo recomendado.

| Marca | Decisión | Recomendado |
|---|---|---|
| `[P1]` | Dónde se abre | Pestaña nueva |
| `[P2]` | Unión de cuentas | No se unen por email; la docente vincula la suya |
| `[P3]` | Lugares del plan | El alumno que entra por Moodle ocupa uno |
| `[P4]` | Qué nota va a Moodle | La mejor |
| `[P5]` | Privacidad y acuerdo | Las dos cosas antes del primer instituto |
| `[P6]` | Instituto del piloto | Se elige después de la prueba local |

## Texto para quien usa MaestrIA desde Moodle

Cuando abrís una actividad de MaestrIA desde el aula virtual de tu institución, se abre en una pestaña nueva `[P1]` y el aula
virtual nos manda estos datos:

- un código con el que tu aula virtual te identifica (no es tu email ni tu documento);
- si en ese curso sos docente o alumno;
- tu nombre, si el aula virtual lo manda;
- códigos del curso y de la actividad, y la dirección a la que hay que devolver la nota.

**No pedimos ni guardamos** tu email `[P2]`, tu foto, tu legajo, el nombre del curso ni la lista de tus compañeros. Si el aula
virtual nos manda alguno de esos datos igual, se descartan.

**Para qué:** para que entres sin crear otra cuenta, para que veas la tarea de tu curso y para que la nota llegue al libro de
calificaciones. A quien entra desde Moodle no se le carga el píxel de publicidad.

**Quién lo ve:** tu docente ve tu nombre y tus resultados en las tareas de su curso, como con cualquier alumno de un grupo. En el
libro de calificaciones queda tu mejor nota sobre 10 `[P4]`; si tu docente corrige algo, se vuelve a mandar, aunque baje.

**Tu cuenta:** la primera vez se crea una cuenta sin email, o podés vincular la que ya tenías entrando a ella y confirmando
`[P2]`. No unimos cuentas por parecido de nombre ni de email `[P2]`.

**Cómo darte de baja:**

- desde «Mi cuenta», «Desvincular»: se borra la relación entre tu usuario del aula virtual y tu cuenta `[P2]`;
- borrando la cuenta: se borran también esos vínculos y tus intentos;
- la nota que ya llegó al libro de calificaciones queda ahí: la administra tu institución.

Si entraste sin vincular y sin email, para pedir la baja escribí a la dirección de contacto de la política de privacidad o pedíselo
a tu institución. (Falta decidir cómo comprobamos que el pedido es tuyo.)

**Menores:** muchos alumnos pueden serlo. La institución que instala MaestrIA en su aula virtual es la que decide usarla con sus
alumnos `[P5]`.

## Qué se guarda (detalle, para la revisión)

| Dato | Dónde | Hasta cuándo |
|---|---|---|
| Plataforma (issuer), código de la persona (`sub`) y despliegue | `lti_identidades` | Hasta desvincular o borrar la cuenta |
| Rol (docente o alumno) | La cuenta y el ingreso | Con la cuenta |
| Nombre, solo si viene | La cuenta | Con la cuenta |
| Códigos de curso y actividad, direcciones para la nota | `lti_recursos` | **Sin definir** |
| `state`, `nonce` y pase de ingreso | `lti_estados` | Minutos; lo vencido se limpia |
| Cada envío de nota (intento, valor, estado, último error sin datos personales) | `lti_envios` | **Sin definir** |

No se loguea ningún token ni claim de una persona.

## Para resolver antes de publicar

- Los dos plazos «sin definir».
- Si hace falta pedir consentimiento en pantalla al entrar (cambia L64-6) `[P5]`.
- Quién responde por los datos frente a la institución (ver [acuerdo-borrador](acuerdo-borrador.md)) `[P5]`.
- Las respuestas cortas que corrige la IA pasan por el proveedor de IA como las de cualquier alumno. Antes de publicar, comprobar en
  el código que con el ingreso por Moodle no viaje el nombre, y decirlo como lo diga la política publicada.
- Si `[P2]` sale «unir por email», se agrega el email a lo que llega y a lo que se guarda, y hay que rehacer «No pedimos».
