"""gyovaiadam.hu ajánlatkérő végpont (VPS, 127.0.0.1:8796, Caddy mögött).

POST /ajanlat/kuld (JSON): nev, email, ceg, uzenet, hatarido, weboldal (mézesbödön), t (űrlap megnyitásának ideje, ms)
  → lemezre ment (STORE_DIR/<időbélyeg>-<id>.json), majd Brevo-emailt küld Ádámnak (válaszcím: a kérő).
GET  /ajanlat/health → állapot
POST /ajanlat/teszt-hiba (token) → szándékos, elkapott hiba a GlitchTip-végpróbához

Spam ellen: mézesbödön-mező, időzár (3 mp-nél gyorsabb kitöltés gyanús), IP-nkénti óránkénti korlát,
CORS csak a saját oldalakra. Ha az email nem megy ki, a kérés a szerveren megvan, a hívó 502-t kap,
és az oldal a levélírós tartalékot mutatja. Minden elkapott hiba a GlitchTipbe is megy.
"""
from __future__ import annotations

import json
import logging
import os
import re
import time
import urllib.error
import urllib.request
import uuid
from collections import defaultdict, deque
from datetime import datetime
from logging.handlers import RotatingFileHandler
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

BREVO_API_KEY = os.environ.get("BREVO_API_KEY", "")
MAIL_TO = os.environ.get("MAIL_TO", "")
MAIL_FROM = os.environ.get("MAIL_FROM", "")
MAIL_FROM_NAME = os.environ.get("MAIL_FROM_NAME", "gyovaiadam.hu")
TESZT_TOKEN = os.environ.get("TESZT_TOKEN", "")
STORE_DIR = Path(os.environ.get("STORE_DIR", "/var/lib/gyovai-ajanlat"))
LOG_FILE = os.environ.get("LOG_FILE", "/var/log/gyovai-ajanlat/ajanlat.log")
ENGEDETT = [o.strip() for o in os.environ.get(
    "ENGEDETT_ORIGIN",
    "https://gyovaiadam.hu,https://www.gyovaiadam.hu,https://gyovaiadam97.github.io",
).split(",") if o.strip()]
ORANKENT = int(os.environ.get("ORANKENT", "5"))
MIN_KITOLTES_MS = 3000

log = logging.getLogger("gyovai-ajanlat")
log.setLevel(logging.INFO)
_fmt = logging.Formatter("%(asctime)s %(levelname)s %(message)s")
try:
    Path(LOG_FILE).parent.mkdir(parents=True, exist_ok=True)
    _fh = RotatingFileHandler(LOG_FILE, maxBytes=2_000_000, backupCount=3)
    _fh.setFormatter(_fmt)
    log.addHandler(_fh)
except OSError:
    pass  # teszt-környezet: marad a stderr
_sh = logging.StreamHandler()
_sh.setFormatter(_fmt)
log.addHandler(_sh)

if os.environ.get("SENTRY_DSN"):
    try:
        import sentry_sdk
        sentry_sdk.init(dsn=os.environ["SENTRY_DSN"], traces_sample_rate=0)
    except Exception:  # pragma: no cover
        log.exception("sentry init sikertelen")

app = FastAPI(title="gyovaiadam.hu ajánlatkérés", docs_url=None, redoc_url=None, openapi_url=None)
app.add_middleware(CORSMiddleware, allow_origins=ENGEDETT, allow_methods=["POST", "GET"],
                   allow_headers=["Content-Type"], max_age=3600)
_hits: dict[str, deque] = defaultdict(deque)
EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]{1,190}\.[^@\s]{2,24}$")
HATARIDOK = {"", "nem-surgos", "1-2-honap", "minel-elobb"}
HATARIDO_SZOVEG = {"": "(nem adta meg)", "nem-surgos": "nem sürgős", "1-2-honap": "1–2 hónapon belül",
                   "minel-elobb": "minél előbb"}


class Keres(BaseModel):
    nev: str = Field("", max_length=120)
    email: str = Field("", max_length=254)
    ceg: str = Field("", max_length=160)
    uzenet: str = Field("", max_length=5000)
    hatarido: str = Field("", max_length=20)
    weboldal: str = Field("", max_length=300)  # mézesbödön: ember nem tölti ki
    t: int = 0  # az űrlap megnyitásának ideje (ms, a kliens órája szerint)


def _capture(e: Exception, msg: str) -> None:
    log.exception(msg)
    try:
        import sentry_sdk
        sentry_sdk.capture_exception(e)
    except Exception:
        pass


def _figyelmeztet(msg: str) -> None:
    log.warning(msg)
    try:
        import sentry_sdk
        sentry_sdk.capture_message(msg, level="warning")
    except Exception:
        pass


def _rate_ok(ip: str) -> bool:
    now = time.time()
    q = _hits[ip]
    while q and q[0] < now - 3600:
        q.popleft()
    if len(q) >= ORANKENT:
        return False
    q.append(now)
    return True


def send_brevo(subject: str, text: str, reply_to: str, reply_name: str) -> None:
    if not (BREVO_API_KEY and MAIL_TO and MAIL_FROM):
        raise RuntimeError("Hiányzó beállítás: BREVO_API_KEY / MAIL_TO / MAIL_FROM")
    payload = {
        "sender": {"name": MAIL_FROM_NAME, "email": MAIL_FROM},
        "to": [{"email": MAIL_TO}],
        "replyTo": {"email": reply_to, "name": reply_name or reply_to},
        "subject": subject,
        "textContent": text,
    }
    req = urllib.request.Request(
        "https://api.brevo.com/v3/smtp/email",
        data=json.dumps(payload).encode("utf-8"),
        headers={"api-key": BREVO_API_KEY, "Content-Type": "application/json", "Accept": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        if resp.status not in (200, 201, 202):
            raise RuntimeError(f"Brevo válasz: {resp.status}")


@app.get("/ajanlat/health")
def health() -> dict:
    return {"ok": True, "store": STORE_DIR.exists(), "brevo": bool(BREVO_API_KEY and MAIL_TO and MAIL_FROM),
            "sentry": bool(os.environ.get("SENTRY_DSN"))}


@app.post("/ajanlat/teszt-hiba")
def teszt_hiba(body: dict) -> dict:
    if not TESZT_TOKEN or body.get("token") != TESZT_TOKEN:
        raise HTTPException(401, "Érvénytelen token.")
    try:
        raise RuntimeError("TESZT: gyovaiadam.hu ajánlatkérő GlitchTip-végpróba, nincs teendőd")
    except RuntimeError as e:
        _capture(e, "teszt-hiba (szándékos)")
    return {"ok": True}


@app.post("/ajanlat/kuld")
def kuld(k: Keres, request: Request) -> dict:
    ip = request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (request.client.host if request.client else "?")
    # mézesbödön: csendben "sikeres", hogy a robot ne tanuljon belőle
    if k.weboldal.strip():
        log.info("mézesbödön kitöltve, eldobva (%s)", ip)
        return {"ok": True, "id": "-"}
    if not _rate_ok(ip):
        _figyelmeztet(f"ajánlatkérés: óránkénti korlát elérve ({ip})")
        raise HTTPException(429, "Túl sok beküldés innen. Próbáld egy óra múlva, vagy írj emailt.")
    most_ms = int(time.time() * 1000)
    if k.t and 0 <= most_ms - k.t < MIN_KITOLTES_MS:
        log.info("túl gyors kitöltés, eldobva (%s, %d ms)", ip, most_ms - k.t)
        return {"ok": True, "id": "-"}
    nev, email, ceg, uzenet = k.nev.strip(), k.email.strip(), k.ceg.strip(), k.uzenet.strip()
    if not nev:
        raise HTTPException(400, "Add meg a neved.")
    if not EMAIL_RE.match(email):
        raise HTTPException(400, "Ez nem tűnik érvényes email-címnek.")
    if len(uzenet) < 10:
        raise HTTPException(400, "Írj pár mondatot arról, mit szeretnél.")
    if k.hatarido not in HATARIDOK:
        raise HTTPException(400, "Ismeretlen határidő.")

    stamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    fid = uuid.uuid4().hex[:8]
    rekord = {"id": fid, "ido": stamp, "ip": ip, "nev": nev, "email": email, "ceg": ceg,
              "uzenet": uzenet, "hatarido": k.hatarido, "email_kiment": False}
    fajl = STORE_DIR / f"{stamp}-{fid}.json"
    try:
        STORE_DIR.mkdir(parents=True, exist_ok=True)
        fajl.write_text(json.dumps(rekord, ensure_ascii=False, indent=1), encoding="utf-8")
    except OSError as e:
        _capture(e, "ajánlatkérés mentése sikertelen")
        raise HTTPException(500, "A szerver nem tudta elmenteni a kérést. Írj emailt, kérlek.")

    subject = f"Ajánlatkérés: {nev}{(' (' + ceg + ')') if ceg else ''}"
    text = (f"Új ajánlatkérés a gyovaiadam.hu-ról\n\nNév: {nev}\nEmail: {email}\nCég: {ceg or '(nem adta meg)'}\n"
            f"Határidő: {HATARIDO_SZOVEG[k.hatarido]}\nIdő: {stamp}\nAzonosító: {fid}\n\n{uzenet}\n\n"
            f"(Erre a levélre válaszolva a kérőnek írsz.)\n")
    try:
        send_brevo(subject, text, email, nev)
    except (urllib.error.URLError, RuntimeError, OSError) as e:
        _capture(e, f"Brevo küldés sikertelen ({fid})")
        raise HTTPException(502, f"A kérésed megvan ({fid}), de az értesítő levél nem ment ki. Biztos, ami biztos, írj emailt is.")
    rekord["email_kiment"] = True
    try:
        fajl.write_text(json.dumps(rekord, ensure_ascii=False, indent=1), encoding="utf-8")
    except OSError as e:
        _capture(e, f"ajánlatkérés állapotfrissítése sikertelen ({fid})")
    log.info("ajánlatkérés elküldve %s (%s)", fid, ip)
    return {"ok": True, "id": fid}
