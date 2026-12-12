# LS462 · Captura nueva de «Tus primeros pasos» para la ayuda (12/12/2026)

- **Captura:** `public/ayuda/primeros-pasos.png` (390 × 844, modo claro, la misma medida que las demás de la ayuda). Se sacó con `scripts/capturas.mjs` contra el dev server de staging en :3000, entrando por el ingreso de desarrollo como una docente ficticia recién creada («Zeta Docente LS462», `stg-ls462-docente`, sin datos). Se ve «Tus primeros pasos · 0 de 5», «Cinco pasos para empezar», el paso 1 abierto con **Mostrame dónde** y **Probar con una materia de ejemplo**, y el paso 2. Sin nombres reales.
- **Enlace:** `content/ayuda/cargar-el-programa.md`, justo después del párrafo de la materia de ejemplo, con el alt «Tus primeros pasos: la lista de cinco pasos, con el primero abierto, «Mostrame dónde» y «Probar con una materia de ejemplo»».
- **Borrado:** `public/ayuda/arranque.png`. Ya nada la usaba: el único enlace estaba en este artículo y lo había sacado LS461 (en esta rama el artículo todavía tenía la versión vieja; tomé el texto de la sección tal cual de 7c6d02cf para que el merge no choque).
- **Limpieza:** la docente ficticia se borró de staging al terminar.
- **Tests:** `lib/ayuda.test.ts` y `tests/xss.test.ts` (61 tests) en verde con `--maxWorkers=2`. No hay un test que valide el alt de las imágenes de la ayuda más allá de lo que parsea `lib/ayuda.ts`.
- **Aviso:** para sacar el archivo del árbol usé `git rm --cached`, que dejó el borrado de `arranque.png` en el índice (staged). No hace falta deshacerlo: el commit lo toma igual.
