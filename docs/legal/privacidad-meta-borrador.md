# Política de privacidad · sección nueva sobre Meta (BORRADOR para que Mauro apruebe)

Se muestra en `/privacidad` solo cuando `META_PIXEL_ID` está cargado. El texto vive en `lib/textos.ts` (`PRIVACIDAD_META`); si se cambia acá, hay que cambiarlo allá.

## Píxel de Meta, cookies y medición de anuncios

Si llegás a MaestrIA desde un anuncio de Facebook o Instagram, usamos el píxel de Meta para saber cuántas personas llegan, miran los precios o se registran. El píxel solo funciona en las páginas públicas de entrada (/profes, /precios e ingreso), nunca dentro de la aplicación ni en pantallas con datos de alumnos.

El píxel se carga únicamente si aceptás la cookie. Tu elección se guarda en una cookie propia, llamada maestria_cookies, durante 180 días. Si rechazás, no cargamos nada de Meta. Podés cambiar de idea borrando las cookies de tu navegador: el aviso vuelve a aparecer.

Cuando un docente se registra, activa su prueba o paga, enviamos ese hecho a Meta desde nuestro servidor (API de conversiones) junto con su email convertido en una huella irreversible (hash SHA-256). Meta no recibe el email en claro. Lo usamos para medir si los anuncios funcionan, no para otra cosa.

Nunca enviamos a Meta datos de alumnos: ni nombres, ni respuestas, ni resultados, ni nada que salga de un aula.

## Para decidir (Mauro)
- Aprobar o ajustar el texto antes de prender `META_PIXEL_ID` en producción.
- Actualizar `LEGAL_LAST_UPDATED` en `lib/legal-config.ts` cuando se publique.
