// gyovaiadam.hu v3: videós szoftver-bemutató, ajánlatkérő űrlap, görgetéses megjelenés.
(() => {
  const csendes = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // --- hero: kódból rajzolt fejlesztés-animáció (futárkövető) ---
  // A kód karakterenként íródik; közben a térképen kirajzolódnak az útvonalak, elindulnak a futárok,
  // a címeken felvillan a kézbesítés; a végén a terminálban lefutnak a tesztek és élesbe megy. Utána elölről.
  // Csökkentett mozgásnál a kész állapot látszik.
  const anim = document.getElementById('kodanim');
  if (anim) {
    const KOD = [
      [['km', '// futárok: útvonal és érkezés élőben']],
      [['kw', 'import'], ['sz', ' { terkep, futarok } '], ['kw', 'from'], ['st', " './geo'"], ['sz', ';']],
      [],
      [['kw', 'export function'], ['fn', ' utvonal'], ['sz', '(cimek: Cim[]) {']],
      [['kw', '  const'], ['sz', ' sorrend = legrovidebb(cimek);']],
      [['kw', '  return'], ['sz', ' terkep.rajzol(sorrend);']],
      [['sz', '}']],
      [],
      [['sz', 'futarok.'], ['fn', 'figyel'], ['sz', '((f) => {']],
      [['sz', '  terkep.mozgat(f.id, f.hely);']],
      [['sz', '  f.erkezes = becsul(f.hely, f.cel);']],
      [['kw', '  if'], ['sz', ' (f.megerkezett) jelez(f.cim);']],
      [['sz', '});']],
    ];
    const TERM = [
      ['p', '$ npm run check'], ['ok', '✓ 0 hiba, 0 figyelmeztetés'],
      ['p', '$ npm test'], ['ok', '✓ 18 teszt sikeres'],
      ['p', '$ npm run deploy'], ['ok', '✓ élesben'],
    ];
    const kodEl = document.getElementById('ka-kod');
    const termEl = document.getElementById('ka-term');
    const lepEl = [...anim.querySelectorAll('[data-lep]')];
    const utak = [1, 2, 3].map((n) => document.getElementById('ka-ut' + n));
    const futarok = [1, 2, 3].map((n) => document.getElementById('ka-f' + n));
    const celok = [1, 2, 3].map((n) => document.getElementById('ka-cel' + n));
    const utonEl = document.getElementById('ka-uton');
    const keszEl = document.getElementById('ka-kesz');
    const hossz = utak.map((u) => u.getTotalLength());
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const sorHossz = KOD.map((s) => s.reduce((n, [, t]) => n + t.length, 0));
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
      kodEl.parentElement.scrollTop = kodEl.parentElement.scrollHeight; // kis ablakban a gépelt sor látsszon
    };
    const termRajz = (n) => { termEl.innerHTML = TERM.slice(0, n).map(([o, t]) => '<div class="' + o + '">' + esc(t) + '</div>').join(''); };
    const mutat = (n) => lepEl.filter((el) => +el.dataset.lep === n).forEach((el) => el.classList.add('kesz'));
    const utRajz = (i, kesz) => {
      const u = utak[i];
      u.style.transition = kesz === null ? 'none' : '';
      u.style.strokeDasharray = hossz[i];
      u.style.strokeDashoffset = kesz ? 0 : hossz[i];
    };
    const hely = (i, x) => { const pt = utak[i].getPointAtLength(hossz[i] * x); futarok[i].setAttribute('cx', pt.x); futarok[i].setAttribute('cy', pt.y); };

    if (csendes) {
      kodRajz(KOD.length - 1, sorHossz[KOD.length - 1]);
      termRajz(TERM.length);
      utak.forEach((_, i) => { utRajz(i, true); hely(i, 0.6 + i * 0.1); });
    } else {
      anim.classList.add('fut');
      const latszik = () => {
        if (document.hidden) return false;
        const r = anim.getBoundingClientRect();
        return r.bottom > 0 && r.top < window.innerHeight;
      };
      const varj = (ms) => new Promise((ok) => setTimeout(ok, ms));
      const lepj = async (ms) => { await varj(ms); while (!latszik()) await varj(400); };
      let kor = 0; // körszámláló: az előző kör futárjai leállnak, ha új kör indul
      let uton = 0;
      let kesz = 146;
      const villan = (el) => { el.classList.add('villan'); setTimeout(() => el.classList.remove('villan'), 500); };
      const indit = (i, ms) => {
        const sajat = kor;
        futarok[i].classList.add('indul');
        const t0 = performance.now();
        const tik = (t) => {
          if (sajat !== kor) return;
          const x = Math.min(1, (t - t0) / ms);
          hely(i, x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
          if (x < 1) { requestAnimationFrame(tik); return; }
          celok[i].classList.add('kesz');
          uton -= 1; utonEl.textContent = uton + ' futár';
          kesz += 1; keszEl.textContent = String(kesz); villan(keszEl);
        };
        requestAnimationFrame(tik);
      };
      const egyKor = async () => {
        for (;;) {
          kor += 1;
          lepEl.forEach((el) => el.classList.remove('kesz'));
          futarok.forEach((f, i) => { f.classList.remove('indul'); hely(i, 0); });
          celok.forEach((c) => c.classList.remove('kesz'));
          utak.forEach((_, i) => utRajz(i, null));
          uton = 3; kesz = 146;
          utonEl.textContent = '3 futár'; keszEl.textContent = '146';
          termRajz(0);
          kodRajz(0, 0);
          anim.classList.remove('ujra');
          await lepj(700);
          for (let s = 0; s < KOD.length; s++) {
            for (let k = 2; k < sorHossz[s] + 2; k += 2) { kodRajz(s, Math.min(k, sorHossz[s])); await lepj(20 + Math.random() * 24); }
            if (s === 5) utak.forEach((_, i) => setTimeout(() => utRajz(i, true), i * 260));       // útvonalak
            if (s === 9) { [5200, 6800, 6000].forEach((ms, i) => setTimeout(() => indit(i, ms), i * 350)); mutat(1); } // futárok indulnak
            if (s === 10) mutat(3);
            if (s === 11) mutat(2);
            if (s + 1 < KOD.length) { kodRajz(s + 1, 0); await lepj(sorHossz[s] ? 120 : 40); }
          }
          for (let t = 1; t <= TERM.length; t++) { await lepj(TERM[t - 1][0] === 'p' ? 380 : 650); termRajz(t); }
          while (uton > 0) await lepj(300);
          await lepj(2600);
          anim.classList.add('ujra');
          await varj(600);
        }
      };
      egyKor().catch((e) => console.error('A hero-animáció leállt:', e));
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
