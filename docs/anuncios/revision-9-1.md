# Revisión del sábado 9/1 · hitos H1–H4 (N3)

MaestrIA no se prende si falta alguno de los cuatro. Si falta, espera; clases particulares sale igual.

## Por hito, sobre el build que se publica

**Build:** (commit) ______ · **Corrido el:** ______

**Todavía no hay una corrida completa sobre ningún build.** La del 30/12 quedó a medias (memoria y cuota de Neon, que se renueva el 31/12 a las 21:00) y lo que encontró ya se corrigió: no cuenta como resultado. Los bloques y el orden están en «Cómo se corre».

| Hito | Se prueba en staging con | Resultado sobre el build | Solo se puede mirar en producción |
|---|---|---|---|
| **H1** píxel y embudo midiendo | Bloque 1: el píxel se pide solo con consentimiento y donde corresponde, nunca para alumnos ni invitados; los botones de las landings y el ingreso llevan las UTM. El ingreso de desarrollo no marca el hito `registro`. | Sin correr | **Mauro:** que el píxel real reciba eventos en Meta. **Claude:** que un registro de prueba con UTM quede anotado («El registro de prueba», abajo). |
| **H2** docente nueva hasta mandar la tarea | Bloques 2 y 3: desde `/profes/a2`, las fallas de generación con su reintento, la semana siguiente y el link del curso. La cuenta se crea en la base y la generación es simulada: no prueba Google ni el código por email. | Sin correr | **Mauro o Claude** con una cuenta real, solo leyendo salvo lo suyo: Google, el email, una generación real, la tarea mandada. |
| **H3** banco de Matemática de secundaria | Bloque 4, **solo el mecanismo:** con un banco ficticio, el diagnóstico y la práctica de «Me preparo solo» salen del banco y `ai_usage_log` no suma filas. No dice nada del banco real: ni cuántas preguntas hay, ni su calidad. | Sin correr | **Claude:** armar el banco en producción y correr la cobertura (`scripts/cobertura-del-banco.ts`). |
| **H4** `/profes` y `/profes/a1–a3` | Bloque 1: desde un celular dentro de Instagram y Facebook, `a1` llega al ingreso. Un solo llamado, arriba y al final (test de componente). | Sin correr | **Mauro:** leer las cuatro páginas en su celular y confirmar que no prometen nada que la app no haga. El video dura 24 s y la línea dice «30 segundos». |

Cuando vuelva la base, antes de correr: borrar de staging lo que dejó el recorrido cortado (`eqa-l66-mya2d9y8-390`, sus dos alumnas, su materia y su curso).

## Cómo se corre

Todo en Git Bash, parado en el árbol que se va a publicar. Anotar el commit (`git rev-parse --short HEAD`) en la tabla.

El build no tiene ingreso de desarrollo: hace falta además el `dev:staging` de `:3100` prendido, solo para entrar (`E2E_INGRESO`).

Terminal 1, build y servidor en `:3200`, sin claves de IA:

```bash
export META_PIXEL_ID=1234567890 MAESTRIA_BANCO_DEL_PROGRAMA=1 MAESTRIA_PORTAL_INSTITUCION=1 MAESTRIA_INSTITUCIONES=1
export ADMIN_EMAILS=stg-admin-qa@staging.invalid   # el admin ficticio de k20
npm run build && MAESTRIA_RAIZ_ENV="<carpeta principal del repo>" node scripts/qa/prod-contra-staging.mjs --puerto=3200 --sin-ia
```

Terminal 2, después del chequeo, en cuatro bloques de a uno (L67-1). Playwright ordena los archivos por nombre dentro de una corrida: por eso van separados. Cada bloque usa su propia carpeta de salida.

```bash
# 0 · Chequeo de solo lectura. Si falla por «sin píxel», el build se armó sin las variables: no seguir.
npx tsx scripts/qa/chequeo-de-anuncios.ts --base=http://localhost:3200 --con-pixel --portal=instituto-demo

export E2E_BASE=http://localhost:3200 E2E_INGRESO=http://localhost:3100 E2E_META_PIXEL_ID=1234567890
SALIDA="<carpeta temporal>/l67-contra-build"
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
- Los recorridos que exigen la consola limpia no cuentan `/_vercel/…`, que fuera de Vercel da 404.

## Chequeo de lo publicado (L66-1)

Solo GET, sin cookies y sin tocar ninguna base. Revisa estado, canónica, imagen de vista previa, botón, píxel (C16), política de contenido y la cookie de origen. **Nunca se corrió contra producción.**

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

## El 9/1, en orden

1. **Claude:** correr los cuatro bloques sobre el build y completar la columna «Resultado sobre el build».
2. **Claude:** el chequeo de lo publicado.
3. H1 y H2 en producción: **Mauro** el píxel y el ingreso; **Claude** el registro de prueba.
4. **Claude:** H3, la cobertura del banco.
5. **Mauro:** H4, la lectura en el celular.
6. Anotar acá, por hito, sí o no.

| Hito | 9/1 |
|---|---|
| H1 | |
| H2 | |
| H3 | |
| H4 | |
