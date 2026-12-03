# gyovaiadam.hu

Statikus oldal, GitHub Pages a main ág `/docs` mappájáról.

- Forrás: `epito/oldalak/*.html` (oldalak) + `epito/sablon.html` (fejléc, lábléc).
- Építés: `python3 epito/epit.py` (a Substack legutóbbi leveleit is frissíti; `--offline` a mentett listából dolgozik).
- A `docs/*.html` generált fájl, kézzel ne szerkeszd. Stílus: `docs/style.css`.
- Helyi előnézet: `python3 -m http.server 8799 -d docs` → http://localhost:8799
- Korábbi változatok: `archive/`.
