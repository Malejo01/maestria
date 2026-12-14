# LS102 · capturas de los cambios visuales del día

Todas a 390 y 1280 px (sufijo `-390` / `-1280`), contra staging con datos ficticios y la IA simulada. Las respuestas de la API que se fuerzan (500, tips, errores que se repiten, materias sin programa) se simularon con `page.route`; no se escribió nada en la base.

- `1-carga-fallida-*`: «Reintentar» es ahora un botón de verdad en `CargaFallida` (LS89), con el ícono, el título y el detalle con tokens. Se forzó un 500 en `/api/user/tips` (pestaña «Mis tips»). Cambió porque antes era un enlace de texto sin tamaño táctil.
- `2a-tips-frente-*` y `2b-tips-dorso-*`: la tarjeta de tips por los dos lados (LS93): frente con materia y tema, dorso con el tip y «Tocá para volver». Cambió porque pasó a tokens (`text-texto`, `text-flojo`) y los textos de «Tocá para ver/volver» salen de `lib/textos.ts`.
- `3a-weak-points-*`: chips de «Errores que se repiten» (`weak-points-section`) con el modal de un tema abierto. Cambió porque el color de los chips y las insignias usa `text-flojo` y `bg-flojo-fondo` en lugar de las clases viejas (LS96/LS100d, mismo valor).
- `3b-mis-materias-*`: chips «Completá nivel y año» y «Sin programa» de `mis-materias`. Cambió por lo mismo (LS96): `text-flojo` sobre `bg-flojo-fondo`, contraste 4,5 o más. Se forzó nivel y año vacíos en una materia y sin unidades en otra. Los datos son de las corridas E2E de staging.
- `4-quiz-engine-explicacion-*`: pregunta respondida mal en `quiz-engine`, con las explicaciones que dejaron de ser `text-foreground/80` (grises apagados) y pasaron a `text-texto` (LS50/LS96). Cambió porque con la opacidad el contraste sobre fondo de estado no llegaba a 4,5. Las opciones apagadas de arriba son las no elegidas: eso no cambió.
- `5-abriendo-la-revision-*`: el aviso «Abriendo la revisión…» (LS87b) mientras baja la pantalla de revisión. Se forzó demorando 6 s los módulos de `_next/static/chunks`. Cambió porque antes el panel quedaba vacío hasta que cargaba.

Notas: en algunas capturas aparece el indicador de Next («Compiling…» o la «N») porque es el dev server; no es de la app.

Agregadas después (LS103):

- `6-ver-la-demo-armando-*` (rehecha con LS103b: ya no se sale de la tarjeta a 390 px, parte en dos líneas): el botón «Ver la demo» mientras arma el ejemplo: ahora con el estilo tenue del sistema (fondo `accion-tenue`, texto `text-texto`) en vez de quedar deshabilitado y apagado, y el texto largo parte la línea. Se forzó con `page.route` demorando el POST de `/api/teacher/ejemplo` y abortándolo: no se creó ninguna demo. Docente de prueba `stg-ls102-demo`.
- `7-primeros-pasos-*`: la lista «Tus primeros pasos» con los números pendientes con borde (`accion-tenue-borde`) para que se vean sobre el fondo, y sin el «N de 5» repetido arriba a la derecha (lo dice la barra con `aria-valuetext`). Es una captura del recuadro de la lista, no de la pantalla entera.
