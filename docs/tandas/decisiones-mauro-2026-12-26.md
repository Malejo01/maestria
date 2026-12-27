# Decisiones de Mauro · 26/12, 22:55

Las tomó Mauro el 26/12 por la noche, con las recomendaciones de los dos equipos. Mandan sobre lo anterior. Los nombres siguen la serie de las del 20/12 (D) y el 22/12 (E).

| # | Decisión | Quién la hace |
|---|---|---|
| **F1** | **El año de cursada:** la invitada del portal genera con el año del programa, igual que el banco (L9-5, opción a). | A |
| **F2** | **Las filas `pending` de `ai_usage_log` se limpian** (LS240). A prepara el script por `db-target`, con `--estimar` y `--env=staging` por defecto. Mauro lo corre contra producción. | A |
| **F3** | **El alumno lee «A reforzar», no «Flojo».** La docente sigue viendo «Bien / Regular / Flojo / Sin datos» (E9 queda así para la docente). El texto nuevo va a Borrador. | B |
| **F4** | **El diagnóstico borrado no le abre la clave al alumno.** Lleva una migración chica: guardar en el intento que fue un diagnóstico. Va con válvula y número siguiente libre (coordinar con A, que puede necesitar la 084 para L11). Mauro la corre. | B |
| **F5** | **Plan Aula en el tope de cursos:** dar de alta a un alumno en una materia sin grupo **se frena**, con un mensaje que diga que llegó al tope de su plan y cómo seguir (nota 1 de B). | B |
| **F6** | **El nivel de un tema se separa por materia:** la ficha, Mis alumnos, «los flojos en estos temas» y el informe a la familia (EQC9.1). | B, en su tercera vuelta |
| **F7** | **El equipo B sigue hasta el jueves 31/12 a las 23:00**, con una tercera vuelta (ver el encargo de B). | B |
| **F8** | **La muestra de calidad del banco (L12.3) contra producción, hasta USD 2:** el script solo lee el banco y no escribe nada. Cuando esté listo y probado en staging, la corre Claude, que no es un agente del loop, y pasa el resultado. | A deja el script; corre Claude |

Además: **«Mezcla» es la fuente por defecto de L11**. Lo decidió Mauro a las 22:45 y está en [loop-2026-12-26-banco-docente.md](loop-2026-12-26-banco-docente.md).
