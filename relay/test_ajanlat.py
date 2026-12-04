"""Az ajánlatkérő végpont tesztjei. Futtatás: relay/.venv/bin/python -m pytest relay -q"""
import json
import os
import time

import pytest

os.environ.setdefault("LOG_FILE", "/dev/null")


@pytest.fixture()
def kliens(tmp_path, monkeypatch):
    monkeypatch.setenv("STORE_DIR", str(tmp_path))
    import importlib
    import ajanlat
    importlib.reload(ajanlat)
    ajanlat._hits.clear()
    kuldott = []
    monkeypatch.setattr(ajanlat, "send_brevo", lambda *a: kuldott.append(a))
    from fastapi.testclient import TestClient
    c = TestClient(ajanlat.app)
    c.kuldott = kuldott
    c.mod = ajanlat
    c.tar = tmp_path
    return c


def jo(**felul):
    alap = {"nev": "Teszt Anna", "email": "anna@pelda.hu", "ceg": "Példa Kft.",
            "uzenet": "Excelben vezetjük a raktárt, és sok idő megy el rá.", "hatarido": "1-2-honap",
            "weboldal": "", "t": int(time.time() * 1000) - 60_000}
    alap.update(felul)
    return alap


def test_sikeres_kuldes_ment_es_levelet_kuld(kliens):
    r = kliens.post("/ajanlat/kuld", json=jo())
    assert r.status_code == 200, r.text
    fid = r.json()["id"]
    assert len(kliens.kuldott) == 1
    subject, text, reply_to, _ = kliens.kuldott[0]
    assert "Teszt Anna" in subject and "Példa Kft." in subject
    assert reply_to == "anna@pelda.hu"
    fajlok = list(kliens.tar.glob(f"*-{fid}.json"))
    assert len(fajlok) == 1
    assert json.loads(fajlok[0].read_text())["email_kiment"] is True


def test_mezesbodon_csendben_eldob(kliens):
    r = kliens.post("/ajanlat/kuld", json=jo(weboldal="http://spam"))
    assert r.status_code == 200
    assert kliens.kuldott == [] and list(kliens.tar.glob("*.json")) == []


def test_tul_gyors_kitoltes_eldob(kliens):
    r = kliens.post("/ajanlat/kuld", json=jo(t=int(time.time() * 1000) - 500))
    assert r.status_code == 200
    assert kliens.kuldott == []


@pytest.mark.parametrize("mezo,ertek", [("nev", ""), ("email", "nem-email"), ("uzenet", "rövid"), ("hatarido", "holnap")])
def test_hibas_mezo_400(kliens, mezo, ertek):
    r = kliens.post("/ajanlat/kuld", json=jo(**{mezo: ertek}))
    assert r.status_code == 400
    assert kliens.kuldott == []


def test_korlat_orankent(kliens):
    for _ in range(kliens.mod.ORANKENT):
        assert kliens.post("/ajanlat/kuld", json=jo()).status_code == 200
    assert kliens.post("/ajanlat/kuld", json=jo()).status_code == 429


def test_levelhiba_502_de_a_keres_megmarad(kliens, monkeypatch):
    def hibas(*a):
        raise RuntimeError("Brevo nem válaszol")
    monkeypatch.setattr(kliens.mod, "send_brevo", hibas)
    r = kliens.post("/ajanlat/kuld", json=jo())
    assert r.status_code == 502
    fajlok = list(kliens.tar.glob("*.json"))
    assert len(fajlok) == 1 and json.loads(fajlok[0].read_text())["email_kiment"] is False


def test_cors_csak_sajat_oldal(kliens):
    ok = kliens.options("/ajanlat/kuld", headers={"Origin": "https://gyovaiadam.hu", "Access-Control-Request-Method": "POST"})
    assert ok.headers.get("access-control-allow-origin") == "https://gyovaiadam.hu"
    rossz = kliens.options("/ajanlat/kuld", headers={"Origin": "https://gonosz.example", "Access-Control-Request-Method": "POST"})
    assert rossz.headers.get("access-control-allow-origin") is None
