// gyovaiadam.hu v3: videós szoftver-bemutató, ajánlatkérő űrlap, görgetéses megjelenés.
(() => {
  const csendes = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // --- hero: kódból rajzolt fejlesztés-animáció ---
  // A kód karakterenként íródik, közben jobbra összeáll az app felülete, a végén a terminálban
  // lefut az ellenőrzés, a tesztek és az élesítés; utána elölről. Csökkentett mozgásnál a kész állapot látszik.
  const anim = document.getElementById('kodanim');
  if (anim) {
    const KOD = [
      [['km', '// raktár: készlet és hiány egy helyen']],
      [['kw', 'import'], ['sz', ' { db, termekek } '], ['kw', 'from'], ['st', " './db'"], ['sz', ';']],
      [],
      [['kw', 'export async function'], ['fn', ' keszlet'], ['sz', '() {']],
      [['kw', '  const'], ['sz', ' tetelek = '], ['kw', 'await'], ['sz', ' db.select().from(termekek);']],
      [['kw', '  const'], ['sz', ' hiany = tetelek.filter((t) => t.db < t.min);']],
      [['kw', '  return'], ['sz', ' {']],
      [['sz', '    osszes: tetelek.reduce((s, t) => s + t.db, 0),']],
      [['sz', '    hiany,']],
      [['sz', '  };']],
      [['sz', '}']],
      [],
      [['kw', 'export const'], ['fn', ' kiszallitas'], ['sz', ' = (napok = '], ['st', '7'], ['sz', ') =>']],
      [['sz', '  db.query.rendelesek.osszesites({ napok });']],
    ];
    // melyik sor befejezése után jelenik meg az előnézet melyik része
    const LEPES = { 4: [1], 5: [3], 7: [2], 13: [4] };
    const TERM = [
      ['p', '$ npm run check'], ['ok', '✓ 0 hiba, 0 figyelmeztetés'],
      ['p', '$ npm test'], ['ok', '✓ 12 teszt sikeres'],
      ['p', '$ npm run deploy'], ['ok', '✓ élesben'],
    ];
    const kodEl = document.getElementById('ka-kod');
    const termEl = document.getElementById('ka-term');
    const lepEl = [...anim.querySelectorAll('[data-lep]')];
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const sorHossz = KOD.map((s) => s.reduce((n, [, t]) => n + t.length, 0));
    // a kód első n karaktere HTML-ként, a kurzorral a végén
    const kodRajz = (sor, kar, kurzor) => {
      let html = '';
      for (let i = 0; i <= sor && i < KOD.length; i++) {
        let maradt = i < sor ? Infinity : kar;
        let belso = '';
        for (const [osztaly, szoveg] of KOD[i]) {
          if (maradt <= 0) break;
          const resz = szoveg.slice(0, maradt);
          maradt -= resz.length;
          belso += '<span class="' + osztaly + '">' + esc(resz) + '</span>';
        }
        if (i === sor && kurzor) belso += '<span class="ka-kurzor"></span>';
        html += '<span class="s">' + (belso || '&#8203;') + '</span>';
      }
      kodEl.innerHTML = html;
      const pre = kodEl.parentElement;
      pre.scrollTop = pre.scrollHeight; // kis ablakban (mobil) a gépelt sor látsszon
    };
    const lepesek = (sor) => {
      for (const [s, lista] of Object.entries(LEPES)) {
        if (+s < sor) lista.forEach((n) => lepEl.filter((el) => +el.dataset.lep === n).forEach((el) => el.classList.add('kesz')));
      }
    };
    const termRajz = (n) => { termEl.innerHTML = TERM.slice(0, n).map(([o, t]) => '<div class="' + o + '">' + esc(t) + '</div>').join(''); };

    if (csendes) {
      kodRajz(KOD.length - 1, sorHossz[KOD.length - 1], true);
      termRajz(TERM.length);
    } else {
      anim.classList.add('fut');
      const latszik = () => {
        if (document.hidden) return false;
        const r = anim.getBoundingClientRect();
        return r.bottom > 0 && r.top < window.innerHeight;
      };
      const varj = (ms) => new Promise((ok) => setTimeout(ok, ms));
      // nem fut, amíg nem látszik (energia), de nem is ugrik előre
      const lepj = async (ms) => { await varj(ms); while (!latszik()) await varj(400); };
      const kor = async () => {
        for (;;) {
          lepEl.forEach((el) => el.classList.remove('kesz'));
          termRajz(0);
          kodRajz(0, 0, true);
          anim.classList.remove('ujra');
          await lepj(700);
          for (let s = 0; s < KOD.length; s++) {
            for (let k = 2; k < sorHossz[s] + 2; k += 2) {
              kodRajz(s, Math.min(k, sorHossz[s]), true);
              await lepj(22 + Math.random() * 26);
            }
            lepesek(s + 1);
            if (s + 1 < KOD.length) { kodRajz(s + 1, 0, true); await lepj(sorHossz[s] ? 120 : 40); }
          }
          for (let t = 1; t <= TERM.length; t++) {
            await lepj(TERM[t - 1][0] === 'p' ? 400 : 700);
            termRajz(t);
          }
          await lepj(3800);
          anim.classList.add('ujra');
          await varj(600);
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
