# PsicoAvance · horarios y app

La app (PWA) está publicada en `docs/` (GitHub Pages): `https://luzzitomas9-svg.github.io/horarios-psico/`.
Se genera desde el código de la app (`npm run build`, carpeta `dist/`). `agenda-supabase.sql` crea la base de la agenda compartida.

## Horarios Psicología UBA → JSON

Baja los horarios públicos de cursada de `academica.psi.uba.ar` (Ope154 / Ver154),
y si cambió algo que importa (día, hora, aula, docente, observaciones, comisiones; no vacantes)
publica una versión nueva en `docs/horarios.json` con `version` y la lista de `cambios`.

La app de avance académico lee ese archivo desde GitHub Pages:
`https://<usuario>.github.io/horarios-psico/horarios.json`

- Corre una vez por día (GitHub Actions, `.github/workflows/horarios.yml`) y se puede lanzar a mano.
- Pausa de 2 s entre pedidos y User-Agent identificable. El `robots.txt` del sitio pide no rastrear `/Psi/`:
  la idea es una sola consulta diaria; lo ideal es pedir autorización a sistemaacademico@psi.uba.ar.
- Local: `cd scraper && pip install -r requirements.txt && python scraper.py --salida ../nuevo.json && python publicar.py ../nuevo.json ../docs/horarios.json`
