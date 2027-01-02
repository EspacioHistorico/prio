(() => {
  let allNews = [];
  let allTiers = [];
  let allProBuilds = [];
  let activePatch = '16.24.1';
  let currentNewsCat = 'all';
  let currentTierRole = 'ALL';
  let currentProRole = 'ALL';
  let currentProQuery = '';

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(url) {
    const s = String(url || '').trim();
    if (s.startsWith('https://') || s.startsWith('http://') || s.startsWith('#')) return s;
    return '#';
  }

  function formatDate(iso) {
    try {
      const d = new Date(iso);
      const diffH = Math.max(0, Math.round((Date.now() - d.getTime()) / 3600000));
      if (diffH < 1) return 'Hace menos de 1 h';
      if (diffH < 24) return `Hace ${diffH} h`;
      return d.toLocaleDateString('es-CL', { day: 'numeric', month: 'short' });
    } catch {
      return '';
    }
  }

  function renderNews() {
    const featuredEl = document.getElementById('news-featured');
    const gridEl = document.getElementById('news-grid');
    const filtered =
      currentNewsCat === 'all'
        ? allNews
        : allNews.filter((a) => a.category === currentNewsCat);

    if (!filtered.length) {
      featuredEl.innerHTML = '';
      gridEl.innerHTML = '<div class="glass-card skeleton-card">No hay noticias en esta categoría por ahora.</div>';
      return;
    }

    const [first, ...rest] = filtered;
    const isExt = first.link.startsWith('http');
    featuredEl.innerHTML = `
      <a class="news-hero-card" href="${esc(safeUrl(first.link))}" ${isExt ? 'target="_blank" rel="noreferrer"' : ''}>
        <img class="news-hero-img" src="${esc(safeUrl(first.imageUrl))}" alt="${esc(first.title)}" loading="lazy" />
        <div class="news-hero-body">
          <span class="feature-tag ${first.category === 'parche' ? 'gold' : first.category === 'esports' ? 'purple' : first.category === 'meta' ? 'green' : 'cyan'}">
            ${esc(first.category.toUpperCase())} · DESTACADA
          </span>
          <h3 class="news-title" style="font-size:24px">${esc(first.title)}</h3>
          <p class="news-summary">${esc(first.summary || 'Última actualización de la comunidad y torneos de League of Legends.')}</p>
          <div class="news-meta">
            <span>${esc(first.source)}</span>
            <span>${esc(formatDate(first.publishedAt))}</span>
          </div>
        </div>
      </a>
    `;

    gridEl.innerHTML = rest
      .slice(0, 9)
      .map((a) => {
        const ext = a.link.startsWith('http');
        return `
          <a class="glass-card news-card" href="${esc(safeUrl(a.link))}" ${ext ? 'target="_blank" rel="noreferrer"' : ''}>
            <div class="news-thumb-wrap">
              <img class="news-thumb" src="${esc(safeUrl(a.imageUrl))}" alt="${esc(a.title)}" loading="lazy" />
              <span class="news-cat ${esc(a.category)}">${esc(a.category)}</span>
            </div>
            <div class="news-body">
              <h3 class="news-title">${esc(a.title)}</h3>
              <p class="news-summary">${esc(a.summary || 'Lee la cobertura completa de esta novedad de League of Legends.')}</p>
              <div class="news-meta">
                <span>${esc(a.source)}</span>
                <span>${esc(formatDate(a.publishedAt))}</span>
              </div>
            </div>
          </a>
        `;
      })
      .join('');
  }

  function renderTiers() {
    const tbody = document.getElementById('tier-tbody');
    const filtered =
      currentTierRole === 'ALL'
        ? allTiers
        : allTiers.filter((t) => String(t.role || '').toUpperCase() === currentTierRole);

    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="table-empty">Sin muestras para este rol todavía. Vuelve en unos minutos.</td></tr>';
      return;
    }

    tbody.innerHTML = filtered
      .slice(0, 25)
      .map((t) => {
        const tierCls = t.tier === 'S+' ? 'splus' : t.tier === 'S' ? 's' : 'a';
        const wrCls = t.winRate >= 52 ? 'green' : t.winRate < 48 ? 'red' : 'cyan';
        const icon = t.iconUrl
          ? `<img src="${esc(safeUrl(t.iconUrl))}" alt="${esc(t.championName)}" class="champ-icon" loading="lazy" />`
          : '';
        const coreHtml = [t.bootsItem, ...(t.coreItems || [])]
          .filter((id) => Number(id) > 0)
          .slice(0, 3)
          .map(
            (id) =>
              `<img class="item-icon" style="width:24px;height:24px" src="https://ddragon.leagueoflegends.com/cdn/${esc(activePatch)}/img/item/${Number(id)}.png" alt="Item ${Number(id)}" loading="lazy" />`
          )
          .join('');
        return `
          <tr style="cursor:pointer" data-pick-champ="${esc(t.championName || '')}" data-pick-role="${esc(t.role || '')}">
            <td><span class="tier-badge ${tierCls}">${esc(t.tier)}</span></td>
            <td><div class="champ-cell">${icon}<span>${esc(t.championName || `ID ${t.championId}`)}</span></div></td>
            <td class="muted">${esc(t.role)}</td>
            <td class="${wrCls}" style="font-weight:700">${Number(t.winRate || 0).toFixed(1)}%</td>
            <td>${Number(t.pickRate || 0).toFixed(1)}%</td>
            <td><div class="items-row" style="gap:4px">${coreHtml}</div></td>
            <td class="muted">${Number(t.games || 0)}</td>
          </tr>
        `;
      })
      .join('');
    tbody.querySelectorAll('[data-pick-champ]').forEach((tr) => {
      tr.addEventListener('click', () => {
        const name = tr.getAttribute('data-pick-champ');
        const role = tr.getAttribute('data-pick-role') || 'MIDDLE';
        const sel = document.getElementById('exp-champ');
        if (sel && name) {
          for (const opt of sel.options) {
            if (opt.textContent === name || opt.value.toLowerCase() === name.toLowerCase()) {
              sel.value = opt.value;
              break;
            }
          }
          document.querySelectorAll('[data-exp-role]').forEach((b) => {
            b.classList.toggle('active', b.getAttribute('data-exp-role') === role.toUpperCase());
          });
          expRole = role.toUpperCase();
          void loadExplore();
          document.getElementById('explorador')?.scrollIntoView({ behavior: 'smooth' });
        }
      });
    });
  }

  function openInExplorer(champName, role) {
    const sel = document.getElementById('exp-champ');
    if (!sel || !champName) return;
    for (const opt of sel.options) {
      if (opt.textContent === champName || opt.value.toLowerCase() === champName.toLowerCase()) {
        sel.value = opt.value;
        break;
      }
    }
    const r = String(role || 'MIDDLE').toUpperCase();
    document.querySelectorAll('[data-exp-role]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-exp-role') === r);
    });
    expRole = r;
    void loadExplore();
    document.getElementById('explorador')?.scrollIntoView({ behavior: 'smooth' });
  }

  function renderProBuilds(records, patch) {
    if (Array.isArray(records)) allProBuilds = records;
    const grid = document.getElementById('pro-grid');
    const miniFeed = document.getElementById('hero-mini-feed');
    if (!allProBuilds.length) {
      grid.innerHTML = '<div class="glass-card skeleton-card">Sincronizando builds Pro &amp; Challenger...</div>';
      return;
    }

    const latest = allProBuilds[0];
    if (miniFeed && latest) {
      miniFeed.innerHTML = `
        <p class="mini-feed-label">${latest.isLiveMatch ? 'Última partida Challenger rastreada' : 'Build Pro destacada del parche'}</p>
        <div class="mini-feed-row">
          <div class="pro-player">
            ${latest.iconUrl ? `<img src="${esc(safeUrl(latest.iconUrl))}" class="champ-icon" alt="" />` : ''}
            <div>
              <div class="pro-name">${esc(latest.playerName)} · ${esc(latest.championName || '')}</div>
              <div class="pro-sub">${esc(latest.region)} · ${esc(latest.subtitle || latest.enemyChampionName || '—')}</div>
            </div>
          </div>
          <span class="wl-pill ${latest.win ? 'win' : 'loss'}">${latest.isLiveMatch ? (latest.win ? 'LIVE WIN' : 'LIVE LOSS') : 'PRO META'}</span>
        </div>
      `;
    }

    const q = currentProQuery.trim().toLowerCase();
    const filtered = allProBuilds.filter((r) => {
      if (currentProRole !== 'ALL' && String(r.role || '').toUpperCase() !== currentProRole) return false;
      if (q) {
        const hay = `${r.championName || ''} ${r.championKey || ''} ${r.playerName || ''} ${r.region || ''} ${r.subtitle || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (!filtered.length) {
      grid.innerHTML = '<div class="glass-card skeleton-card">No hay builds que coincidan con ese filtro.</div>';
      return;
    }

    grid.innerHTML = filtered
      .slice(0, 18)
      .map((r) => {
        const items = [r.bootsItem, ...(r.coreItems || [])]
          .filter((id) => Number(id) > 0)
          .slice(0, 5)
          .map(
            (id) =>
              `<img class="item-icon" src="https://ddragon.leagueoflegends.com/cdn/${esc(patch || activePatch)}/img/item/${Number(id)}.png" alt="Item ${Number(id)}" loading="lazy" />`
          )
          .join('');
        const pillText = r.isLiveMatch
          ? `${r.win ? 'WIN' : 'LOSS'} ${r.kda}`
          : r.kda || 'PRO META';
        return `
          <article class="glass-card pro-card" style="cursor:pointer" data-pro-champ="${esc(r.championName || '')}" data-pro-role="${esc(r.role || '')}">
            <div class="pro-top">
              <div class="pro-player">
                ${r.iconUrl ? `<img src="${esc(safeUrl(r.iconUrl))}" alt="${esc(r.championName || '')}" class="champ-icon" loading="lazy" />` : ''}
                <div>
                  <div class="pro-name">${esc(r.playerName)}</div>
                  <div class="pro-sub">${esc(r.region)} · ${esc(r.championName || '')} ${esc(r.role)}</div>
                </div>
              </div>
              <span class="wl-pill ${r.win ? 'win' : 'loss'}">${esc(pillText)}</span>
            </div>
            <div class="pro-sub">${esc(r.subtitle || `vs ${r.enemyChampionName || 'Matchup'}`)} · Parche ${esc(r.patch || patch || activePatch)}</div>
            <div class="items-row">${items}</div>
          </article>
        `;
      })
      .join('');

    grid.querySelectorAll('[data-pro-champ]').forEach((card) => {
      card.addEventListener('click', () => {
        openInExplorer(card.getAttribute('data-pro-champ'), card.getAttribute('data-pro-role'));
      });
    });
  }

  function wireFilters() {
    document.querySelectorAll('[data-news-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-news-cat]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        currentNewsCat = btn.getAttribute('data-news-cat') || 'all';
        renderNews();
      });
    });

    document.querySelectorAll('[data-tier-role]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-tier-role]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        currentTierRole = btn.getAttribute('data-tier-role') || 'ALL';
        renderTiers();
      });
    });

    document.querySelectorAll('[data-pro-role]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-pro-role]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        currentProRole = btn.getAttribute('data-pro-role') || 'ALL';
        renderProBuilds(null, activePatch);
      });
    });

    const proSearch = document.getElementById('pro-search');
    if (proSearch) {
      proSearch.addEventListener('input', () => {
        currentProQuery = proSearch.value || '';
        renderProBuilds(null, activePatch);
      });
    }
  }

  function startAmbientCanvas() {
    const canvas = document.getElementById('ambient-canvas');
    if (!canvas) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = (canvas.width = window.innerWidth);
    let h = (canvas.height = window.innerHeight);
    window.addEventListener('resize', () => {
      w = canvas.width = window.innerWidth;
      h = canvas.height = window.innerHeight;
    });

    const colors = ['#22d3ee', '#38bdf8', '#e9b949', '#fde68a'];
    const embers = Array.from({ length: 48 }, () => ({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 0.7 + Math.random() * 1.9,
      vx: (Math.random() - 0.5) * 0.24,
      vy: -0.15 - Math.random() * 0.35,
      a: 0.2 + Math.random() * 0.5,
      c: colors[Math.floor(Math.random() * colors.length)],
    }));

    const sparks = [];
    const nowDate = new Date();
    const isNewYear = (nowDate.getMonth() === 11 && nowDate.getDate() >= 28) || (nowDate.getMonth() === 0 && nowDate.getDate() <= 3);
    let nextBurst = performance.now() + 800;

    function burst() {
      const left = Math.random() > 0.5;
      const cx = left ? w * (0.06 + Math.random() * 0.16) : w * (0.78 + Math.random() * 0.16);
      const cy = h * (0.14 + Math.random() * 0.35);
      const c = colors[Math.floor(Math.random() * colors.length)];
      for (let i = 0; i < 18; i++) {
        const ang = (Math.PI * 2 * i) / 18;
        const spd = 0.7 + Math.random() * 1.5;
        sparks.push({ x: cx, y: cy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 0, max: 58, c });
      }
    }

    function frame(now) {
      if (!document.hidden) {
        ctx.clearRect(0, 0, w, h);
        for (const p of embers) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.y < -8) { p.y = h + 8; p.x = Math.random() * w; }
          ctx.globalAlpha = p.a;
          ctx.fillStyle = p.c;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
        if (isNewYear && now >= nextBurst && sparks.length < 80) {
          burst();
          nextBurst = now + 2400 + Math.random() * 2400;
        }
        for (let i = sparks.length - 1; i >= 0; i--) {
          const s = sparks[i];
          s.x += s.vx;
          s.y += s.vy;
          s.vy += 0.012;
          s.vx *= 0.985;
          s.life += 1;
          if (s.life >= s.max) { sparks.splice(i, 1); continue; }
          ctx.globalAlpha = (1 - s.life / s.max) * 0.55;
          ctx.fillStyle = s.c;
          ctx.beginPath();
          ctx.arc(s.x, s.y, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  let countdownTimerId = null;

  function pad2(n) {
    return String(Math.max(0, Math.floor(n))).padStart(2, '0');
  }

  function startPromoCountdown(endsAtIso) {
    const endMs = Date.parse(endsAtIso || '2027-01-31T23:59:59-03:00');
    const safeEnd = Number.isFinite(endMs) ? endMs : Date.parse('2027-01-31T23:59:59-03:00');

    const greetingPill = document.getElementById('seasonal-greeting-pill');
    if (greetingPill) {
      const now = new Date();
      const isNewYearWeek = now.getFullYear() === 2027 && now.getMonth() === 0 && now.getDate() <= 7;
      greetingPill.textContent = isNewYearWeek
        ? '🎆 ¡FELIZ AÑO NUEVO 2027, INVOCADOR! · Que este año subas de Elo en la Grieta'
        : '☀️ PROMO VACACIONES 2027 · Nueva Temporada en la Grieta';
    }

    const tick = () => {
      const diff = Math.max(0, safeEnd - Date.now());
      const days = Math.floor(diff / 86400000);
      const hours = Math.floor((diff % 86400000) / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      const secs = Math.floor((diff % 60000) / 1000);

      const dEl = document.getElementById('cd-days');
      const hEl = document.getElementById('cd-hours');
      const mEl = document.getElementById('cd-mins');
      const sEl = document.getElementById('cd-secs');
      if (dEl) dEl.textContent = pad2(days);
      if (hEl) hEl.textContent = pad2(hours);
      if (mEl) mEl.textContent = pad2(mins);
      if (sEl) sEl.textContent = pad2(secs);

      const label = diff > 0
        ? `${pad2(days)}d ${pad2(hours)}h ${pad2(mins)}m ${pad2(secs)}s`
        : '¡Últimas horas!';
      const topEl = document.getElementById('topbar-countdown');
      if (topEl) topEl.textContent = label;
      const founderEl = document.getElementById('founder-countdown');
      if (founderEl) founderEl.textContent = label;
    };

    tick();
    if (countdownTimerId) clearInterval(countdownTimerId);
    countdownTimerId = setInterval(tick, 1000);
  }

  let expRole = 'UTILITY';
  const SPELL_FILES = {
    1: 'SummonerBoost.png', 3: 'SummonerExhaust.png', 4: 'SummonerFlash.png',
    6: 'SummonerHaste.png', 7: 'SummonerHeal.png', 11: 'SummonerSmite.png',
    12: 'SummonerTeleport.png', 14: 'SummonerDot.png', 21: 'SummonerBarrier.png',
  };
  const SPELL_NAMES = {
    1: 'Purificación', 3: 'Extenuación', 4: 'Destello', 6: 'Fantasma',
    7: 'Curación', 11: 'Castigo', 12: 'Teleportación', 14: 'Ignición', 21: 'Barrera',
  };

  async function loadExplore() {
    const out = document.getElementById('exp-output');
    const champSel = document.getElementById('exp-champ');
    const enemySel = document.getElementById('exp-enemy');
    if (!out || !champSel) return;
    const champ = champSel.value || 'Lux';
    const enemy = enemySel ? enemySel.value : '';
    try {
      const qs = new URLSearchParams({ champ, role: expRole });
      if (enemy) qs.set('enemy', enemy);
      const d = await fetch(`/api/champions/explore?${qs.toString()}`).then((r) => r.json());
      if (!d || !d.ok) {
        out.innerHTML = '<p class="muted">No se pudo cargar la build.</p>';
        return;
      }
      const p = d.patch || activePatch;
      const itemImgs = (ids) =>
        (ids || [])
          .filter((id) => Number(id) > 0)
          .map((id) => `<img class="item-icon" src="https://ddragon.leagueoflegends.com/cdn/${esc(p)}/img/item/${Number(id)}.png" alt="Item ${Number(id)}" loading="lazy" />`)
          .join('');
      const spellImgs = (ids) =>
        (ids || [])
          .map((id) => `<span style="display:inline-flex;align-items:center;gap:6px;margin-right:10px;font-size:12.5px;font-weight:700"><img class="item-icon" src="https://ddragon.leagueoflegends.com/cdn/${esc(p)}/img/spell/${esc(SPELL_FILES[id] || 'SummonerFlash.png')}" alt="" />${esc(SPELL_NAMES[id] || id)}</span>`)
          .join('');
      const matchesHtml = Array.isArray(d.proMatches) && d.proMatches.length > 0
        ? d.proMatches.map((m) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.06);font-size:12.5px"><span><strong>${esc(m.playerName)}</strong> (${esc(m.region)} · ${esc(m.kda)})</span><span class="wl-pill ${m.win ? 'win' : 'loss'}">${m.win ? 'WIN' : 'LOSS'}</span></div>`).join('')
        : '<p class="muted" style="font-size:12.5px;margin:0">Aún no hay partidas Challenger recientes para este campeón; se usa el meta oficial del parche.</p>';

      const countersHtml = Array.isArray(d.counters) && d.counters.length > 0
        ? d.counters.map((cnt) => `<div style="display:flex;align-items:flex-start;gap:8px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.06)"><img src="${esc(safeUrl(cnt.iconUrl))}" alt="${esc(cnt.champion)}" style="width:28px;height:28px;border-radius:3px;border:1px solid rgba(34,211,238,0.35);flex-shrink:0" /><div style="min-width:0"><strong style="font-size:12.5px">${esc(cnt.champion)}</strong><p class="muted" style="margin:2px 0 0;font-size:12px;line-height:1.35">${esc(cnt.reason)}</p></div></div>`).join('')
        : '<p class="muted" style="font-size:12.5px;margin:0">Sin counters registrados.</p>';

      out.innerHTML = `
        <div class="exp-grid">
          <div>
            <div class="exp-hero">
              <img src="${esc(safeUrl(d.champion.iconUrl))}" alt="${esc(d.champion.name)}" />
              <div>
                <h3 style="margin:0;font-size:24px">${esc(d.champion.name)} <span class="cyan" style="font-size:14px">· ${esc(d.role)}${d.enemy ? ` vs ${esc(d.enemy.name)}` : ''}</span></h3>
                <p class="muted" style="margin:2px 0 0;font-size:12.5px">${esc(d.roleNote)}${d.damageType ? ` · Daño <strong>${esc(d.damageType)}</strong>` : ''}</p>
              </div>
            </div>
            ${(d.powerspike || d.tradeTip) ? `<div class="exp-box"><h4>Pico de poder y consejo clave</h4>${d.powerspike ? `<p style="margin:0 0 4px;font-size:12.5px"><strong>Pico:</strong> ${esc(d.powerspike)}</p>` : ''}${d.keyThreatSpell ? `<p style="margin:0 0 4px;font-size:12.5px"><strong>Habilidad clave:</strong> ${esc(d.keyThreatSpell)}</p>` : ''}${d.tradeTip ? `<p class="muted" style="margin:0;font-size:12px">${esc(d.tradeTip)}</p>` : ''}</div>` : ''}
            ${d.matchupTip ? `<div class="exp-box" style="border-color:rgba(233,185,73,0.5);background:rgba(233,185,73,0.08)"><h4>Consejo de counterplay</h4><p style="margin:0;font-size:13px">${esc(d.matchupTip)}</p></div>` : ''}
            <div class="exp-box">
              <h4>Objetos iniciales y botas</h4>
              <div class="items-row">${itemImgs(d.starters)} <span class="muted" style="margin:0 6px">+</span> ${itemImgs([d.boots])}</div>
            </div>
            <div class="exp-box">
              <h4>Build principal del rol (${esc(p)})</h4>
              <div class="items-row">${itemImgs(d.core)}</div>
            </div>
          </div>
          <div>
            <div class="exp-box">
              <h4>Hechizos recomendados</h4>
              <div style="display:flex;flex-wrap:wrap;gap:6px">${spellImgs(d.spells)}</div>
            </div>
            <div class="exp-box">
              <h4>Runas (${esc(d.runes?.style || '')} · ${esc(d.runes?.keystone || '')})</h4>
              <p class="muted" style="margin:0;font-size:12.5px">Rama principal: <strong>${esc(d.runes?.keystone || '')}</strong> · Fragmentos validados para el cliente de LoL (sin triángulo rojo).</p>
            </div>
            <div class="exp-box">
              <h4>Mejores counters contra ${esc(d.champion.name)}</h4>
              ${countersHtml}
            </div>
            <div class="exp-box">
              <h4>Partidas Challenger acumuladas</h4>
              ${matchesHtml}
            </div>
          </div>
        </div>
      `;
    } catch {
      out.innerHTML = '<p class="muted">Error cargando build del explorador.</p>';
    }
  }

  function wirePortalTools() {
    const scoutForm = document.getElementById('scout-form');
    const scoutInput = document.getElementById('scout-input');
    const scoutRegion = document.getElementById('scout-region');
    const scoutSuggest = document.getElementById('scout-suggest');
    const resEl = document.getElementById('scout-result');
    const RECENT_KEY = 'prio_recent_scouts';

    let suggestItems = [];
    let activeIdx = -1;
    let debounceTimer = null;

    function loadRecents() {
      try {
        const arr = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
        return Array.isArray(arr) ? arr.slice(0, 5) : [];
      } catch {
        return [];
      }
    }

    function saveRecent(item) {
      if (!item || !item.riotId) return;
      try {
        const prev = loadRecents().filter((x) => (x.riotId || '').toLowerCase() !== item.riotId.toLowerCase());
        prev.unshift({
          id: item.id || '',
          displayName: item.displayName || item.riotId.split('#')[0],
          riotId: item.riotId,
          region: item.region || 'LA2',
          regionLabel: item.regionLabel || item.region || 'LAS',
          team: item.team || 'Reciente',
          iconUrl: item.iconUrl || '',
          type: 'recent',
        });
        localStorage.setItem(RECENT_KEY, JSON.stringify(prev.slice(0, 5)));
      } catch {
        // ignorar storage errors
      }
    }

    function closeSuggest() {
      if (!scoutSuggest) return;
      scoutSuggest.hidden = true;
      scoutInput?.setAttribute('aria-expanded', 'false');
      activeIdx = -1;
    }

    function renderSuggestList(items, headLabel) {
      if (!scoutSuggest) return;
      suggestItems = items;
      activeIdx = -1;
      if (!items.length) {
        scoutSuggest.innerHTML = '<div class="scout-suggest-head">Sin coincidencias — agrega #TAG para buscar en Riot</div>';
        scoutSuggest.hidden = false;
        scoutInput?.setAttribute('aria-expanded', 'true');
        return;
      }
      scoutSuggest.innerHTML = `
        <div class="scout-suggest-head">${esc(headLabel)}</div>
        ${items
          .map((item, idx) => {
            const avatar = item.iconUrl
              ? `<img class="scout-suggest-icon" src="${esc(safeUrl(item.iconUrl))}" alt="" loading="lazy" />`
              : `<span class="scout-suggest-icon scout-suggest-icon-fallback">${esc((item.displayName || '?').slice(0, 1).toUpperCase())}</span>`;
            const sub = item.team || (item.signatureChamps || []).slice(0, 3).join(' · ') || item.tier || '';
            return `
              <button type="button" class="scout-suggest-item" role="option" data-suggest-idx="${idx}">
                <span class="scout-suggest-left">
                  ${avatar}
                  <span style="min-width:0">
                    <span class="scout-suggest-name">${esc(item.displayName || item.riotId)}<span class="scout-suggest-tag">${esc(item.riotId || '')}</span></span>
                    <span class="scout-suggest-meta" style="display:block">${esc(sub)}</span>
                  </span>
                </span>
                <span class="scout-region-pill">${esc(item.regionLabel || item.region || 'LAS')}</span>
              </button>
            `;
          })
          .join('')}
      `;
      scoutSuggest.hidden = false;
      scoutInput?.setAttribute('aria-expanded', 'true');

      scoutSuggest.querySelectorAll('[data-suggest-idx]').forEach((btn) => {
        btn.addEventListener('mousedown', (ev) => {
          ev.preventDefault();
          const idx = Number(btn.getAttribute('data-suggest-idx'));
          const chosen = suggestItems[idx];
          if (chosen) void pickSuggestion(chosen);
        });
      });
    }

    function updateHighlight() {
      if (!scoutSuggest) return;
      scoutSuggest.querySelectorAll('[data-suggest-idx]').forEach((btn) => {
        const idx = Number(btn.getAttribute('data-suggest-idx'));
        btn.classList.toggle('active', idx === activeIdx);
      });
    }

    async function fetchSuggestions(rawQ) {
      const region = scoutRegion?.value || 'LA2';
      const q = String(rawQ || '').trim();
      try {
        const d = await fetch(`/api/scout/suggest?q=${encodeURIComponent(q)}&region=${encodeURIComponent(region)}`).then((r) => r.json());
        const apiItems = Array.isArray(d?.suggestions) ? d.suggestions : [];
        const recents = loadRecents().filter((r) => {
          if (!q) return true;
          const nq = q.toLowerCase();
          return (r.displayName || '').toLowerCase().includes(nq) || (r.riotId || '').toLowerCase().includes(nq);
        });
        const seen = new Set();
        const merged = [];
        for (const r of recents.slice(0, 2)) {
          const k = (r.riotId || '').toLowerCase();
          if (k && !seen.has(k)) {
            seen.add(k);
            merged.push({ ...r, team: 'Búsqueda reciente' });
          }
        }
        for (const it of apiItems) {
          const k = (it.riotId || '').toLowerCase();
          if (k && !seen.has(k)) {
            seen.add(k);
            merged.push(it);
          }
        }
        const label = q ? `Coincidencias para "${q}"` : 'Populares y recientes';
        renderSuggestList(merged.slice(0, 8), label);
      } catch {
        closeSuggest();
      }
    }

    function pickSuggestion(item) {
      closeSuggest();
      if (scoutRegion && item.region) scoutRegion.value = item.region;
      if (scoutInput) scoutInput.value = item.riotId || item.displayName || '';
      return runScoutSearch({
        query: item.riotId || item.displayName,
        region: item.region || scoutRegion?.value || 'LA2',
        playerId: item.type === 'custom' || item.type === 'recent' ? '' : item.id || '',
        displayName: item.displayName,
        regionLabel: item.regionLabel,
        iconUrl: item.iconUrl,
      });
    }

    function renderScoutCard(p, fallbackRegion) {
      const regLabel = p.regionLabel || fallbackRegion || 'LAS';
      const avatar = p.iconUrl
        ? `<img src="${esc(safeUrl(p.iconUrl))}" alt="" class="scout-suggest-icon" style="width:44px;height:44px" />`
        : '';
      const buildsHtml =
        Array.isArray(p.proBuilds) && p.proBuilds.length > 0
          ? `<div class="scout-pro-builds">
              ${p.proBuilds
                .map((b) => {
                  const icons = [b.bootsItem, ...(b.coreItems || [])]
                    .filter((id) => Number(id) > 0)
                    .slice(0, 4)
                    .map(
                      (id) =>
                        `<img src="https://ddragon.leagueoflegends.com/cdn/${esc(b.patch || activePatch)}/img/item/${Number(id)}.png" alt="Item ${Number(id)}" loading="lazy" />`
                    )
                    .join('');
                  return `
                    <button type="button" class="scout-build-mini" data-scout-open-champ="${esc(b.championName || '')}" data-scout-open-role="${esc(b.role || 'MIDDLE')}">
                      <div style="display:flex;align-items:center;gap:8px;min-width:0">
                        ${b.iconUrl ? `<img src="${esc(safeUrl(b.iconUrl))}" alt="" style="width:28px;height:28px;border-radius:4px;border:1px solid rgba(255,255,255,0.16)" />` : ''}
                        <div style="min-width:0">
                          <div style="font-size:12.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(b.championName || '')} · ${esc(b.role || '')}</div>
                          <div style="font-size:11px;color:#94adc7;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(b.subtitle || '')}</div>
                        </div>
                      </div>
                      <div class="scout-build-items">${icons}</div>
                    </button>
                  `;
                })
                .join('')}
            </div>`
          : '';

      const statsHtml = p.isProFallback
        ? `<span class="gold" style="font-weight:800">${esc(p.tier || 'CHALLENGER PRO')}</span>`
        : `
          <span class="gold" style="font-weight:800">${esc(p.tier)}${p.rank ? ` ${esc(p.rank)}` : ''} · ${Number(p.lp || 0)} LP</span>
          <span class="${(p.winRate || 0) >= 50 ? 'green' : 'red'}" style="font-weight:700">${p.winRate !== null ? `${Number(p.winRate)}% WR` : 'Sin rango'} (${Number(p.wins || 0)}W / ${Number(p.losses || 0)}L)</span>
          ${p.hotStreak ? '<span class="wl-pill win">RACHA 🔥</span>' : ''}
        `;

      const noteHtml = p.note
        ? `<p style="width:100%;margin:4px 0 0;font-size:12px;color:#fde68a">${esc(p.note)}</p>`
        : '';

      resEl.innerHTML = `
        <div class="scout-card">
          <div style="display:flex;align-items:center;gap:12px;min-width:0">
            ${avatar}
            <div style="min-width:0">
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px">
                <strong style="font-size:17px">${esc(p.displayName || p.riotId)}</strong>
                <span class="muted" style="font-size:12.5px">${esc(p.riotId)}</span>
                <span class="scout-region-pill">${esc(regLabel)}</span>
              </div>
              <div class="muted" style="font-size:12px;margin-top:2px">
                ${esc([p.team, p.role, p.level ? `Nv ${Number(p.level)}` : ''].filter(Boolean).join(' · '))}
              </div>
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:14px;align-items:center;font-size:13.5px">${statsHtml}</div>
          ${noteHtml}
          ${buildsHtml}
        </div>
      `;

      resEl.querySelectorAll('[data-scout-open-champ]').forEach((btn) => {
        btn.addEventListener('click', () => {
          openInExplorer(btn.getAttribute('data-scout-open-champ'), btn.getAttribute('data-scout-open-role'));
        });
      });
    }

    async function runScoutSearch({ query, region, playerId = '', displayName = '', regionLabel = '', iconUrl = '' }) {
      const q = String(query || '').trim();
      if (!q || !resEl) return;
      closeSuggest();
      resEl.innerHTML = '<p class="muted" style="font-size:13px;margin:0">Buscando coincidencias e invocador...</p>';
      try {
        const params = new URLSearchParams({ region, names: q });
        if (playerId) params.set('playerId', playerId);
        const d = await fetch(`/api/scout?${params.toString()}`).then((r) => r.json());

        if (d.disambiguate && Array.isArray(d.suggestions) && d.suggestions.length > 0) {
          resEl.innerHTML = `
            <div class="scout-card" style="display:block">
              <strong style="font-size:14px">¿Cuál de estos jugadores buscas?</strong>
              <div class="scout-disambig-grid">
                ${d.suggestions
                  .map(
                    (s, i) => `
                      <button type="button" class="scout-suggest-item" data-disambig-idx="${i}" style="border-color:rgba(255,255,255,0.12);background:rgba(5,10,20,0.65)">
                        <span class="scout-suggest-left">
                          ${s.iconUrl ? `<img class="scout-suggest-icon" src="${esc(safeUrl(s.iconUrl))}" alt="" />` : `<span class="scout-suggest-icon scout-suggest-icon-fallback">${esc((s.displayName || '?').slice(0, 1).toUpperCase())}</span>`}
                          <span style="min-width:0">
                            <span class="scout-suggest-name">${esc(s.displayName || s.riotId)}</span>
                            <span class="scout-suggest-meta" style="display:block">${esc(s.riotId)}</span>
                          </span>
                        </span>
                        <span class="scout-region-pill">${esc(s.regionLabel || s.region || region)}</span>
                      </button>
                    `
                  )
                  .join('')}
              </div>
            </div>
          `;
          resEl.querySelectorAll('[data-disambig-idx]').forEach((btn) => {
            btn.addEventListener('click', () => {
              const s = d.suggestions[Number(btn.getAttribute('data-disambig-idx'))];
              if (s) void pickSuggestion(s);
            });
          });
          return;
        }

        if (!d.ok && d.message) {
          resEl.innerHTML = `<div class="scout-card" style="border-color:rgba(233,185,73,0.55)"><span style="font-size:13px;color:#fde68a">${esc(d.message)}</span></div>`;
          return;
        }
        const p = (d.players || [])[0];
        if (!p) {
          resEl.innerHTML = '<p class="muted" style="font-size:13px;margin:0">No se encontró ese jugador. Elige una coincidencia de la lista o escribe el formato Nombre#TAG.</p>';
          return;
        }
        if (scoutRegion && p.region) scoutRegion.value = p.region;
        saveRecent({
          id: playerId,
          displayName: p.displayName || displayName || p.riotId.split('#')[0],
          riotId: p.riotId,
          region: p.region || region,
          regionLabel: p.regionLabel || regionLabel || region,
          iconUrl: p.iconUrl || iconUrl || '',
        });
        renderScoutCard(p, region);
      } catch {
        resEl.innerHTML = '<p class="muted" style="font-size:13px;margin:0">Error consultando perfil.</p>';
      }
    }

    if (scoutInput) {
      scoutInput.addEventListener('focus', () => void fetchSuggestions(scoutInput.value));
      scoutInput.addEventListener('input', () => {
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => void fetchSuggestions(scoutInput.value), 140);
      });
      scoutInput.addEventListener('keydown', (e) => {
        if (!scoutSuggest || scoutSuggest.hidden || !suggestItems.length) return;
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          activeIdx = (activeIdx + 1) % suggestItems.length;
          updateHighlight();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          activeIdx = (activeIdx - 1 + suggestItems.length) % suggestItems.length;
          updateHighlight();
        } else if (e.key === 'Escape') {
          closeSuggest();
        } else if (e.key === 'Enter' && activeIdx >= 0) {
          e.preventDefault();
          const chosen = suggestItems[activeIdx];
          if (chosen) void pickSuggestion(chosen);
        }
      });
    }

    if (scoutRegion) {
      scoutRegion.addEventListener('change', () => {
        if (scoutSuggest && !scoutSuggest.hidden) {
          void fetchSuggestions(scoutInput?.value || '');
        }
      });
    }

    document.addEventListener('click', (e) => {
      if (!scoutForm?.contains(e.target)) closeSuggest();
    });

    document.querySelectorAll('[data-quick-player]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const qp = chip.getAttribute('data-quick-player') || '';
        const qr = chip.getAttribute('data-quick-region') || 'KR';
        if (scoutRegion) scoutRegion.value = qr;
        if (scoutInput) scoutInput.value = chip.textContent || qp;
        void runScoutSearch({ query: qp, region: qr, playerId: qp, displayName: chip.textContent || qp });
      });
    });

    if (scoutForm) {
      scoutForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const region = scoutRegion?.value || 'LA2';
        const name = (scoutInput?.value || '').trim();
        void runScoutSearch({ query: name, region });
      });
    }

    document.querySelectorAll('[data-exp-role]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-exp-role]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        expRole = btn.getAttribute('data-exp-role') || 'MIDDLE';
        void loadExplore();
      });
    });

    const champSel = document.getElementById('exp-champ');
    const enemySel = document.getElementById('exp-enemy');
    if (champSel) champSel.addEventListener('change', () => void loadExplore());
    if (enemySel) enemySel.addEventListener('change', () => void loadExplore());

    void fetch('/api/champions/list.json')
      .then((r) => r.json())
      .then((d) => {
        if (!Array.isArray(d?.champions)) return;
        const opts = d.champions.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
        if (champSel) {
          champSel.innerHTML = opts;
          champSel.value = 'Lux';
        }
        if (enemySel) {
          enemySel.innerHTML = `<option value="">vs Sin rival específico</option>${opts}`;
        }
        void loadExplore();
      })
      .catch(() => {});
  }

  async function init() {
    wireFilters();
    wirePortalTools();
    startAmbientCanvas();
    startPromoCountdown('2027-01-31T23:59:59-03:00');
    const closeBtn = document.getElementById('promo-topbar-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        const bar = document.getElementById('promo-topbar');
        if (bar) bar.style.display = 'none';
      });
    }
    const [cfgRes, newsRes, tierRes, proRes] = await Promise.allSettled([
      fetch('/api/site-config.json').then((r) => r.json()),
      fetch('/api/news.json').then((r) => r.json()),
      fetch('/tier-list.json').then((r) => r.json()),
      fetch('/pro-builds.json').then((r) => r.json()),
    ]);

    if (cfgRes.status === 'fulfilled' && cfgRes.value) {
      const cfg = cfgRes.value;
      activePatch = cfg.patch || activePatch;
      document.getElementById('nav-patch').textContent = `PARCHE ${activePatch}`;
      document.getElementById('stat-patch').textContent = activePatch;
      document.getElementById('stat-builds').textContent = String(cfg.totalProBuilds ?? 0);
      document.getElementById('dl-version').textContent = cfg.version || '0.1.0';
      document.getElementById('hero-ticker-text').textContent =
        `Prio Cloud Activo · Parche ${activePatch} · ${cfg.totalProBuilds || 0} Builds Challenger Reales · 0% Ads`;
      if (cfg.promo?.endsAt) {
        startPromoCountdown(cfg.promo.endsAt);
      }

      if (cfg.checkoutMonthlyUrl && cfg.checkoutMonthlyUrl.startsWith('http')) {
        const b = document.getElementById('btn-checkout-monthly');
        if (b) { b.href = cfg.checkoutMonthlyUrl; b.target = '_blank'; b.rel = 'noreferrer'; }
      }
      if (cfg.checkoutAnnualUrl && cfg.checkoutAnnualUrl.startsWith('http')) {
        const b = document.getElementById('btn-checkout-annual');
        if (b) { b.href = cfg.checkoutAnnualUrl; b.target = '_blank'; b.rel = 'noreferrer'; }
      }
      if (cfg.checkoutFounderUrl && cfg.checkoutFounderUrl.startsWith('http')) {
        for (const id of ['btn-checkout-founder', 'btn-promo-buy-founder', 'topbar-buy-btn']) {
          const b = document.getElementById(id);
          if (b) { b.href = cfg.checkoutFounderUrl; b.target = '_blank'; b.rel = 'noreferrer'; }
        }
      }
      const isMac = /mac/i.test(navigator.userAgent || '');
      const dlBtn = document.getElementById('download-main-btn');
      const macBtn = document.getElementById('download-mac-btn');
      const heroBtn = document.getElementById('hero-download-btn');
      const noteEl = document.getElementById('download-note');
      if (cfg.downloadUrl && cfg.downloadUrl.startsWith('http')) {
        dlBtn.href = cfg.downloadUrl;
        dlBtn.textContent = `Descargar Prio v${cfg.version || '0.1.0'} (.exe)`;
        if (!isMac && heroBtn) heroBtn.href = cfg.downloadUrl;
      }
      if (macBtn && cfg.downloadMacUrl && cfg.downloadMacUrl.startsWith('http')) {
        macBtn.href = cfg.downloadMacUrl;
        macBtn.textContent = `Descargar Prio v${cfg.version || '0.1.0'} (.dmg)`;
        if (isMac && heroBtn) {
          heroBtn.href = cfg.downloadMacUrl;
          heroBtn.textContent = 'Descargar Prio para macOS';
        }
      }
      if (noteEl && (cfg.downloadUrl || cfg.downloadMacUrl)) {
        noteEl.textContent =
          'Descarga directa oficial con auto-actualización integrada.';
      }
    }

    // Selector interactivo de los 5 Reinos Vivos en la web
    document.querySelectorAll('[data-realm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-realm]').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const realm = btn.getAttribute('data-realm') || 'hextech';
        document.documentElement.setAttribute('data-realm', realm);
      });
    });

    if (newsRes.status === 'fulfilled' && Array.isArray(newsRes.value?.articles)) {
      allNews = newsRes.value.articles;
      renderNews();
    }

    if (tierRes.status === 'fulfilled' && Array.isArray(tierRes.value?.entries)) {
      allTiers = tierRes.value.entries;
      renderTiers();
    }

    if (proRes.status === 'fulfilled' && Array.isArray(proRes.value?.records)) {
      renderProBuilds(proRes.value.records, proRes.value.patch || activePatch);
      const badge = document.getElementById('pro-builds-badge');
      const liveCnt = Number(proRes.value.liveRecords || 0);
      badge.textContent = liveCnt > 0
        ? `${liveCnt} LIVE + ${proRes.value.records.length} BUILDS PRO`
        : `${proRes.value.records.length} BUILDS PRO & OTP ACTIVAS`;
    }

    // Auto-refresco silencioso cada 5 minutos
    setInterval(() => {
      void Promise.allSettled([
        fetch('/api/news.json').then((r) => r.json()),
        fetch('/tier-list.json').then((r) => r.json()),
        fetch('/pro-builds.json').then((r) => r.json()),
      ]).then(([nr, tr, pr]) => {
        if (nr.status === 'fulfilled' && Array.isArray(nr.value?.articles)) {
          allNews = nr.value.articles;
          renderNews();
        }
        if (tr.status === 'fulfilled' && Array.isArray(tr.value?.entries)) {
          allTiers = tr.value.entries;
          renderTiers();
        }
        if (pr.status === 'fulfilled' && Array.isArray(pr.value?.records)) {
          renderProBuilds(pr.value.records, pr.value.patch || activePatch);
        }
      });
    }, 300000);
  }

  void init();
})();
