# Tanda L60 · Medición por público y lo que venden los anuncios del 11/1 (M1, H1, H4)

Fuentes, que mandan: [despues-de-l48-2026-12-29.md](despues-de-l48-2026-12-29.md) (M1), [publicidad-enero-2027.md](publicidad-enero-2027.md) (N3: H1 y H4; N6) y [trabajo-continuo.md](trabajo-continuo.md) (§3). Va sobre `loop10/pre`, después de L59. **M1 tiene que estar antes del 8/1**, y la revisión de N3 es el sábado 9/1.

Reglas:
- Sin IA real.
- Sin migración, si alcanza con lo que hay. Si hace falta una, se reserva la 094 y se avisa antes.
- Cada ítem lleva test, primero en rojo y después en verde, en un archivo propio `*.l60x.test.ts(x)`.
- Los textos de cara al público (anuncios, `/profes`) van a «Borrador L60» y los aprueba Mauro. Los del admin los aprueba el consejo.
- **El píxel nunca se carga para alumnos ni invitados (C16).** El autodidacta tampoco lleva píxel hasta que Mauro lo decida.
- Datos de staging con el prefijo `eqa-`.

| Ítem | Qué | Dónde | Criterio de aceptación | Verificación |
|---|---|---|---|---|
| L60-1 (M1.1, H1) | BU1–BU5 siguen enteros después de L1–L59 | `lib/pixel-guardia.ts`, `lib/pixel-visitante.ts`, `app/(entrada)/profes/**`, `e2e/bu1-pixel.spec.ts`, `lib/embudo*.ts` | Los tests de BU pasan. `e2e/bu1-pixel` pasa con un id ficticio: el píxel carga en `/profes` y en `/profes/a1–a3` y en ninguna pantalla de alumno, invitado, autodidacta, `/i/*` ni `/preparar`. El `utm_content` (067) llega al registro. Si algo se rompió, se arregla antes que lo demás. | vitest de lo tocado + `e2e/bu1-pixel` en :3100 |
| L60-2 (M1.1) | LCP de `/profes` a 390 px | `app/(entrada)/profes/**` | Lighthouse en celular: rendimiento de 85 o más y LCP de 2,5 s o menos, sobre el build de producción local (`next start`). Si no llega, se arregla lo que pese: imágenes, fuentes o JS del cliente. | Lighthouse local, con el reporte en el scratchpad |
| L60-3 (M1.2) | El kit de anuncios contra el producto de hoy | `docs/anuncios/kit-2026-12.md`, `docs/anuncios/listo-para-anunciar-2026-12.md` | Cada frase del kit dice algo que la app hace hoy en `main` o en la #603: el diagnóstico y «A reforzar», el informe a la familia, la pista que no regala la respuesta y el banco del programa (solo institutos). El mail de los lunes se promete solo si `MAESTRIA_MAILS_ACTIVOS=1` lo manda de verdad: se verifica en el código qué manda y a quién. El dominio es `https://maestria-edu.vercel.app`. Lo que no se puede decir se saca. Va a Borrador L60. | revisión del lead con el código abierto |
| L60-4 (M1.3) | Embudo por público | `lib/embudo*.ts`, `app/admin/embudo/**` | `/admin/embudo` muestra, con la misma lógica de cohortes, también «autodidacta» («Me preparo solo»: registro → diagnóstico → 2 prácticas → pase) y «docente de curso» (plan Aula: registro → curso → tarea → primer alumno). Los pasos salen de tablas que ya existen. Los admins y lo `ejemplo` no cuentan. No se muestra ningún nombre ni email del autodidacta, porque puede ser menor: solo conteos. | vitest + el embudo con datos `eqa-` en staging (:3100) |
| L60-5 (H4) | `/profes` y `/profes/a1–a3`: un solo botón y nada que la app no haga | `app/(entrada)/profes/**`, `lib/textos.ts` | Cada página tiene un solo llamado a la acción, que conserva `origen`, `ref` y las UTM. Cada promesa está en la app de hoy (la misma lista de L60-3). ux-ui las revisa a 390 y 1280. | vitest + ux-ui (ux65) |
| L60-7 (H2, alto) | El navegador de Instagram y Facebook | `app/(entrada)/sign-in/[[...sign-in]]/ingreso-cliente.tsx`, `lib/` (detección pura) | El anuncio abre `/profes` dentro de la app de Instagram o Facebook, y Google rechaza el ingreso en ese navegador (`disallowed_useragent`). Hoy no hay detección. Si el user agent trae `FBAN`, `FBAV` o `Instagram` y el ingreso por email está disponible (`emailDisponible`), el ingreso por email con código va primero, con la línea «Si Google no abre, entrá con tu email o abrí esta página en tu navegador.» (Borrador L60). Sin email disponible, solo esa línea. Afuera de esas apps, todo igual. Se prueba en un celular real antes del 11/1 (Mauro o Claude). | vitest de la detección y del componente |
| L60-6 | Roadmap: «Comercialización y publicidad» | `docs/roadmap.md` | Una sección nueva con el calendario de [publicidad-enero-2027.md](publicidad-enero-2027.md) y los hitos de N3 (H1–H4), con quién hace cada uno. | lectura |

**L60-3, hecho (`669ece740`, ux65-a):** cuatro promesas corregidas en Borrador L60. L60-5 aplica las mismas en `/profes` (`lib/textos.ts`, cerca de las líneas 5720-5810):
- «Nada le llega sin tu OK» pasa a «Las tareas salen solo con tu OK».
- La pista va sin «nunca».
- Lo del lunes dice «en los últimos 7 días; de quienes practicaron, qué tema les falta».
- «Antes de que le llegue a nadie» pasa a «antes de mandarla».

**ux65-b (L60-5), lo que se hace:**
- **Un solo llamado:** se saca «Ver precios», que compite con el botón. Se pierde el `ViewContent` de quien iba por ese link: es una decisión del lead, reversible con un commit. Se repite el mismo «Empezar gratis con 2 alumnos» al final de la página.
- **Las UTM:** `linkParaEmpezar` copia `utm_source`, `utm_medium`, `utm_campaign` y `utm_content`, por si la cookie de origen no se escribió.
- **Los textos de `PROFES`, de `COMPARTIR.profes` y del rótulo del admin:** van con la lista de ux65-b, en Borrador L60.
- **Las capturas de `/profes`:** `revision.webp` no muestra «Aprobar», y a 390 no se leen. Se rehacen con el servidor.

**Lo que sigue (L61):** H2 (el recorrido completo de un docente nuevo desde el anuncio hasta mandar una tarea, reproducido en staging sin IA), M2 `/alumnos` (va después de K1–K4, que entran con L59) y la vuelta de ux-ui de la §3.4. Después, K20 («Cargar a mano», M4.1) y, desde el 18/1, LTI 1.3 (M3), con su ADR primero.
