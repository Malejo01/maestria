# MaestrIA · Google Forms (BB3, solo diseño)

Estado: **diseño**. No hay código de integración. Lo escrito sobre Google sale de lo que se conoce de la Forms API y de Apps Script; **lo marcado «verificar» hay que confirmarlo en la documentación de Google o en la consola antes de construir**, porque no se probó contra el servicio real.

## 1. ¿Google Forms importa algún archivo a mano?
**No hay un formato oficial de importación de preguntas.** Google Forms solo permite «Importar preguntas» **desde otro formulario de Google** (de la misma cuenta). No lee GIFT, Moodle XML, QTI, CSV ni JSON desde el menú. (Verificar: si Google sumó algo, sería novedad reciente.)

Por eso un «exportador a un formato que Forms importe a mano» queda **[BLOQUEADO]**: el formato no existe. Lo que haría falta para destrabarlo es una de dos cosas, ambas por fuera de la importación manual:
1. La **Forms API** con OAuth (sección 2).
2. Un **Apps Script** que la profe pega en su propia cuenta y que lee un archivo que exportamos (sección 3). No necesita OAuth de nuestro lado.

## 2. Camino A: Forms API con OAuth (requiere decisión de Mauro)
Qué haría falta:
- **Proyecto de Google Cloud** (el de Mauro, el mismo del ingreso con Google) con la **Google Forms API** habilitada.
- **Scope**: `https://www.googleapis.com/auth/forms.body` para crear y editar formularios (verificar la clasificación del scope: si es «sensible», la app debe pasar la **verificación de OAuth** de Google para salir de «en pruebas»/más de 100 usuarios). Para que el formulario aparezca en el Drive de la profe suele sumarse `drive.file` (**verificar** su clasificación y si hace falta).
- **Consentimiento incremental**: hoy el ingreso pide solo perfil y email. Pedir Forms **solo cuando la profe toca «Exportar a Google Forms»**, nunca en el ingreso, y guardar el token aparte. Ojo con `docs/staging.md`: `accounts.access_token`/`refresh_token` ya se anonimizan en staging; un token nuevo con permiso de Drive/Forms es todavía más sensible.
- **Flujo**: `forms.create` (solo acepta el título) → `forms.batchUpdate` con `updateSettings` (`quizSettings.isQuiz = true`) y un `createItem` por pregunta → devolver `responderUri` y `formId` a la profe.
- **Cuotas y errores**: límites por minuto del proyecto; reintentar con espera; mostrar a la profe qué preguntas no se pudieron mapear.
- **Datos personales**: el formulario queda en la cuenta de la profe; MaestrIA no guarda el contenido más allá de lo que ya tiene.

### Qué tipos se mapean
| MaestrIA | Google Forms | Nota |
|---|---|---|
| Opción múltiple | `choiceQuestion` `RADIO` + `grading.correctAnswers` | directo |
| Varias correctas | `choiceQuestion` `CHECKBOX` + varias correctas | directo; Forms puntuaría todo o nada, como MaestrIA (**verificar** el modo de puntaje de CHECKBOX en la API) |
| Verdadero o falso | `choiceQuestion` `RADIO` con «Verdadero»/«Falso» | directo |
| Respuesta corta | `textQuestion` corta + `correctAnswers` (texto) | Forms compara texto; no hay tolerancia como en MaestrIA |
| Numérica | `textQuestion` corta | **aproximado**: Forms no corrige con tolerancia numérica (verificar `correctAnswers`) |
| Palabra faltante | `choiceQuestion` `DROP_DOWN`, con el hueco como «_____» en el enunciado | aproximado |
| Emparejamiento | `questionGroupItem` con grilla de filas y columnas | aproximado: **la grilla no se corrige** automáticamente |
| Ordenamiento | no existe | se podría hacer con una grilla (cada ítem × posición), sin autocorrección |
| Seleccionar la palabra / Arrastrar al texto | no existe | solo como varias listas desplegables, una por hueco, y sin corrección |
| Calculada | no existe | se exporta una instancia fija (con sus números ya sorteados) |
| Ensayo | `textQuestion` párrafo | sin corrección (la rúbrica va en la descripción) |
| Gráficos | imagen (`imageItem`) por URL pública | habría que alojarlas; no hay carga directa en la API (verificar) |

Lo que Forms **sí** da y MaestrIA puede aprovechar: puntaje por pregunta, retroalimentación por acierto o error (`whenRight`/`whenWrong`) para la explicación, y mostrar la nota al terminar.

Esfuerzo estimado: mapear 6 tipos directos o casi directos ≈ 2 días con tests puros (**estimación**, sin medir); OAuth incremental + verificación de Google es **lo que más demora** (**estimación**: semanas si Google pide revisión), y no depende de nosotros.

## 3. Camino B: Apps Script que lee un archivo que exportamos (sin OAuth)
La profe abre `script.google.com` con su cuenta, pega el script, sube a su Drive el archivo `.json` que exporta MaestrIA y ejecuta. El script corre **con los permisos de ella**, así que MaestrIA no pide ningún permiso a Google. Es la única vía realista **sin OAuth**.

Lo que habría que construir de nuestro lado (no se hizo): un botón «Exportar para Google Forms» que baje un `.json` con esta forma, limitado a los tipos de la tabla marcados «directo»:

```json
{
  "titulo": "Fracciones · 1.º B",
  "preguntas": [
    { "tipo": "opcion", "enunciado": "¿Cuál es par?", "opciones": ["3", "8"], "correctas": [1], "puntos": 1, "explicacion": "Terminan en 0, 2, 4, 6 u 8." },
    { "tipo": "varias", "enunciado": "Elegí los primos.", "opciones": ["2", "4", "5"], "correctas": [0, 2], "puntos": 1 },
    { "tipo": "vf", "enunciado": "2 + 2 es 4.", "correcta": true, "puntos": 1 },
    { "tipo": "corta", "enunciado": "Capital de Perú.", "puntos": 1 },
    { "tipo": "parrafo", "enunciado": "Contá un recuerdo." }
  ]
}
```

Script (Apps Script; **verificar con una cuenta de prueba antes de ofrecerlo**):

```javascript
// MaestrIA → Google Forms. Pegalo en script.google.com y cambiá ARCHIVO por el nombre del .json que subiste a tu Drive.
const ARCHIVO = 'maestria-forms.json';

function crearFormulario() {
  const archivos = DriveApp.getFilesByName(ARCHIVO);
  if (!archivos.hasNext()) throw new Error('No encontré ' + ARCHIVO + ' en tu Drive.');
  const datos = JSON.parse(archivos.next().getBlob().getDataAsString());

  const form = FormApp.create(datos.titulo || 'Formulario de MaestrIA');
  form.setIsQuiz(true);

  datos.preguntas.forEach(function (p) {
    let item;
    if (p.tipo === 'opcion' || p.tipo === 'vf') {
      item = form.addMultipleChoiceItem();
      const opciones = p.tipo === 'vf' ? ['Verdadero', 'Falso'] : p.opciones;
      const correctas = p.tipo === 'vf' ? [p.correcta ? 0 : 1] : p.correctas;
      item.setChoices(opciones.map(function (t, i) { return item.createChoice(t, correctas.indexOf(i) !== -1); }));
    } else if (p.tipo === 'varias') {
      item = form.addCheckboxItem();
      item.setChoices(p.opciones.map(function (t, i) { return item.createChoice(t, p.correctas.indexOf(i) !== -1); }));
    } else if (p.tipo === 'corta') {
      item = form.addTextItem();
    } else {
      item = form.addParagraphTextItem();
    }
    item.setTitle(p.enunciado);
    if (p.puntos && item.setPoints) item.setPoints(p.puntos);
    if (p.explicacion && item.setFeedbackForIncorrect) {
      item.setFeedbackForIncorrect(FormApp.createFeedback().setText(p.explicacion).build());
    }
  });

  Logger.log('Listo: ' + form.getEditUrl());
}
```
Límites del script: la respuesta corta y el párrafo quedan **sin corrección automática** (se corrigen a mano en Forms); no hay gráficos ni tipos «raros». La primera vez Google le pide a la profe que autorice el script (aviso de «app no verificada»: es su propio script, es normal).

## 4. Recomendación
1. Ahora: **nada que integrar**. Si se quiere ofrecerlo, el Camino B es un día de trabajo (exportador JSON + guía con capturas), sin permisos de Google y sin riesgo de datos.
2. Solo si varias profes lo piden y Mauro acepta el trámite de verificación: Camino A, con consentimiento incremental.
3. Dejar claro en la interfaz qué no viaja (los tipos con «aproximado» o «no existe») antes de que la profe exporte.

## 5. Para decidir (Mauro)
- ¿Camino B sí o no? (costo bajo, sin OAuth).
- ¿Se pide la verificación de Google para `forms.body`? (afecta el proyecto de OAuth que ya usa el ingreso).
