# Tanda L18 · La alumna de «Me preparo solo» y del portal (27/12, 08:42)

Sale de la vuelta de ux-ui por el lado de la alumna, hecha después de L13.1 y L16, en `loop9/pre` (:3100, a 390 y 1280). Rama `loop9/pre`, sin migraciones ni IA. Los textos nuevos van en Borrador (L18).

## Decisiones del consejo
- **C395:** entran las trabas 1, 2, 4, 6, 7 y 8, que son de A. La 3 («Flojo» en Mi progreso), la 5 («Dominio por tema») y el punto doble del informe del diagnóstico son de B: van a `para-equipo-b.md`. Para la 3, primero se confirma que B ya la tiene en su rama.
- **C396 (traba 2):** si ya no queda cupo, la línea explica el motivo y manda a Mi progreso. No suma texto del pase ni de precios: eso ya lo dice la caja de abajo.
- **C397 (traba 7):** «Qué cambió» con todo saliendo de «sin datos» se convierte en una sola línea con acción. Lo demás del avance no se borra, solo se reordena: «Lo que ya sabés» desaparece mientras esté vacío y la tarjeta de Google baja debajo de «Cómo vas en cada unidad».

## Ítems
- **L18-a · La semana del final, «Para hoy» y los ajustes de la materia** (`components/autodidacta/semana-del-final.tsx`, `app/(app)/autodidacta/[id]/page.tsx` y los componentes de su encabezado).
  - **Sin pase y sin temas a reforzar** la caja dice «hoy, practicá de todo el programa» y suma «Practicar de todo el programa». **Sin resultados**, no hay caja: el «Faltan N días» va en «Para empezar».
  - **«Para hoy»** siempre tiene una acción. Si hay cupo, «Hacer el repaso de hoy». Si no, la línea de C396.
  - **Encabezado:** arriba queda solo la fecha. Lo demás («Cambiar el nombre», «Editar los temas», «Sumar temas», «Agendar») va después de «Para hoy», en un `<details>` llamado «Ajustes y calendario». El aviso de volver a agendar sale solo si cambió la fecha.
  - **Criterio de aceptación:**
    - Tests de los tres casos de la semana del final: con temas a reforzar, sin temas y sin resultados.
    - «Para hoy», con cupo y sin cupo.
    - El orden del encabezado.
- **L18-b · Crear la materia escribiendo los temas, y sin conexión** (el formulario de alta de «Me preparo solo», el armado de la práctica y la entrada del portal).
  - Los temas escritos se leen solos al salir del campo. Si quedó texto sin usar, el aviso dice «Tocá «Usar estos temas» para seguir.».
  - Sin red, en vez de «No se pudo armar…» o «No pudimos entrarte», el mensaje dice «No hay conexión. Revisá tu internet y probá de nuevo.». Va en `lib/`, en una ayuda chica que distinga una falla de red de un error del servidor.
  - **Criterio de aceptación:** tests de los dos casos de los temas, y de un `fetch` que falla por la red contra uno que devuelve 500.
- **L18-c · El avance sin repetirse** (`QueCambio`, el bloque «Lo que ya sabés / a reforzar» y la ubicación de `GuardarProgreso` en la materia del portal y en la de la cuenta).
  - Sale todo de «sin datos»: «Con tu práctica, para reforzar: X, Y y Z.», con «Practicar estos temas».
  - «Lo que ya sabés» no se dibuja mientras esté vacío.
  - `GuardarProgreso` baja debajo de «Cómo vas en cada unidad».
  - **Criterio de aceptación:** tests de cada uno. «Practicar estos temas» arma la práctica con esos temas: mirá cómo lo hace «Repasar lo que hay que reforzar».

## Revisión (27/12)
La revisión no encontró bloqueantes.

**C398, ajustes:**
- **L18-a:**
  - Sin cupo en la semana del final, la caja no invita a practicar.
  - En la semana del final, «Para hoy» no repite el botón de la caja.
  - El aviso de volver a agendar va junto a la fecha, fuera del plegado.
- **L18-b:**
  - Al salir del campo no se pisa una lectura que ya existe ni se remonta el archivo.
  - Si el texto está todo en un renglón, el aviso dice lo que falta.
  - Un `TypeError` cuenta como «sin red» solo si su mensaje es de red.
- **L18-c:** la región viva envuelve solo el texto y no se ofrece practicar temas que ya no están.

**Para Mauro:** con el botón «Agendar» dentro de «Ajustes y calendario», quien pone la fecha por primera vez ya no ve la invitación a agendar. ¿Lo sacamos afuera junto a la fecha?
