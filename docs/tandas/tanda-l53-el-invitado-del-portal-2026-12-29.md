# Tanda L53 · El invitado del portal, de punta a punta · 29/12

Sale del recorrido de ux-ui por `/i/instituto-demo`. Lo hizo sin cuenta, de la portada al cuestionario, cerrando la pestaña, volviendo y después creando la cuenta. Las preguntas se simularon con 10 reales del banco, así que el servido real del banco quedó sin probar. El guardado y el traspaso sí son reales. Los datos `eqa-ux53-` ya se borraron. No se usó IA. Las capturas están en `ux53/`.

Al cerrar y volver en el mismo navegador se conservan el nombre, la materia, el avance por tema y el cuestionario a medias. Desde otro celular se pierde todo, y eso está avisado.

| # | Qué pasa | P | Qué se hace | Dueño |
|---|---|---|---|---|
| C650 | En «¿Empezar de nuevo…?», el botón principal «Seguir como …» no se ve: blanco sobre fondo claro. El único que se ve es el que borra. `alert-dialog.tsx` le suma la variante outline | P1 | En `confirmar-accion`, con `cancelarComo="principal"`, usar `AlertDialogPrimitive.Cancel asChild` con el `Boton` del sistema, sin la variante de shadcn. Test de contraste o de clases | prog-l40c |
| C651 | «Salir» promete «podés seguir después», pero en la materia no hay «Seguir». Y «Generar» arranca otro cuestionario y pisa el anterior: con 3 de 10, al volver quedó 1 de 10 | P1 | `useAntesDePracticar` recibe el id `materia-N`, y «Generar» y «Empezar con N» ofrecen seguir o empezar de nuevo antes de pisar | prog-l40a |
| C652 | Al crear la cuenta se pierde el cuestionario a medias: el borrador queda bajo el id del invitado | P2 | Después de un traspaso confirmado, pasar esas claves al id de la cuenta. Nunca con «No soy …» | prog-l40a |
| C653 | El resultado pasa a la cuenta, pero no sale «Progreso recuperado»: `huboTraspasoReal` solo cuenta intentos y grupos | P2 | El traspaso devuelve también los resultados movidos, y cuentan | prog-l40c |
| C654 | Al volver, «Seguí con …» no dice que hay un cuestionario a medias | P2 | «3 de 10 respondidas» (`CUESTIONARIO_EMPEZADO.progreso`) y «Seguir donde estaba» | prog-l40c |
| C655 | Cerrado el resultado, «5 de 10 bien» no vuelve a aparecer en ningún lado | P3 | En la materia: «Última práctica: 5 de 10» | prog-l40d |

Anotado, sin tocar: se pide IA en «Explicar con IA», «Respuesta corta» y «Trabajo práctico». Además, el botón dice «Generar N preguntas» aunque salgan del banco. Eso queda como propuesta para L54, igual que comprobar con la variable prendida que el banco se sirve de verdad.
