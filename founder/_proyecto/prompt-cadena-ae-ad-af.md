# Mensaje de arranque · cadena AE → AD → AF de MaestrIA (29/11, todo el día)

Para pegar en una sesión nueva de Claude Code, en la terminal de Antigravity, parado en `C:\Programacion\Math Malejo\MalejoMath`. Sirve también para **retomar** si la sesión se corta: es el mismo mensaje.

**Antes de pegarlo:**
1. Los tres archivos están en `docs/tandas/` sin commitear (los dejó Claude): `tanda-ae-2026-11-28.md`, `tanda-ad-2026-11-28.md` y `tanda-af-2026-11-29.md`. No los borres.
2. `.env.staging.local` presente y la branch de staging de Neon despierta.
3. PC enchufada y sin suspensión.
4. **Al pegarlo aprobás hasta USD 0,20 de Gemini en staging en toda la cadena** (AE 0,05 · AD 0,10 · AF 0,05).

```
Cadena AE → AD → AF de MaestrIA. Sos el lead de tres tandas que corren una tras otra.

1. git fetch origin y git checkout main && git pull. main ya tiene AA + AB + AC (#180) y la migración 050 está en producción.
2. Leé completos: CLAUDE.md, docs/roadmap.md, docs/informes/tanda-ac-2026-11-28.md y las tres tandas: docs/tandas/tanda-ae-2026-11-28.md, docs/tandas/tanda-ad-2026-11-28.md y docs/tandas/tanda-af-2026-11-29.md.
3. Orden: AE completa (AE1 a AE5) → AD (AD0 a AD4; AD5 se saltea, lo cubre AF) → AF (AF0 a AF7).
4. Base: AE sale de main. AD y AF salen de la rama de integración de la tanda anterior (tanda-ae/integracion, después tanda-ad/integracion) y sus PR apuntan a esa rama. Al final, una rama cadena-ae-af/integracion con las tres tandas juntas y UNA sola PR contra main.
5. Commiteá cada archivo de tanda en la primera rama de su tanda (solo ese archivo).
6. Una rama y una PR por ítem, con npm test y npm run build en verde. Ningún merge a main.

Reglas duras: nada contra producción (siempre npm run dev:staging y --env=staging; prod solo lectura donde se pide); migraciones desde la 051, solo en staging y con válvula; no cambiar precios, planes ni cupos; datos ficticios; nunca imprimir secretos ni tocar .env*. Gemini en staging: los topes de cada tanda (total USD 0,20), cada llamada anotada. A las 2 fallas o 2 horas en un ítem: [BLOQUEADO] y seguí. No pares a preguntar: ante la duda, lo más simple que falle cerrado, anotado en el informe.

Un informe por tanda en docs/informes/ (tanda-ae-2026-11-28.md, tanda-ad-2026-11-28.md, tanda-af-2026-11-29.md) y uno general docs/informes/cadena-ae-af-2026-11-29.md con: las PR, las migraciones nuevas con su comando para producción en orden, el gasto de Gemini y los pasos manuales de Mauro. El avance va en docs/informes/cadena-ae-af-2026-11-29.md: si existe, retomá desde donde quedó. Al cerrar AF, actualizá docs/roadmap.md y terminá.
```

**Qué vas a encontrar al final:** una PR contra `main` con las tres tandas, las migraciones nuevas (051 en adelante) para correr en producción en orden, y el informe general con los pasos manuales.
