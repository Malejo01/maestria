# MaestrIA · Etapas nuevas del loop del 7/12 (AW → BC)

Encargo del 7/12/2026, 01:10, decidido por Mauro. **Se suma a `docs/tandas/loop-2026-12-07.md`**, que sigue mandando en mecánica, reglas y personas. Va **después de AV y de «Lo que sigue» del roadmap**, en este orden: AW → AX → AY → AZ → BA → BB → BC.

## Lo que cambia del loop
- **Tope de Claude para todo el loop:** sube de USD 20 a **USD 35** (decisión de Mauro). Gemini sigue en USD 0.
- **PR:** todo se agrega a la misma `loop2/integracion` y a su única PR contra `main`, sin mergear. Cada tanda nueva sale de la integración de la anterior, como siempre.
- **Migraciones:** siguen consecutivas desde la última de staging, con válvula.
- **Válvulas:** todo lo que mande algo hacia afuera (mails, Meta) o cambie un comportamiento con costo entra **apagado** detrás de una variable. Lo prende Mauro.
- Cada tanda escribe su archivo en `docs/tandas/` antes de empezar, a partir de lo de abajo, y su informe al cerrar.

---

## AW · Medir para los anuncios
**Para qué:** la prueba paga en Meta se juzga por el **costo por profe activado**, no por el clic. Hoy no hay cómo medirlo.

- **AW1 · Los hitos de activación del docente**, del lado del servidor y en una tabla propia (migración, aditiva):
  - registro (con su canal y sus UTM, que ya se capturan con `canal=meta`);
  - primera materia;
  - primer alumno;
  - primera tarea mandada;
  - primera entrega de un alumno;
  - **activado** (el criterio de verificación que ya usa `/admin/embudo`; reutilizarlo, no inventar otro);
  - primer pago.

  Son idempotentes: cada hito una sola vez por docente. Hay un script para reconstruirlos sobre los datos existentes en staging.
- **AW2 · `/admin/embudo` por canal y por semana de registro:** la conversión entre cada par de hitos. El admin carga el gasto de la semana a mano (una tabla chica) y ve el **costo por registro, por profe activado y por pago**.
- **AW3 · El píxel de Meta y la API de conversiones.**
  - El píxel solo en las páginas públicas (`/profes`, `/precios`, `/sign-in`), nunca en pantallas con datos de alumnos.
  - Server-side, los eventos `CompleteRegistration` (registro), `StartTrial` o personalizado (activado) y `Purchase` (pago), con el email **hasheado** (SHA-256) y un `event_id` compartido para no duplicar con el píxel.
  - **Válvula:** sin `META_PIXEL_ID` y `META_CAPI_TOKEN` no se carga ni se manda nada.
  - Un aviso de cookies simple en las páginas públicas, si no existe, y la política de privacidad actualizada con un texto para que Mauro lo apruebe.
  - **Nunca se mandan datos de alumnos:** solo eventos del docente.
- **Aceptación:**
  - tests de idempotencia y de la válvula;
  - un e2e: registro con `?utm_source=meta`, después materia, alumno y tarea, y los hitos aparecen en `/admin/embudo`;
  - con la API de conversiones en modo de prueba (`test_event_code`) solo si Mauro cargó las variables; si no, [BLOQUEADO] con la lista exacta.

## AX · Calidad en otras materias
**Para qué:** el verificador de AS0 solo se midió con matemática. Las profes de otras materias son la mitad del mercado.

- **AX1 · El set:** 100 preguntas generadas de **Lengua (comprensión y gramática), Historia, Biología, Física e Inglés**, 20 por materia, de secundario y del ingreso. Etiquetadas con el juez (Opus) más la revisión de qa: clave mal, más de una correcta, contenido falso, fuera del temario, nivel inadecuado.
- **AX2 · Medir** con el verificador de AS0 (Sonnet) prendido: el % por materia y el tipo de error.
- **AX3 · Ajustar** `lib/education-context.ts` y el verificador por materia (por ejemplo: en Inglés, que la consigna y la explicación vayan en castellano y el contenido en inglés; en Historia, fechas y causas verificables). Se mide de nuevo. **Meta: < 2 % de errores en cada materia.**
- **AX4 ·** `docs/calidad/otras-materias-2026-12-07.md`, con la tabla antes y después y lo que no llegó a la meta.
- **Tope:** USD 8.

## AY · Que la profe vuelva cada semana
**Para qué:** `/profes` promete «cada lunes ves quién practicó y qué tema le falta a cada uno».

Ya existen `/api/cron/aviso-semanal` (lunes 12:00 UTC) y `/api/cron/mails-docente`. Partir de ahí.
- **AY1 · El resumen del lunes**, en la app y por mail:
  - en la app, una tarjeta en «Hoy» los lunes;
  - por mail, el resumen con «quién practicó», «quién no entró», el tema más flojo por alumno o por curso, «rinde en N días» y **un solo botón**.
  - Perfil particular, por alumno; perfil curso, una línea por curso (como «Esta semana» de AT2).
  - El docente puede darse de baja de ese mail con un clic.
- **AY2 · Los alumnos que no entraron:** a las 48 horas de una invitación sin entrar, un aviso en la campanita del docente: «Lucía todavía no entró», con «Mandarle el link» (WhatsApp con el mensaje armado). No se le escribe al alumno.
- **AY3 · Examen cercano:** 7 y 2 días antes de la fecha de un alumno, un aviso al docente: «Juan rinde el viernes y le falta X», con «Mandarle práctica de eso».
- **Válvulas:** todo mail queda detrás de `MAESTRIA_MAILS_ACTIVOS` (apagado) y de una variable nueva por tipo de mail. Los textos completos van al informe para que Mauro los apruebe; se mandan **solo a `ADMIN_EMAILS`** para que los vea en su bandeja.
- **Vercel Hobby:** ojo con el límite de crons (ya hay 3); juntar en uno si hace falta.

## AZ · La experiencia del alumno
**Para qué:** hasta ahora todo se miró desde la docente.

- **Personas nuevas:**
  - **Valen**, 13 años, 1.º año: celular viejo, primera vez, entra como invitado desde el WhatsApp de la profe.
  - **Sofi**, 17 años, prepara el ingreso: practica sola de noche.
- **AZ1 · La primera vez del alumno** (invitado y con cuenta): 3 pantallas cortas o globos, qué es esto, dónde están las tareas, cómo pedir una pista. Se puede saltear y no vuelve.
- **AZ2 · Mi progreso por tema:** el alumno ve, por tema, «bien», «regular» o «a reforzar», sin nota, con «Practicar esto» y de dónde sale (tareas o práctica, como AO3). Con cuenta, también la práctica por su cuenta.
- **AZ3 · Instalable en el celular:** ya existen `app/manifest.ts` y los íconos. Verificar que Chrome de Android ofrezca instalarla, que abra en `/aulas` y que el invitado no pierda la sesión al abrirla instalada. Un «Agregala a tu pantalla de inicio» discreto, una sola vez, después de la primera tarea.
- **AZ4 ·** Valen y Sofi, de punta a punta en 390 px y con la IA real: entrar, hacer la tarea con una pista y ver su progreso. Video en `docs/capturas/az4/`.

## BA · Robustez y costos
- **BA1 · Alerta de gasto:**
  - un cron diario (o el que ya existe) suma `ai_usage_log` del día;
  - si supera **US$ 2**, manda un mail a `ADMIN_EMAILS`;
  - sumarlo también a `/admin/embudo` como «Gasto de IA por día» y «por docente activo».
- **BA2 · Tope de IA por docente, en modo observación:** calcular cuánto gasta cada docente por día y marcar a los que pasen un umbral (US$ 0,50 por día). **No se bloquea a nadie:** es un cambio de cupo y lo decide Mauro. El informe propone los topes por plan con los números.
- **BA3 · Si fallan los dos proveedores:** un mensaje claro al docente («La IA no responde ahora; probá en unos minutos. Mientras tanto, podés armar la tarea con tu banco») y al alumno (la pista no aparece, sin error). Tests con los dos proveedores simulados caídos.
- **BA4 · Sentry:** que los errores de IA lleguen agrupados por uso y proveedor, y que no se manden datos de alumnos (revisar `beforeSend`). Las reglas de alerta de Sentry las configura Mauro; dejar los pasos en el informe.

## BB · Traer lo que la profe ya tiene
- **BB1 · De mis exámenes viejos al banco:**
  - el docente sube un PDF, un Word o una foto de un examen;
  - la IA extrae las preguntas (con la misma lectura de archivos de AJ y AG) y las propone, editables, con el tema del temario sugerido;
  - las que se aceptan van al banco de AP3, **pasando por el verificador de AS0**;
  - las preguntas abiertas quedan como respuesta corta.
- **BB2 · Importar de Moodle:** ya hay GIFT (`lib/gift-validar.ts`). Sumar **XML de Moodle**, al banco, con vista previa y los errores por pregunta.
- **BB3 · Google Forms:** necesita OAuth con el permiso de Forms en el proyecto de Google de Mauro. **Solo diseño y un exportador a un formato que Forms pueda importar a mano**, si existe alguno. Si no, [BLOQUEADO] con lo que haría falta.
- **Tope:** USD 3.

## BC · Escuelas e institutos (solo diseño y un primer corte)
- **BC1 · El diseño** (`docs/diseno/instituciones.md`):
  - quién paga, quién administra y cómo se suman los docentes;
  - las materias compartidas entre docentes de la misma cátedra;
  - el panel de coordinación (qué cursos usan la app, entregas por curso, temas flojos de toda la escuela, sin notas individuales);
  - la privacidad (qué ve la coordinación y qué no);
  - qué del modelo actual se reutiliza;
  - **las preguntas que Mauro tiene que decidir**, en una lista.
- **BC2 · Primer corte detrás de una válvula** (`MAESTRIA_INSTITUCIONES=1`, apagada): las tablas de institución y miembros (migración aditiva), invitar a un docente con un link y una página de coordinación de solo lectura con datos ficticios en staging. **Sin precios ni planes:** eso lo decide Mauro.

---

## Cierre de las etapas
Al terminar BC, o al llegar al tope o al cupo, el informe general `docs/informes/loop-2026-12-07.md` suma:
- una sección por tanda nueva;
- las migraciones en orden;
- **todas las variables nuevas, con su estado** (apagada o qué valor);
- los textos para aprobar (mails, privacidad, cookies);
- el gasto;
- las decisiones del lead.

Y `docs/roadmap.md` queda al día.
