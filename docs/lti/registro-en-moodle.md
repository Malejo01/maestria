# Dar de alta MaestrIA en un Moodle (L64-0d)

**Borrador, sin probar.** Las rutas de MaestrIA todavía no existen (L64-2 a L64-5) y los nombres de los menús de Moodle cambian entre versiones e idiomas: se confirman con el Moodle de prueba.

Lo hace quien administra el Moodle y, del otro lado, un admin de MaestrIA.

Lo marcado con `[P1]` a `[P6]` depende de una decisión pendiente (la tabla está en [privacidad-borrador](privacidad-borrador.md));
está escrito con lo recomendado. La versión de Moodle del instituto del piloto puede cambiar los nombres de los menús `[P6]`.

## 1. En Moodle

Administración del sitio, Extensiones, Módulos de actividad, Herramienta externa, Gestionar herramientas, configurar una herramienta manualmente.

| Campo | Valor |
|---|---|
| Nombre | MaestrIA |
| URL de la herramienta | `https://<app>/api/lti/launch` |
| Versión LTI | LTI 1.3 |
| Tipo de clave pública | URL del conjunto de claves |
| Conjunto de claves pública | `https://<app>/api/lti/jwks` |
| URL de inicio de sesión | `https://<app>/api/lti/login` |
| URI de redirección | `https://<app>/api/lti/launch` |
| Contenedor de inicio por defecto | Ventana nueva `[P1]` |
| Deep Linking | Activado |
| Servicios de calificaciones (AGS) | Usar solo para sincronizar notas (llega la mejor `[P4]`) |
| Compartir el nombre | Siempre |
| Compartir el email | Nunca `[P2]` |
| Lista del curso (NRPS) | No usar |

## 2. Lo que Moodle devuelve

En «Ver detalles de configuración» de la herramienta. Se le pasan a un admin de MaestrIA, que los carga en el alta (L64-3):

- ID de la plataforma (issuer)
- ID de cliente
- ID de despliegue
- URL del conjunto de claves pública
- URL del token de acceso
- URL de autenticación

Ninguno es secreto: MaestrIA no pide claves ni contraseñas de Moodle.

Cada alumno que entra desde Moodle ocupa un lugar del plan de su docente `[P3]`: conviene mirar el plan antes de poner la primera
actividad. Antes del primer instituto van el texto de privacidad y el [acuerdo](acuerdo-borrador.md) `[P5]`.

## 3. Dar de baja

En Moodle, borrar la herramienta. En MaestrIA, un admin quita la plataforma. Las cuentas y los intentos quedan; quien haya vinculado su cuenta sigue entrando como siempre `[P2]`.
