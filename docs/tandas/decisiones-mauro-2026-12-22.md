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

## E13 · Los 34 textos con ⚠ y los detalles (respuesta de Mauro, 22/12 21:49)
Mauro aprobó **los 34 textos con ⚠ tal como figuran en su doc de revisión**, que ya tiene aplicados E1, E2 y E9:
- las fechas del piloto dicen **15/3/2027** («hasta el 15/3/2027», «Vale hasta el 15 de marzo de 2027»; salen de la variable, no escritas a mano);
- COM5 dice «El 1 de febrero tenés 4 más» / «El 1 de febrero tenés 1 más» (en vez de «Tenés 4 más el 1 de febrero»; el mes sale del cálculo).

Y aprobó **los seis detalles**:
1. Para el invitado que quiere el pase queda una sola frase: «Para sacar el pase, entrá con tu cuenta de Google. Lo que practicaste viene con vos.» (sale `topeDelBasico.paraElPase` y usa la de `caja.invitado`).
2. «Tu avance» dice «2 temas en Flojo» en vez de «2 para reforzar» (E9).
3. El pase de una materia en Mercado Pago muestra la fecha calculada («hasta el 22/2/2027» = examen + 7 días), no «hasta el examen + 7 días».
4. En el portal queda «No rendí»; en la cuenta, «Todavía no rendí» (como está).
5. En el informe, el porcentaje con espacio: «48 % de aciertos».
6. El informe dice «Prácticas por estudiante» en vez de «por alumno».

Con E13 no queda ningún texto de `docs/calidad/textos-para-aprobar-2026-12-22.md` pendiente de Mauro.
