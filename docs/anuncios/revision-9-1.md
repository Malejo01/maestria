# Revisión del sábado 9/1 · hitos H1–H4 (N3)

MaestrIA no se prende si falta alguno de los cuatro. Si falta, espera; clases particulares sale igual.

## Ensayo en staging (30/12, L65-1)

Contra el servidor de desarrollo de staging (`:3100`), con el árbol de `loop10/pre` con cambios sin commitear, generación simulada y sin IA real. **No es el build que se publica:** antes del 9/1 hay que repetirlo sobre ese build.

| Recorrido (`e2e/…spec.ts`) | Casos | Anchos | Resultado |
|---|---|---|---|
| `l61-h2-docente-nueva` | 2 | 390 y 1280 | Verde |
| `l63-h2-con-fallas` | 14 | 390 y 1280 | Verde |
| `l61-autodidacta-desde-alumnos` | 2 | 390 y 1280 | Verde |
| `l61-landings` (`/cursos`, `/institutos`) | 8 | 390 y 1280 | Verde |
| `l62-anuncio-en-instagram` | 4 | 390 | Verde |
| `l62-c16-pixel` | 5 | escritorio | Verde |
| `bu1-pixel` | 11 | escritorio | Verde |
| `br2-entrar-por-el-link` | 7 | 320 y 390 | Verde |
| `k20-cargar-a-mano` | 1 | escritorio | Verde |
| `l65-h3-banco-matematica` (nuevo) | 1 | 390 | Verde: diagnóstico de 5 y práctica de 10, todo del banco |

Solo `l61-h2` y `l61-autodidacta` exigen cero errores de consola y cero avisos de error en todo el camino.

Lo que hubo que arreglar para llegar a verde:

- **Producto:** al revisar las preguntas, el conteo del banco (`/api/teacher/banco?solo=conteo`) respondía 500. Corregido.
- **Specs viejos:** `l61-autodidacta` esperaba la bienvenida que ux67 sacó; `k20` publicaba con un «Tema nuevo» de relleno, que ahora se rechaza.
- **Entorno:** el servidor de desarrollo se cortó dos veces (`ECONNRESET`, `ECONNREFUSED`); `l62-c16-pixel` y `l63-h2` pasaron al repetirlos.

Confirmado después del ensayo: si el guardado del diagnóstico fallaba, «Ver mi plan» lo descartaba. El arreglo es de B (#606). Mientras un guardado lento está en vuelo, la materia todavía ofrece el diagnóstico.

## Repetirlo contra el build

Preparado el 30/12, **sin correr**. Todo en Git Bash, parado en el árbol que se va a publicar.

El build no tiene ingreso de desarrollo: hace falta además el `dev:staging` de `:3100` prendido, solo para entrar (`E2E_INGRESO`).

Terminal 1, build y servidor en `:3200`, sin claves de IA:

```bash
export META_PIXEL_ID=1234567890 MAESTRIA_BANCO_DEL_PROGRAMA=1 MAESTRIA_PORTAL_INSTITUCION=1 MAESTRIA_INSTITUCIONES=1
npm run build && MAESTRIA_RAIZ_ENV="C:/Programacion/Math Malejo/MalejoMath" node scripts/qa/prod-contra-staging.mjs --puerto=3200 --sin-ia
```

Terminal 2, después del chequeo, en cuatro bloques de a uno (L67-1). Playwright ordena los archivos por nombre dentro de una corrida: por eso van separados. Cada bloque usa su propia carpeta de salida.

```bash
# 0 · Chequeo de solo lectura. Si falla por «sin píxel», el build se armó sin las variables: no seguir.
npx tsx scripts/qa/chequeo-de-anuncios.ts --base=http://localhost:3200 --con-pixel --portal=instituto-demo

export E2E_BASE=http://localhost:3200 E2E_INGRESO=http://localhost:3100 E2E_META_PIXEL_ID=1234567890
SALIDA="C:/Users/lizar/AppData/Local/Temp/l67-contra-build"
correr() { n=$1; shift; npx playwright test "$@" --workers=1 --reporter=list --output="$SALIDA/$n"; }

# 1 · Páginas de anuncio y píxel (H1, H4)
correr pixel e2e/bu1-pixel.spec.ts e2e/l62-c16-pixel.spec.ts e2e/l62-anuncio-en-instagram.spec.ts e2e/l61-landings.spec.ts
# 2 · Docente nueva hasta mandar la tarea (H2)
correr docente e2e/l61-h2-docente-nueva.spec.ts e2e/l63-h2-con-fallas.spec.ts e2e/k20-cargar-a-mano.spec.ts e2e/l66-cursos.spec.ts
# 3 · La semana siguiente y el link del curso
correr semana e2e/l66-semana-uno.spec.ts e2e/br2-entrar-por-el-link.spec.ts
# 4 · «Me preparo solo» y el banco (H3, el mecanismo)
correr solo e2e/l61-autodidacta-desde-alumnos.spec.ts e2e/l65-h3-banco-matematica.spec.ts e2e/l66-autodidacta-hasta-el-pase.spec.ts
```

- Las variables van también en el build: los encabezados de seguridad del píxel se fijan ahí.
- El spec `eqh2-el-diagnostico-no-se-pierde` (de B) no está en este árbol: entra al bloque 4 cuando la #606 esté.

## Chequeo de lo publicado (L66-1)

Solo GET, sin cookies y sin tocar ninguna base. Revisa estado, canónica, imagen de vista previa, botón, píxel (C16), política de contenido y la cookie de origen. **Todavía no se corrió contra ningún servidor.**

```bash
npx tsx scripts/qa/chequeo-de-anuncios.ts --base=<url> --con-pixel [--portal=<slug>]
```

Sale con 1 si algo falla. No ve el evento real del píxel, ni que el botón sume las UTM (se arma en el navegador), ni el ingreso. La corrida contra producción la decide el lead.

## El registro de prueba (H1, L69-1)

Después de registrar en producción una cuenta **nueva** desde `/profes/a2` con `utm_content=a2-prueba` (con una cuenta que ya existía no se anota nada):

```bash
npx tsx scripts/qa/registro-de-prueba.ts --utm-content=a2-prueba
```

Solo lee y no muestra a nadie: cuántos registros hay con esa marca, con qué campaña y de qué día (hora de Argentina). Sale con 0 si llegó, 1 si no llegó y 2 si no se pudo saber. Mirar el día: un registro de una prueba anterior también cuenta. Sin `--env` mira staging; `--env=production` lo decide Mauro y pide el id del proyecto. Probado en staging con un registro sembrado (30/12).

## Por hito

| Hito | Probado en staging | Solo se puede mirar en producción |
|---|---|---|
| **H1** píxel y embudo midiendo | El píxel se pide solo con consentimiento y donde corresponde, nunca para alumnos ni invitados; las UTM llegan hasta después del ingreso. **No se probó** que el registro quede en el embudo con sus UTM (el ingreso de desarrollo no marca ese hito). | **Mauro:** que el píxel real reciba eventos en Meta. **Claude:** que un registro de prueba con UTM aparezca en `/admin/embudo` (se comprueba con «El registro de prueba», abajo). |
| **H2** docente nueva hasta mandar la tarea | El recorrido completo desde `/profes/a2`, y las fallas de generación con su reintento. La cuenta se crea en la base: **no se probó** el ingreso con Google ni el código por email. La generación es simulada. | **Mauro o Claude** con una cuenta real, solo leyendo salvo lo suyo: Google, el email, una generación real, la tarea mandada. |
| **H3** banco de Matemática de secundaria | **El mecanismo:** con un banco ficticio de Matemática de 2.º año (2 temas, 30 preguntas por tema), el diagnóstico y la práctica de «Me preparo solo» salen del banco y `ai_usage_log` no suma filas. **No dice nada del banco real:** ni cuántas preguntas hay, ni su calidad. | **Claude:** armar el banco en producción y correr la cobertura (`scripts/cobertura-del-banco.ts`, L65-4). |
| **H4** `/profes` y `/profes/a1–a3` | Un solo llamado, arriba y al final (test de componente, no e2e). Desde un celular dentro de Instagram y Facebook, `a1` llega al ingreso. | **Mauro:** leer las cuatro páginas en su celular y confirmar que no prometen nada que la app no haga. El video dura 24 s y la línea dice «30 segundos». |

## El 9/1, en orden

1. Repetir la tanda contra el build (arriba).
2. H1 y H2 en producción (tabla de arriba).
3. H3: la cobertura del banco.
4. H4: la lectura en el celular.
5. Anotar acá, por hito, sí o no.

| Hito | 9/1 |
|---|---|
| H1 | |
| H2 | |
| H3 | |
| H4 | |
