# MaestrIA · Estado al 1/12 y qué falta para la publicidad

## Verificado (1/12, 11:15)
- **En `main` y en producción:** #208 (ahorro de builds) y #224 (cadena AH → AL). El deploy de producción está en **Ready**, sin errores desde las 10:00.
- **Migraciones 054 a 057:** aplicadas a las 11:05.
- **`/sign-in`:** muestra «Continuar con Google» y «Entrar con mi email».
- **Ahorro de Vercel:** ya funciona. El push de una rama sale **Canceled** (no construye).
- **No quedan PR abiertas** de la cadena, salvo la nueva **#225**.

## Claude como principal y Gemini como respaldo
**Lo que encontré:** tal como estaba el código, con Claude de principal, quedarse sin saldo en Anthropic **no pasaba a Gemini**. Anthropic responde 400 «Your credit balance is too low» y ese texto no se reconocía como falla del proveedor. Además, el respaldo por defecto es Claude Haiku: si el principal ya es Haiku, no hay a qué caer.

**El arreglo:** la **PR #225** (https://github.com/Malejo01/maestria/pull/225) suma ese texto y un test de «Claude principal sin saldo → Gemini». Tiene 68 tests en verde.

**Configuración en Vercel, después de mergear la #225:**

| Variable | Valor |
|---|---|
| `MAESTRIA_MODELO_RESPALDO` | `google/gemini-3.1-flash-lite` |
| `MAESTRIA_MODELO_CORREGIR` | `anthropic/claude-haiku-5-5` |
| `MAESTRIA_MODELO_EXPLICAR_ERROR` | `anthropic/claude-haiku-5-5` |
| `MAESTRIA_MODELO_PISTA` | `anthropic/claude-haiku-5-5` |
| `MAESTRIA_MODELO_LEER_PROGRAMA` | `anthropic/claude-haiku-5-5` |
| `MAESTRIA_MODELO_EXTRAER_PROGRAMA` | `anthropic/claude-haiku-5-5` |
| `MAESTRIA_MODELO_GUIA_PROGRAMA` | `anthropic/claude-haiku-5-5` |
| `MAESTRIA_MODELO_ENSAYO` | `anthropic/claude-haiku-5-5` |
| `MAESTRIA_MODELO_RUBRICA_ENSAYO` | `anthropic/claude-haiku-5-5` |
| `MAESTRIA_MODELO_CORREGIR_TIPOS` | `anthropic/claude-haiku-5-5` |
| `MAESTRIA_MODELO_DIVIDIR_PARRAFO` | `anthropic/claude-haiku-5-5` |
| `MAESTRIA_MODELO_GENERAR_CUESTIONARIO` | ⚠️ a decidir |
| `MAESTRIA_MODELO_REVANCHA` | ⚠️ a decidir |

**La decisión pendiente:** según la medición del 30/11 (AH4), Haiku cuesta lo mismo que Gemini y tiene **un tercio de errores en las devoluciones** (6 % contra 18 %). Pero para **armar un cuestionario tarda 28 s contra 6,5 s**, y eso lo espera el docente y el alumno que practica.
- **Opción A:** todo Claude, aceptando la espera.
- **Opción B (recomendada):** Claude en todo, menos armar cuestionarios y revanchas, que siguen en Gemini hasta medir de nuevo.

**Sobre el pago:**
- La API no se paga con la suscripción de claude.ai: usa créditos de la Consola.
- Tu crédito actual dice «API credit (Max)» y se renueva por mes: parece venir con el plan Max. Si pasás al plan de USD 20, fijate si sigue llegando.
- Cuando no haya saldo, con la #225 todo pasa solo a Gemini.

---

## Mejoras que quedan (por impacto)
1. **Pistas:** según Claude, el **35 % todavía regala o deja servida la respuesta**, sobre todo en verdadero/falso. Choca con la promesa central de la oferta. Hay que elegir la opción (a), (b) o (c) del informe de AJ.
2. **Rendimiento en celular con sesión:** las pantallas tardan 7 a 8 s en mostrar algo; las públicas, bien (95–97). Es lo primero de «Lo que sigue» en el roadmap.
3. **Mails al docente:** están hechos pero apagados. Falta aprobar los 5 textos y prender `MAESTRIA_MAILS_ACTIVOS=1`.
4. **Las 15 preguntas de muestra** de «Probá cómo es»: revisarlas.
5. **Tuteo y voseo mezclados** en devoluciones y pistas.
6. **Prueba de humo en el CI:** necesita el secreto `DATABASE_URL_STAGING_CI`.
7. **`topic_mastery`:** decidir si se borra. **`npm audit`:** 34 hallazgos para revisar.

---

## ¿Está lista para publicidad?
**Ya está hecho, de punta a punta:**
- **Entrar:** `/profes` como destino del anuncio, con el canal `meta`; registro con Google o email; gratis con 2 alumnos.
- **Armar:** arranque guiado; agregar alumnos con nivel, lo que preparan y la fecha; temario desde PDF, Word o foto; «Revisá y aprobá».
- **Usar con los alumnos:** link de WhatsApp sin cuenta; «Esta semana»; diagnóstico y nivelar; práctica separada de las tareas.
- **Cobrar:** muro del 3.er alumno con evidencia; precios de $15.000 y $35.000; código FUNDADOR; Mercado Pago; garantía.
- **Medir:** `/admin/embudo` con el criterio de verificación.

**Lo que falta antes de poner plata.** Todo es corto, pero cada punto bloquea:
1. **Una compra real de punta a punta en producción.** El pago con Mercado Pago nunca se probó real: la prueba AC7 quedó bloqueada. Hacé vos una compra con el código FUNDADOR, verificá que el plan se active solo y después hacé el reintegro. 15 min.
2. **Pistas que no regalen la respuesta** (mejora 1). Si no, sacá esa promesa del anuncio y de `/profes`.
3. **El feedback de tu mamá:** es la primera persona real que la usa sin ayuda.
4. **Rendimiento en celular** (mejora 2): quien viene de un anuncio entra desde el teléfono.
5. **El video y el anuncio:** `public/profes/reel.mp4` y la pieza para Meta.
6. **Prender los mails** (mejora 3): son los que hacen que el profe vuelva y active.

**Camino recomendado** (es el del análisis Founder):
- **Esta semana, sin pauta:** los 10 colegas con videollamada, gratis con 2 alumnos y el código FUNDADOR.
- **Jueves:** una tanda «lista para anuncios» con los puntos 2, 3, 4 y 6.
- **Prueba paga chica después de los puntos 1, 2 y 4:** $2.000 por día durante 14 días. Se mide el **costo por profe activado**, no por clic, y se corta si pasa los $15.000 por profe.
- **Escalar** recién con 5 profes pagando.
