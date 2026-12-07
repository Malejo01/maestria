# Política de privacidad · sección nueva sobre Meta (BORRADOR para que Mauro apruebe)

Se muestra en `/privacidad` solo cuando `META_PIXEL_ID` está cargado. El texto vive en `lib/textos.ts` (`PRIVACIDAD_META`); si se cambia acá, hay que cambiarlo allá.

## Apéndice: Meta

(Va al final de `/privacidad`, después de la sección 6, para no mover la numeración.)

Si llegás a MaestrIA desde un anuncio de Facebook o Instagram, usamos el píxel de Meta para saber cuántas personas llegan, miran los precios o se registran. El píxel solo funciona en las páginas públicas de entrada (/profes, /precios e ingreso), nunca dentro de la aplicación ni en pantallas con datos de alumnos.

El píxel se carga únicamente si aceptás la cookie. Tu elección se guarda en una cookie propia, llamada maestria_cookies, durante 180 días. Si rechazás, no cargamos nada de Meta. Podés cambiar de idea con el botón de más abajo: el aviso vuelve a aparecer y tu elección se actualiza.

Cuando te registrás como docente, activás tu prueba o pagás, le enviamos ese hecho a Meta desde nuestro servidor (API de conversiones) junto con tu email convertido en una huella irreversible (hash SHA-256). Meta no recibe tu email en claro. Solo lo hacemos si aceptaste las cookies al registrarte (o aceptaste después y lo guardamos en tu cuenta); si rechazaste, no enviamos nada. Lo usamos para medir si los anuncios funcionan, no para otra cosa.

Nunca enviamos a Meta datos de alumnos: ni nombres, ni respuestas, ni resultados, ni nada que salga de un aula.

## Para decidir (Mauro)
- Aprobar o ajustar el texto antes de prender `META_PIXEL_ID` en producción.
- Actualizar `LEGAL_LAST_UPDATED` en `lib/legal-config.ts` cuando se publique.
