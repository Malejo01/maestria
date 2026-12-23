# Decisiones de Mauro del 22/12 (sobre «Para Mauro» de loop7 y CU3/CX4)

Mandan sobre lo que el consejo dejó abierto. Van a `loop7` (equipo A), salvo lo que dice «equipo B».

| # | Tema | Decisión |
|---|---|---|
| E1 | Precios de lista de los pases del instituto | **$10.000** (una materia por mesa), **$18.000** (todas mis materias de esta mesa), **$25.000** (cuatrimestral). Con el 40 % del instituto: $6.000, $10.800 y $15.000. Solo como valores de las variables en los pasos de Mauro; el código no los trae escritos. |
| E2 | Fin del piloto gratis | **15 de marzo de 2027** (variable). Los textos que dicen «12/3/2027» o «hasta el 12 de marzo» pasan a usar la fecha de la variable. |
| E3 | Pozo diario de IA de invitados | **USD 10 por día** (`AI_GUEST_DAILY_BUDGET_USD=10`, en los pasos de Mauro). |
| E4 | Altas por hora desde una misma conexión (portal de instituto) | **150 por hora**. Si COM1 ya dejó otro número, se ajusta a 150. El tope por invitado y por hora no cambia. |
| E5 | P3-18, la cookie de un día con el nivel por tema | **Sí:** se suma la frase a la política de privacidad (`app/(app)/privacidad/page.tsx`, 2.3): «Al practicar guardamos en tu navegador, durante un día como máximo, tu nivel por tema para mostrarte qué cambió.» y entra P3-18. |
| E6 | Aviso por mail cuando se publica la materia pedida (COM8) | **Prenderlo:** en los pasos de Mauro, la 083 y `MAESTRIA_AVISO_MATERIA_PUBLICADA=1` (y `MAESTRIA_MAILS_ACTIVOS=1` con Resend, si no están). |
| E7 | A quién ve la docente en el seguimiento del curso | **Solo a quien entra con Google y acepta compartir**, como está. |
| E8 | Texto de la invitación a la docente | **«Quien administra el instituto en MaestrIA va a ver el conjunto de tus cursos…»**, sin nombrar a la coordinación. |
| E9 | Vocabulario de niveles (CU3) | **Opción A: el mismo para todos, «Bien / Regular / Flojo / Sin datos».** Cambian `CHIP_TEMA.dominado` → Bien, `PROGRESO_POR_TEMA` («A reforzar» → Flojo, «Poca práctica» → Sin datos), `RESULTADO_DEL_DIAGNOSTICO.marcaReforzar` → Flojo, y «Tu avance» (P3-17) usa «para reforzar» → «en Flojo». La función `A_REFORZAR` no cambia de nombre. Cursos: «Mis cursos» y «Cursos del instituto» quedan igual. Achicar la lista del test. |
| E10 | Pista con más esfuerzo (CZ5c) | **No:** `MAESTRIA_ESFUERZO_PISTA` queda como está. Se vuelve a medir con datos del piloto. |
| E11 | Coordinación que da clases | **Sí arma sus propios cursos**, como cualquier docente del instituto. |
| E12 | Textos en Borrador (`docs/calidad/textos-para-aprobar-2026-12-22.md`) | **Los 138 sin ⚠ quedan aprobados.** Los 34 con ⚠ los revisa Mauro: esperar su respuesta antes de publicarlos; si `loop7` sale antes, que salgan con lo que diga Mauro o queden como están si no respondió. Aplicar E1/E2/E9 a los que correspondan. |
