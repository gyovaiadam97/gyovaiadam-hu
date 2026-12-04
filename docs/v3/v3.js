// gyovaiadam.hu v3: videós szoftver-bemutató, ajánlatkérő űrlap, görgetéses megjelenés.
(() => {
  const csendes = matchMedia('(prefers-reduced-motion: reduce)').matches;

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
