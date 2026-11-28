# Mensaje de arranque · tanda AE de MaestrIA (28/11, tarde)

Para pegar en una sesión nueva de Claude Code, en la terminal de Antigravity, parado en `C:\Programacion\Math Malejo\MalejoMath`. Sirve también para **retomar**.

**Antes de pegarlo (recomendado, 5 min):** mergeá la PR **#180** en GitHub y cerrá sin mergear las de AC (#172–#179). Así la tanda sale de `main` y no se apila sobre ramas viejas. Si no llegás, igual funciona sobre `tanda-ac/integracion`.

`docs/tandas/tanda-ae-2026-11-28.md` ya está en el repo sin commitear (lo dejó Claude). Al pegarlo aprobás hasta **USD 0,05** de Gemini en staging.

```
Tanda AE de MaestrIA. Sos el lead; trabajá AE1 a AE5 en orden.

1. git fetch origin. Si la PR #180 está mergeada, partí de origin/main; si no, de origin/tanda-ac/integracion y apuntá las PR a esa rama. Si un checkout o pull se queja de archivos sin seguimiento en docs/founder/ o docs/tandas/ que ya están en la rama, borrá esas copias locales y repetí; tanda-ad-2026-11-28.md y tanda-ae-2026-11-28.md no se borran.
2. Leé completos: CLAUDE.md, docs/roadmap.md, docs/informes/tanda-ac-2026-11-28.md y docs/tandas/tanda-ae-2026-11-28.md.
3. Commiteá docs/tandas/tanda-ae-2026-11-28.md en la rama de AE1 (solo ese archivo).
4. Una rama y una PR por ítem, con npm test y npm run build en verde. Ningún merge.

Reglas duras: nada contra producción (siempre npm run dev:staging y --env=staging); migraciones desde la 051, solo en staging y con válvula; no cambiar precios, planes ni cupos; datos ficticios; nunca imprimir secretos ni tocar .env*. Gemini en staging: tope USD 0,05. A las 2 fallas o 1 hora en un ítem: [BLOQUEADO] y seguí. No pares a preguntar: ante la duda, lo más simple que falle cerrado, anotado en el informe.

Avance en docs/informes/tanda-ae-2026-11-28.md (si existe, retomá desde donde quedó). Al terminar AE5, cerrá el informe, actualizá docs/roadmap.md y armá una rama tanda-ae/integracion con todo junto y una sola PR contra la base.
```
