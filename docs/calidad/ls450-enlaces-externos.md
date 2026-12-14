# LS450 · Enlaces que salen de la app o abren otra pestaña

## Lo que había

15 lugares con `target="_blank"`, escritos a mano, con distinto rigor: 13 llevaban `rel="noopener noreferrer"`, 2 (`/admin/salud`) solo `noreferrer`. Ninguno avisaba al lector de pantalla que abre otra pestaña (salvo «Ver como alumno», que lo dice a la vista), y solo seis tenían un ícono de pestaña externa. No hay enlaces `href="https://…"` fijos en la app: los externos son siempre WhatsApp (`wa.me`), el link de pago (Mercado Pago) y los links de Sentry en el admin. Moodle y los PDFs no abren pestaña (son descargas). Los `mailto:` están solo en Privacidad y Términos, con la dirección como texto.

## Qué se hizo

- Componente nuevo `components/sistema/enlace-externo.tsx` (`EnlaceExterno`): `target="_blank"` + `rel="noopener noreferrer"` siempre, aviso sr-only «(se abre en otra pestaña)» desde `ENLACE_EXTERNO` en `lib/textos.ts`, e ícono `ExternalLink` del sistema. Opciones: `destino` (suma «WhatsApp, se abre en otra pestaña»), `conIcono={false}` y `sinAviso`. Con `aria-label` propio el aviso se suma a la etiqueta (la etiqueta reemplaza al contenido: sin esto el aviso se perdía en «Ver su link: Ana»). Funciona dentro de `<Boton asChild>`.
- Los 15 lugares usan el componente: precios (2), menú de usuario, botón de WhatsApp, compartir informe, contar cómo le fue, esta semana, ficha de invitación, mis alumnos, opciones de pago, recomendar, resumen de pago, compartir cuestionario, `/admin/salud` (2) y la acción de un aviso (`aviso-item`, solo cuando `externa`).
- Guardia nueva `tests/enlaces-externos.test.ts` (compilador de TS): `"_blank"` solo existe en `enlace-externo.tsx` (que debe tener el `rel` y el aviso), y ningún `<a>`/`<Link>`/`<EnlaceExterno>` con solo texto dice «acá», «aquí», «click», «clic» o «ver más». Y `components/sistema/enlace-externo.test.tsx` (4 casos).

## Decisiones

- Dos botones de WhatsApp (`boton-whatsapp`, `share-quiz-dialog`) ya traen el ícono de WhatsApp: llevan `conIcono={false}` para no tener dos íconos, pero sí el aviso. Si querés el ícono de pestaña también, se saca esa propiedad.
- «Ver como alumno» (menú de usuario) ya dice «Se abre en otra pestaña» a la vista y tiene su ícono: `conIcono={false} sinAviso`, así no se lee dos veces.
- «Hablemos» y «Escribinos para pasar a pago» (precios) no decían adónde van: ahora el aviso lee «WhatsApp, se abre en otra pestaña». El texto visible no se cambió.
- Los links de error de Sentry (`/admin/salud`) quedan sin ícono (son una lista de títulos); el de «Abrir Sentry» lo tiene.
- Los textos de enlace que quedan («Ver su link», «Abrir WhatsApp», «Mandarlo por WhatsApp», «Compartir informe») dicen qué hace el enlace; ninguno es «acá»/«aquí».

## Para Mauro

- Texto nuevo (solo lector de pantalla): «se abre en otra pestaña» y «WhatsApp, se abre en otra pestaña».
- A la vista: los botones que abren WhatsApp o el pago ahora llevan el ícono de pestaña externa (antes solo seis lo tenían).

## Qué mirar en el navegador

Precios (botón «Hablemos»), Mis alumnos (alumno pendiente, «Ver su link»), Hoy → «Abrir WhatsApp», menú de usuario («Ver como alumno»): el ícono no rompe el alto de 44 px ni el ancho en 390 px.
