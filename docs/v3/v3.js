// gyovaiadam.hu v3: videós szoftver-bemutató, ajánlatkérő űrlap, görgetéses megjelenés.
(() => {
  const csendes = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // --- hero: kódból rajzolt fejlesztés-animáció ---
  // Kör: a kód íródik → előugrik a kész app (számlálók, oszlopok) → az egér a hiányra kattint →
  // terminál: tesztek, élesítés → él az app (jön egy új rendelés) → elhalványul, elölről.
  // Csökkentett mozgásnál és JS nélkül a kész állapot látszik.
  const anim = document.getElementById('kodanim');
  if (anim) {
    const KOD = [
      [['km', '// raktár: készlet és hiány egy helyen']],
      [['kw', 'import'], ['sz', ' { db, raktar } '], ['kw', 'from'], ['st', " './db'"], ['sz', ';']],
      [],
      [['kw', 'export async function'], ['fn', ' keszlet'], ['sz', '() {']],
      [['kw', '  const'], ['sz', ' tetel = '], ['kw', 'await'], ['sz', ' db.select()']],
      [['sz', '    .from(raktar);']],
      [['kw', '  return'], ['sz', ' {']],
      [['sz', '    osszes: osszeg(tetel),']],
      [['sz', '    hiany: tetel.filter((t) => t.db < t.min),']],
      [['sz', '  };']],
      [['sz', '}']],
    ];
    const TERM = [['', '$ npm test'], ['ok', '✓ 12 teszt sikeres'], ['', '$ npm run deploy'], ['elo', '✓ élesben']];
    const kodEl = document.getElementById('ka-kod');
    const termEl = document.getElementById('ka-term');
    const szerk = anim.querySelector('.ka-szerk');
    const app = anim.querySelector('.ka-app');
    const eger = document.getElementById('ka-eger');
    const hiany = document.getElementById('ka-hiany');
    const rendeles = document.getElementById('ka-rendeles');
    const ma = document.getElementById('ka-ma');
    const szamlalok = [...anim.querySelectorAll('[data-cel]')];
    anim.querySelectorAll('.ka-oszlopok i').forEach((o, i) => { o.style.transitionDelay = (i * 70) + 'ms'; });
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const sorHossz = KOD.map((s) => s.reduce((n, [, t]) => n + t.length, 0));
    const szam = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); // magyar ezres tagolás: 1 284
    const kiir = (el, n) => { el.textContent = szam(n) + (el.dataset.utotag || ''); };
    const kodRajz = (sor, kar) => {
      let html = '';
      for (let i = 0; i <= sor && i < KOD.length; i++) {
        let maradt = i < sor ? Infinity : kar;
        let belso = '';
        for (const [o, t] of KOD[i]) {
          if (maradt <= 0) break;
          const resz = t.slice(0, maradt);
          maradt -= resz.length;
          belso += '<span class="' + o + '">' + esc(resz) + '</span>';
        }
        if (i === sor) belso += '<span class="ka-kurzor"></span>';
        html += '<span class="s">' + (belso || '&#8203;') + '</span>';
      }
      kodEl.innerHTML = html;
      kodEl.parentElement.scrollTop = kodEl.parentElement.scrollHeight;
    };
    const termRajz = (n) => { termEl.innerHTML = TERM.slice(0, n).map(([o, t]) => '<div class="' + o + '">' + esc(t) + '</div>').join(''); };
    // az egér célpontja a doboz százalékában (az elem közepe táján)
    const celoz = (el, dx = 0.55, dy = 0.6) => {
      const a = anim.getBoundingClientRect(), r = el.getBoundingClientRect();
      eger.style.left = ((r.left - a.left + r.width * dx) / a.width * 100) + '%';
      eger.style.top = ((r.top - a.top + r.height * dy) / a.height * 100) + '%';
    };

    if (csendes) {
      kodRajz(KOD.length - 1, sorHossz[KOD.length - 1]);
      termRajz(TERM.length);
      szamlalok.forEach((el) => kiir(el, +el.dataset.cel));
      anim.classList.add('oszlop');
    } else {
      anim.classList.add('fut');
      const latszik = () => {
        if (document.hidden) return false;
        const r = anim.getBoundingClientRect();
        return r.bottom > 0 && r.top < window.innerHeight;
      };
      const varj = (ms) => new Promise((ok) => setTimeout(ok, ms));
      const lepj = async (ms) => { await varj(ms); while (!latszik()) await varj(400); };
      const szamol = (el, cel, ms) => new Promise((ok) => {
        const t0 = performance.now();
        const tik = (t) => {
          const x = Math.min(1, (t - t0) / ms);
          kiir(el, Math.round(cel * (1 - Math.pow(1 - x, 3))));
          if (x < 1) requestAnimationFrame(tik); else ok();
        };
        requestAnimationFrame(tik);
      });
      const kor = async () => {
        for (;;) {
          // alaphelyzet
          [app, termEl].forEach((e) => e.classList.remove('mutat'));
          szerk.classList.remove('hatter');
          hiany.classList.remove('kijelolt');
          anim.classList.remove('oszlop', 'eger');
          eger.style.left = '104%'; eger.style.top = '96%';
          ma.style.setProperty('--h', '.62');
          szamlalok.forEach((el) => kiir(el, 0));
          termRajz(0);
          kodRajz(0, 0);
          anim.classList.remove('ujra');
          await lepj(600);
          // 1. kód
          for (let s = 0; s < KOD.length; s++) {
            for (let k = 2; k < sorHossz[s] + 2; k += 2) { kodRajz(s, Math.min(k, sorHossz[s])); await lepj(20 + Math.random() * 24); }
            if (s + 1 < KOD.length) { kodRajz(s + 1, 0); await lepj(sorHossz[s] ? 110 : 40); }
          }
          await lepj(350);
          // 2. az app előugrik
          szerk.classList.add('hatter');
          app.classList.add('mutat');
          await lepj(450);
          anim.classList.add('oszlop');
          szamlalok.forEach((el, i) => setTimeout(() => szamol(el, +el.dataset.cel, 1100), i * 120));
          await lepj(1500);
          // 3. az egér a hiányra kattint
          anim.classList.add('eger');
          await lepj(50);
          celoz(hiany);
          await lepj(1200);
          eger.classList.add('katt'); hiany.classList.add('kijelolt');
          await lepj(160);
          eger.classList.remove('katt');
          await lepj(500);
          celoz(app, 0.9, 1.15);
          // 4. terminál
          termEl.classList.add('mutat');
          for (let t = 1; t <= TERM.length; t++) { await lepj(t % 2 ? 380 : 650); termRajz(t); }
          // 5. él: új rendelés érkezik
          await lepj(900);
          const b = rendeles.querySelector('b');
          for (const n of [38, 39]) {
            rendeles.classList.add('villan'); kiir(b, n);
            ma.style.setProperty('--h', n === 38 ? '.68' : '.74');
            await lepj(450); rendeles.classList.remove('villan');
            await lepj(900);
          }
          await lepj(1600);
          anim.classList.add('ujra');
          await varj(700);
        }
      };
      kor().catch((e) => console.error('A hero-animáció leállt:', e));
    }
  }

  // --- bemutató: fül → videó elmosódó áttűnéssel ---
  // Magától végigmegy a szoftvereken; ha valaki kattint, onnantól az ő választása ismétlődik.
  const fulek = [...document.querySelectorAll('.fulek [role="tab"]')];
  const szinpad = document.getElementById('szinpad');
  if (fulek.length && szinpad) {
    let kezzel = false;
    let lathato = true;
    const aktivFul = () => fulek.find((f) => f.getAttribute('aria-selected') === 'true');
    const kotes = (v, ful) => {
      const sav = ful.querySelector('.sav i');
      v.loop = kezzel;
      v.addEventListener('timeupdate', () => { if (sav && v.duration) sav.style.width = (100 * v.currentTime / v.duration) + '%'; });
      v.addEventListener('ended', () => { if (!kezzel) valt(fulek[(fulek.indexOf(ful) + 1) % fulek.length], false); });
      v.addEventListener('error', () => console.error('A bemutató videója nem töltődött be:', ful.dataset.vid), { once: true });
    };
    const lejatszik = (v) => {
      if (csendes || !lathato) return;
      const p = v.play();
      if (p) p.catch((e) => { if (e.name !== 'AbortError') console.error('A bemutató videója nem indult el:', e); });
    };
    const valt = (gomb, kattintas) => {
      if (kattintas) kezzel = true;
      if (gomb === aktivFul()) { const v = szinpad.querySelector('video.aktiv'); if (v) { v.loop = kezzel; } return; }
      fulek.forEach((f) => { f.setAttribute('aria-selected', f === gomb ? 'true' : 'false'); const s = f.querySelector('.sav i'); if (s) s.style.width = '0'; });
      const regi = szinpad.querySelectorAll('video');
      const uj = document.createElement('video');
      uj.muted = true; uj.playsInline = true; uj.preload = 'auto';
      uj.poster = gomb.dataset.poszter || '';
      uj.setAttribute('aria-label', gomb.dataset.alt || '');
      if (gomb.dataset.telefon) uj.classList.add('telefon');
      if (csendes) uj.controls = true;
      kotes(uj, gomb);
      uj.addEventListener('loadeddata', () => {
        requestAnimationFrame(() => uj.classList.add('aktiv'));
        regi.forEach((r) => { r.classList.remove('aktiv'); r.pause(); setTimeout(() => r.remove(), 600); });
        lejatszik(uj);
      }, { once: true });
      uj.src = gomb.dataset.vid;
      szinpad.appendChild(uj);
    };
    fulek.forEach((f, i) => {
      f.addEventListener('click', () => valt(f, true));
      f.addEventListener('keydown', (e) => {
        const irany = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
        if (!irany) return;
        e.preventDefault();
        const kov = fulek[(i + irany + fulek.length) % fulek.length];
        kov.focus();
        valt(kov, true);
      });
    });
    const elso = szinpad.querySelector('video');
    if (elso) {
      kotes(elso, aktivFul());
      if (csendes) elso.controls = true;
      // csak akkor fusson, ha látszik (energia, adatforgalom)
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(([b]) => {
          lathato = b.isIntersecting;
          const v = szinpad.querySelector('video.aktiv');
          if (!v) return;
          if (lathato) lejatszik(v); else v.pause();
        }, { threshold: 0.25 }).observe(szinpad);
      } else lejatszik(elso);
    }
  }

  // --- ajánlatkérő űrlap ---
  const urlap = document.getElementById('urlap');
  if (urlap) {
    const nyitva = Date.now();
    const uzenet = document.getElementById('urlap-uzenet');
    const tartalek = document.getElementById('urlap-tartalek');
    const gomb = urlap.querySelector('button[type=submit]');
    const ir = (szoveg, tipus) => { uzenet.textContent = szoveg; uzenet.className = 'uzenet ' + (tipus || ''); };
    const hibas = (mezo, szoveg) => { mezo.setAttribute('aria-invalid', 'true'); mezo.focus(); ir(szoveg, 'hiba'); return false; };
    const ellenoriz = () => {
      urlap.querySelectorAll('[aria-invalid]').forEach((m) => m.removeAttribute('aria-invalid'));
      const e = urlap.elements;
      if (!e.nev.value.trim()) return hibas(e.nev, 'Add meg a neved.');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(e.email.value.trim())) return hibas(e.email, 'Ez nem tűnik érvényes email-címnek.');
      if (e.uzenet.value.trim().length < 10) return hibas(e.uzenet, 'Írj pár mondatot arról, mit szeretnél.');
      return true;
    };
    urlap.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!ellenoriz()) return;
      const e = urlap.elements;
      const adat = { nev: e.nev.value.trim(), email: e.email.value.trim(), ceg: e.ceg.value.trim(), hatarido: e.hatarido.value,
        uzenet: e.uzenet.value.trim(), weboldal: e.weboldal.value, t: nyitva };
      gomb.disabled = true;
      ir('Küldés…');
      try {
        const v = await fetch(urlap.dataset.vegpont, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(adat) });
        const j = await v.json().catch(() => ({}));
        if (!v.ok) throw new Error(j.detail || ('A szerver hibát jelzett (' + v.status + ').'));
        urlap.reset();
        ir('Megkaptam, köszönöm! 24 órán belül válaszolok a megadott címre.', 'jo');
        if (window.goatcounter && window.goatcounter.count) window.goatcounter.count({ path: 'ajanlatkeres-elkuldve', event: true });
      } catch (hiba) {
        console.error('Az ajánlatkérés nem ment ki:', hiba);
        ir(hiba.message && !/fetch/i.test(hiba.message) ? hiba.message : 'Nem sikerült elküldeni.', 'hiba');
        tartalek.hidden = false;
      } finally {
        gomb.disabled = false;
      }
    });
  }

  // --- görgetéses megjelenés; JS nélkül minden látszik ---
  // Szándékosan nem IntersectionObserver: háttérben lévő fülön és headless böngészőben nem jelez,
  // és a tartalom láthatatlan maradna. Görgetés-esemény + 250 ms-os ellenőrzés, amíg van rejtett elem.
  if (csendes) return;
  let rejtett = [...document.querySelectorAll('.felfed')];
  if (!rejtett.length) return;
  document.documentElement.classList.add('mozog');
  const ellenorizLathato = () => {
    const hatar = window.innerHeight * 0.92;
    rejtett = rejtett.filter((el) => {
      if (el.getBoundingClientRect().top < hatar) { el.classList.add('lathato'); return false; }
      return true;
    });
    if (!rejtett.length) { clearInterval(ora); window.removeEventListener('scroll', ellenorizLathato); }
  };
  const ora = setInterval(ellenorizLathato, 250);
  window.addEventListener('scroll', ellenorizLathato, { passive: true });
  ellenorizLathato();
})();
