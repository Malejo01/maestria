# Listo para anunciar (BU5, 20/12)

Qué tiene que hacer Mauro para prender los anuncios de docentes, cuánto gastar en una primera prueba y cuándo cortarla. **Nada de esto está prendido ni se gastó nada en Meta.** Lo que este documento propone (montos, reglas de corte) es una propuesta: lo decide Mauro.

Piezas: [kit de anuncios](kit-2026-12.md) (3 ángulos, textos, capturas, links con UTM) · [pasos del píxel](pixel-pasos-para-mauro.md) · [tanda BU](../tandas/tanda-bu-2026-12-20.md) · decisión C16 en el [informe del loop](../informes/loop-2026-12-19.md).

## 1. Checklist para prender, en orden

1. ~~Publicar `loop6` con BU1–BU3 y la 067~~: **hecho** (BU1–BU3 están en `main` desde la #586 y la 067 corrió en producción). Antes del 11/1 hace falta lo de L60 (el kit revisado en Borrador, el embudo por público y `/profes` con las promesas corregidas) y la revisión de N3 del sábado 9/1 ([publicidad-enero-2027.md](../tandas/publicidad-enero-2027.md)).
2. **Aprobar el texto de privacidad** [`docs/legal/privacidad-meta-borrador.md`](../legal/privacidad-meta-borrador.md). Aparece en `/privacidad` solo cuando `META_PIXEL_ID` está cargado. Mencionar las dos cookies nuevas: `maestria_cookies` (la elección del aviso) y `maestria_sin_pixel` (marca que pone el servidor a alumnos e invitados para que el píxel no cargue; sin datos personales, 30 días).
3. **Business Manager:** crear el conjunto de datos y sacar el id y el token ([pasos 1 y 2](pixel-pasos-para-mauro.md#1-sacar-el-id-del-píxel)).
4. **Vercel (producción):** cargar `META_PIXEL_ID`, `META_CAPI_TOKEN` y, solo mientras se prueba, `META_TEST_EVENT_CODE` ([paso 3](pixel-pasos-para-mauro.md#3-variables-en-vercel-proyecto-de-producción)). **Redeploy** (`/profes` es estática y toma el id al construirse).
5. **«Probar eventos»** en Meta ([paso 4](pixel-pasos-para-mauro.md#4-probar-eventos)): abrir `https://maestria-edu.vercel.app/profes?utm_source=instagram&utm_medium=paid&utm_campaign=profes-2027-01&utm_content=a2-prueba`, aceptar cookies → tiene que aparecer `PageView`. Tocar «Empezar» → `/sign-in?origen=profes…` → `PageView`. Registrarse como docente con una cuenta propia → `CompleteRegistration` (servidor). Con una sesión de alumno en el mismo navegador, `/profes` **no** tiene que mandar nada.
6. **Sacar `META_TEST_EVENT_CODE`** y Redeploy.
7. **Cargar el gasto en `/admin/embudo` cada semana**, una fila por campaña **con el ángulo en el nombre** (`profes-a1`, `profes-a2`, `profes-a3`): es la convención para que la tabla por ángulo calcule el costo. Una campaña sin ángulo en el nombre (o con dos) cuenta como «gasto sin atribuir» y no se reparte.
8. **Crear las campañas** con los links del kit. Para ver el costo por ángulo hace falta **una campaña (o conjunto) por ángulo**, cada una con su `utm_content` (`a1-…`, `a2-…`, `a3-…`): con eso `/profes` muestra el título del ángulo y el embudo cuenta por separado.

## 2. Presupuesto para una prueba de 2 semanas (propuesta)

No hay todavía un dato propio de costo por registro: el kit no propuso montos por eso. La propuesta es por **reglas**, no por un número inventado:

- **Tres ángulos con el mismo monto diario** (`D` por ángulo, `3·D` por día). 14 días → `42·D` en total.
- **Elegir `D`** para llegar a unos **30 registros de docentes por ángulo** en las dos semanas, que es lo mínimo para comparar ángulos sin adivinar. Después de los primeros 3 días, con el costo por registro real de `/admin/embudo` (`C`), recalcular: `D ≈ 30 · C / 14`.
- **Tope total** que Mauro fije antes de empezar; si a los 3 días el cálculo de `D` lo supera, bajar a dos ángulos (cortar el peor por costo por registro) antes que bajar el monto de los tres.
- La meta del producto que ya está en el código (`lib/criterio-de-verificacion.ts`): **15 docentes activados y 5 pagando**. «Activado» = una materia propia con al menos 2 alumnos que practicaron dentro de los primeros 7 días.

## 3. Qué mirar en `/admin/embudo` y cuándo cortar

Cada lunes (las cohortes son semanales), en la tabla **por ángulo** y en la de **semana × canal × campaña**:

| Mirar | Por qué | Señal |
|---|---|---|
| Costo por registro, por ángulo | qué mensaje trae gente | el más caro duplica al más barato a los 7 días → cortar ese ángulo y pasar su monto a los otros |
| Registro → activado (%) | si el que llega usa la app con alumnos | ≈ 0 activados con ≥ 20 registros en un ángulo → el mensaje promete algo que la app no da: cortar y revisar el texto, no subir el monto |
| Costo por activado | el número que importa | es el que se compara con el precio del plan; cortar la prueba si a los 14 días supera lo que Mauro esté dispuesto a pagar por una profe activa |
| Pagos | si la profe activada paga | con pocos días es ruido: no cortar por pagos antes del día 14 |

**Cortar todo** (pausar las campañas) si: aparece un error en el primer día de una profe (BU4 lo mide), el aviso de cookies o `/profes` falla en el celular, o Meta informa muchos clics y `/admin/embudo` casi ningún registro de docente (el anuncio atrae a otro público; el embudo solo cuenta docentes).

**Lo que la tabla no puede decir:** el gasto se carga por campaña, no por anuncio; los registros por ángulo son «de siempre», y el gasto, de todas las semanas cargadas. La pantalla lo aclara.

## 4. Lo que falta antes de prender (lo hace el loop)

- **BU1 e2e** `e2e/bu1-pixel.spec.ts` con un `META_PIXEL_ID` ficticio y la red interceptada (comando en la [tanda](../tandas/tanda-bu-2026-12-20.md)); se corre en `loop6`.
- **LCP ≤ 2,5 s a 390 px** de `/profes` y `/profes/a1–a3` en la vista previa de `loop6`.
- **BU4:** el primer día de una profe que llega desde cada ángulo, en el celular, con IA real (tope USD 1,5).
- No verificado: nada de la interfaz de Meta (sin cuenta real). Ver «Lo que NO está verificado» en los [pasos](pixel-pasos-para-mauro.md#lo-que-no-está-verificado).
