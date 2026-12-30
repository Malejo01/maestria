# Trabajo continuo · los dos equipos no se paran (pedido de Mauro, 30/12, 00:08)

> «Estos dos equipos deberían realizar sus tareas y proactivamente seguir buscando tareas para realizar siguiendo la guía del roadmap, yo esté o no esté.» — Mauro

**Esta regla es permanente** y vale para los leads de A (`MalejoMath`) y de B (`MaestrIA-B`), encima de [reglas-equipo.md](reglas-equipo.md). Mauro entra de vez en cuando; cuando vuelve, Claude (en su chat) le dice qué pasos manuales hacer. **Nadie espera a Mauro para seguir.**

## 1. Nunca terminar el turno esperando
El 29/12 los dos equipos estuvieron parados de 14:56 a 00:00: terminaron el turno con preguntas para Mauro y una PR esperando el merge. **Eso no vuelve a pasar.**

- **Esperar un merge, un deploy, una migración o una variable no frena:** apilá la rama siguiente sobre la anterior (`loopB3/eqe6` sobre `eqe5`, etc.), dejá la PR lista y seguí.
- **Una pregunta para Mauro no frena:** anotala en «Para Mauro» del informe con tu opción recomendada y:
  - si es **reversible y sin riesgo** (texto en Borrador, opción por defecto, detrás de una variable apagada), **implementá la recomendada** y marcala «tomada por el lead, se revierte con un commit»;
  - si es **irreversible, legal, de plata o toca producción**, saltá ese ítem y pasá al siguiente.
- **Esperar a un teammate no frena:** mientras tanto, revisá, escribí tests, o preparás la próxima tanda.
- **Solo terminás el turno** si aparece el límite de uso de Claude, o si Mauro lo pide. Antes, dejá en el informe «Retomar desde: …».

## 2. Despertador
Si en tu sesión existe `CronCreate`, `ScheduleWakeup` o `/loop`, **programá un aviso cada 30 minutos** con este texto:
> «Despertador del loop: si no estás trabajando en nada, leé docs/tandas/trabajo-continuo.md (rama tanda-bj/00-encargo), tomá lo siguiente de la cola y seguí.»

Si no existe ninguna de las tres, escribilo en el informe para Mauro: Claude le propone otra forma de despertarte.

## 3. De dónde sale el trabajo, en este orden
1. **Lo que encargó Mauro** en la rama `tanda-bj/00-encargo` y no está hecho: decisiones `decisiones-mauro-*.md` (las más nuevas primero), [despues-de-l48-2026-12-29.md](despues-de-l48-2026-12-29.md) (M1–M4) y [publicidad-enero-2027.md](publicidad-enero-2027.md) (N1–N10). `git fetch origin tanda-bj/00-encargo` al empezar cada tanda.
2. **Lo que venden los anuncios del 11/1** (N6), hasta el 15/1:
   - **A:** H1 (píxel y embudo), H2 (recorrido completo de un docente nuevo, reproducido en staging), H4 (`/profes` y `/profes/a1–a3`), K1–K4, M2 (`/alumnos`), después L60 (K20) y desde el 18/1 LTI 1.3 para Moodle y notas a planilla.
   - **B:** sus EQE pendientes, J11 (otro intento a un solo alumno, aviso de cambio de fecha, «Ver como alumno» con un curso real), la accesibilidad y el rendimiento del alumno; desde el 11/1, Sentry y CSP (BS5) y partir `lib/textos.ts`.
3. **`docs/roadmap.md`**: lo que figura como pendiente o «Lo que sigue» y no está tomado.
4. **Una vuelta de ux-ui** por los recorridos que van a ver los anuncios: docente particular desde `/profes`, autodidacta desde `/alumnos`, alumno del instituto del piloto desde `/i/jean-piaget`, a 390 y 1280 px. Lo alto que encuentre es la tanda siguiente.
5. **Deuda técnica y calidad:** tests que faltan, e2e de los recorridos de arriba, rendimiento (LCP en celular), accesibilidad AA, errores de Sentry de staging.

Cuando la cola se vacía, el lead **arma la tanda siguiente** con lo que sale de 3, 4 y 5 (archivo `docs/tandas/tanda-<id>-<fecha>.md`, con archivos, aceptación y verificación) y la corre. No se pide permiso para armar una tanda.

## 4. Quién toca qué
- A y B siguen con su reparto de archivos. Si lo siguiente de uno toca archivos del otro, lo deja en `para-equipo-b` / `para-equipo-a` y toma otra cosa.
- Una PR por integración, no una por ítem (Vercel y minutos de Actions): juntá varios ítems en `loop*/integracion` o `loopB3/integracion`.

## 5. Lo que sigue prohibido, aunque nadie mire
- Escribir en producción (Neon, Vercel, Mercado Pago, mails a gente real). Las migraciones de producción y las variables de Vercel las hace Claude con el OK de Mauro.
- Mergear a `main`: lo hace Mauro.
- Gastar en IA fuera del tope de la tanda. Los e2e van sin IA real.
- Datos reales en staging, en capturas o en el repo (es público). `.env*` nunca se sube ni se imprime.
- El píxel nunca se carga para alumnos ni invitados (C16).

## 6. Lo que deja cada lead para cuando vuelve Mauro
Al final de cada ítem, en el informe del loop, arriba de todo y en corto:
- **PRs listas para mergear**, en orden y con lo que hay que correr después (migraciones, variables).
- **Decisiones que tomaste vos** con la recomendada (se revierten con un commit).
- **Lo que solo puede hacer Mauro**, en una lista numerada.
- **Retomar desde:** el próximo paso.
