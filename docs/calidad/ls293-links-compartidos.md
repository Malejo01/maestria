# LS293 · Links que muestran datos sin sesión (11/12/2026)

Revisión de lectura del código. Repo público: sin datos reales. LS263 (compartir una materia, opinión, progreso compartido) no se repite.

| Link | Token | Vence / revoca | Qué muestra | Indexa / Referer |
|---|---|---|---|---|
| `/informe/<token>` (familia) | 32 bytes al azar (43 caracteres), guardado como hash SHA-256; la forma se valida antes de ir a la base | 30 días; la docente lo revoca y corta al instante (se lee de la base en cada pedido, `force-dynamic`, sin caché). Inválido, vencido y revocado responden igual | Nombre corto («Camila R.»), materias, temas, intentos, examen y próximos pasos escritos por la docente. Sin email, sin nombre de la docente, sin otros alumnos | noindex, `no-referrer`, robots.txt |
| `/avisos-mail/baja?t=` | HMAC firmado (LS287) | 90 días | Solo la pregunta de la baja | noindex, `no-referrer` |
| `/teacher/institucion/unirse/<token>` | 32 bytes al azar, hash | Un solo uso y vence; exige sesión | Nombre de la institución | **Arreglado:** faltaba noindex |
| `/aula/<código>` (grupo) | 6 caracteres de 32 (≈1.000 millones), sin vencimiento | Se cierra el grupo, no se revoca el código | Materia, nombre de la docente, nombre del grupo y los **nombres de los alumnos que la docente sumó y todavía no entraron** | **Arreglado:** faltaban noindex y `no-referrer` (solo estaba en robots.txt) |
| `/preparar?codigo=` | Código de descuento | — | Nada de personas | noindex |
| Planilla, impresos | No son públicos: exigen sesión de docente y que el grupo o la tarea sean suyos | — | — | — |

## Arreglado (con test)

- **Sentry:** `redactUrl` solo conocía `/aula/` y algunos parámetros. El token del informe (que vale como contraseña 30 días) salía en la URL del evento, en la transacción y en las migas y spans de navegación. Ahora `/informe/<token>`, `/unirse/<token>` y `?t=` salen filtrados, también en `transaction` y en cualquier texto de `breadcrumbs` y `spans`. `lib/sentry-scrub.ts`.
- `/aula/<código>` y la invitación a la institución: noindex (y `no-referrer` en el aula).
- `tests/seguridad-links.test.ts`: fija noindex y `no-referrer` en las cinco páginas, la entropía y el hash del token, la respuesta igual y sin caché, y que la página del informe no lleve email.

## Decisiones para Mauro

1. **El código del grupo se puede adivinar sin tope.** La página `/aula/<código>` y el GET de unirse no tienen límite por IP (el POST sí, 300 por hora). Con ≈1.000 millones de códigos y miles de grupos, alguien que pruebe millones de códigos encontraría grupos y vería el nombre de la docente y los nombres «¿Sos alguno de estos?». Opciones: límite por IP a los 404 de la vista previa, o mostrar los nombres solo después de escribir el nombre.
2. El código del grupo no vence ni se renueva: si se filtra, la docente solo puede cerrar el grupo.
3. ~~El informe de un alumno quitado del grupo sigue vigente.~~ Resuelto en LS328b: al quitar al alumno de todos sus grupos con esa docente, sus links se revocan (antes dejaban de mostrar datos pero revivían al volver a sumarlo). Ver `ls328-informe-familia.md`.
4. El token viaja en la ruta: los registros de acceso de Vercel lo guardan (no se puede evitar con una ruta). Revisar el plazo de retención de logs.
