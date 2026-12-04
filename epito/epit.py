#!/usr/bin/env python3
"""gyovaiadam.hu építő: epito/oldalak/*.html + epito/sablon.html -> docs/.

Futtatás:  python3 epito/epit.py            (a Substack-leveleket frissíti)
           python3 epito/epit.py --offline  (a mentett levelek.json-ból dolgozik)

Minden oldal elején megjegyzés-fejléc áll: ut (mappa a docs alatt, üres = főoldal), cim, leiras.
Hiba esetén kivétellel leáll, nem épít félkész oldalt.
"""
from __future__ import annotations

import html
import json
import re
import sys
import urllib.request
from email.utils import parsedate_to_datetime
from pathlib import Path

ITT = Path(__file__).resolve().parent
DOCS = ITT.parent / "docs"
FEED = "https://gyovaiadam.substack.com/feed"
LEVELEK_JSON = ITT / "levelek.json"
HONAPOK = ["január", "február", "március", "április", "május", "június", "július",
           "augusztus", "szeptember", "október", "november", "december"]
# GoatCounter-kód (a fiók neve a goatcounter.com-on). Üres = nincs mérőkód az oldalakon.
GOATCOUNTER = ""

MENUK = {
    "regi": """    <nav class="nav" aria-label="Fő menü">
      <a href="{{gyoker}}#munkak">Munkáim</a>
      <a href="{{gyoker}}#harness">Harness</a>
      <a href="{{gyoker}}szoftver-megrendelesre/"{{aktiv:szoftver-megrendelesre}}>Szoftver megrendelésre</a>
      <a href="https://gyovaiadam.substack.com" rel="noopener">Napló</a>
    </nav>""",
    # a v2 menüje: Árak külön pont (Rob Walling-videó 6. pontja), a Harness kikerült
    "v2": """    <nav class="nav" aria-label="Fő menü">
      <a href="#munkak">Munkáim</a>
      <a href="#arak">Árak</a>
      <a href="{{gyoker}}szoftver-megrendelesre/"{{aktiv:szoftver-megrendelesre}}>Hogyan dolgozom</a>
      <a href="https://gyovaiadam.substack.com" rel="noopener">Napló</a>
    </nav>
    <a class="gomb kicsi" href="{{mailto}}?subject=Szoftver%20%C3%B6tlet" data-goatcounter-click="cta-menu">Írj nekem</a>""",
    # a v3 menüje: árak és napló nélkül; a gomb felirata ugyanaz, mint a heroban
    "v3": """    <nav class="nav" aria-label="Fő menü">
      <a href="#munkak">Munkáim</a>
      <a href="#hogyan">Mit kapsz</a>
      <a href="#gyik">Kérdések</a>
    </nav>
    <a class="gomb kicsi" href="#ajanlat" data-goatcounter-click="cta-menu">Ajánlatot kérek</a>""",
}

ROVID = ["jan.", "febr.", "márc.", "ápr.", "máj.", "jún.", "júl.", "aug.", "szept.", "okt.", "nov.", "dec."]



def verzio(ut: str) -> str:
    """A docs/ alatti fájl tartalmából számolt rövid jel: ha változik a fájl, a böngésző újra letölti
    (a GitHub Pages 10 percig gyorsítótáraz, enélkül régi CSS jöhet új HTML-lel)."""
    import hashlib
    f = ITT.parent / "docs" / ut
    if not f.is_file():
        raise RuntimeError(f"Hiányzó oldal-fájl: docs/{ut}")
    return hashlib.sha1(f.read_bytes()).hexdigest()[:8]

def levelek_letolt() -> list[dict]:
    keres = urllib.request.Request(FEED, headers={"User-Agent": "Mozilla/5.0 (site-builder)"})
    with urllib.request.urlopen(keres, timeout=20) as valasz:
        xml = valasz.read().decode("utf-8")
    minta = re.compile(
        r"<item>.*?<title><!\[CDATA\[(.*?)\]\]></title>.*?<link>(.*?)</link>.*?<pubDate>(.*?)</pubDate>",
        re.S,
    )
    levelek = []
    for cim, link, datum in minta.findall(xml):
        d = parsedate_to_datetime(datum)
        levelek.append({"cim": cim.strip(), "link": link.strip(), "datum": d.strftime("%Y-%m-%d")})
    if not levelek:
        raise RuntimeError("A Substack-feedben nem találtam levelet; a feed formátuma változhatott.")
    return levelek


def levelek(offline: bool) -> list[dict]:
    if not offline:
        try:
            lista = levelek_letolt()
            LEVELEK_JSON.write_text(json.dumps(lista, ensure_ascii=False, indent=1), encoding="utf-8")
            return lista
        except Exception as hiba:  # tartalék: a legutóbb mentett lista, hangosan jelezve
            print(f"FIGYELEM: a Substack-feed nem érhető el ({hiba}); a mentett listából építek.",
                  file=sys.stderr)
    if not LEVELEK_JSON.exists():
        raise RuntimeError("Nincs elérhető feed és nincs mentett levelek.json sem.")
    return json.loads(LEVELEK_JSON.read_text(encoding="utf-8"))


def levelek_html(lista: list[dict], darab: int = 5) -> str:
    sorok = []
    for l in lista[:darab]:
        ev, ho, nap = l["datum"].split("-")
        datum = f"{ev}. {ROVID[int(ho) - 1]} {int(nap)}."
        # az emojit az arculat nem használja, a címből is kivesszük
        cim = re.sub(r"[\U0001F000-\U0001FAFF☀-➿️]", "", l["cim"]).strip()
        sorok.append(
            f'      <a href="{html.escape(l["link"], quote=True)}" rel="noopener">'
            f'<span class="mono">{datum}</span><span>{html.escape(cim)}</span></a>'
        )
    return "\n".join(sorok)


def fejlec(szoveg: str, fajl: Path) -> tuple[dict, str]:
    m = re.match(r"\s*<!--(.*?)-->", szoveg, re.S)
    if not m:
        raise RuntimeError(f"{fajl.name}: hiányzik a fejléc-megjegyzés (ut, cim, leiras).")
    adat = {}
    for sor in m.group(1).strip().splitlines():
        kulcs, _, ertek = sor.partition(":")
        adat[kulcs.strip()] = ertek.strip()
    for kell in ("ut", "cim", "leiras"):
        if kell not in adat:
            raise RuntimeError(f"{fajl.name}: a fejlécből hiányzik: {kell}")
    return adat, szoveg[m.end():].strip("\n")


def main() -> None:
    offline = "--offline" in sys.argv
    sablon = (ITT / "sablon.html").read_text(encoding="utf-8")
    lista = levelek(offline)
    lev = levelek_html(lista)
    lev3 = levelek_html(lista, 3)
    oldalak = sorted((ITT / "oldalak").glob("*.html"))
    if not oldalak:
        raise RuntimeError("Nincs egyetlen oldal sem az epito/oldalak mappában.")
    for fajl in oldalak:
        adat, tartalom = fejlec(fajl.read_text(encoding="utf-8"), fajl)
        ut = adat["ut"].strip("/")
        melyseg = len(ut.split("/")) if ut else 0
        gyoker = "../" * melyseg
        tartalom = tartalom.replace("{{levelek}}", lev).replace("{{levelek3}}", lev3)
        menu = adat.get("menu", "regi")
        if menu not in MENUK:
            raise RuntimeError(f"{fajl.name}: ismeretlen menü: {menu}")
        ki = sablon.replace("{{tartalom}}", tartalom).replace("{{nav}}", MENUK[menu])
        # a menügomb címe a sablon lábléc-linkjéből jön, így a cím egy helyen él (a sablonban)
        m_cim = re.search(r'href="(mailto:[^"?]+)"', sablon)
        if not m_cim:
            raise RuntimeError("A sablon láblécében nincs mailto-link, a menügomb címe nem tölthető ki.")
        ki = ki.replace("{{mailto}}", m_cim.group(1))
        fej_extra = []
        if adat.get("robots") == "noindex":
            fej_extra.append('<meta name="robots" content="noindex">')
        if adat.get("css"):  # oldal-specifikus stíluslap a docs gyökeréhez képest, pl. v2/v2.css
            fej_extra.append(f'<link rel="stylesheet" href="{{{{gyoker}}}}{html.escape(adat["css"], quote=True)}?v={verzio(adat["css"])}">')
        if adat.get("js"):
            fej_extra.append(f'<script defer src="{{{{gyoker}}}}{html.escape(adat["js"], quote=True)}?v={verzio(adat["js"])}"></script>')
        ki = ki.replace("{{fej_extra}}", "\n".join(fej_extra))
        ki = ki.replace("{{meres}}", (
            f'<script data-goatcounter="https://{GOATCOUNTER}.goatcounter.com/count" '
            'async src="https://gc.zgo.at/count.js"></script>\n') if GOATCOUNTER else "")
        ki = ki.replace("{{cim}}", html.escape(adat["cim"]))
        ki = ki.replace("{{leiras}}", html.escape(adat["leiras"], quote=True))
        ki = re.sub(r"\{\{aktiv:([^}]+)\}\}",
                    lambda m: ' aria-current="page"' if m.group(1) == ut else "", ki)
        ki = ki.replace("{{gyoker}}", gyoker or "./")
        maradt = re.findall(r"\{\{[^}]+\}\}", ki)
        if maradt:
            raise RuntimeError(f"{fajl.name}: kitöltetlen helyőrző maradt: {maradt}")
        cel = DOCS / ut / "index.html"
        cel.parent.mkdir(parents=True, exist_ok=True)
        cel.write_text(ki, encoding="utf-8")
        print(f"kész: {cel.relative_to(DOCS.parent)}")


if __name__ == "__main__":
    main()
