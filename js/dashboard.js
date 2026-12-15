Bolao.Dashboard = {
  weekStartTuesday(week) {
    // Terça-feira de início da Semana 1 (08/09/2026 06:00 Brasília)
    const weekOne = new Date(2026, 8, 8, 6, 0, 0, 0);
    return new Date(weekOne.getTime() + (week - 1) * 7 * 24 * 60 * 60 * 1000);
  },

  currentWeek() {
    const now = new Date();
    const brasilia = new Date(
      now.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' })
    );

    // A semana vira toda terça-feira às 06:00
    const weekOneTuesday = new Date(2026, 8, 8, 6, 0, 0, 0);
    const elapsed = brasilia.getTime() - weekOneTuesday.getTime();
    const calculated = Math.floor(elapsed / (7 * 24 * 60 * 60 * 1000)) + 1;

    return Math.max(1, Math.min(22, calculated));
  },

  // Última rodada fechada (vira toda terça-feira às 06:00)
  previousCompletedWeek() {
    const current = this.currentWeek();
    return Math.max(0, current - 1);
  },

  formatPoints(value) {
    return Number(value || 0).toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  },

  formatOrdinal(pos) {
    return pos ? `${pos}º` : '—';
  },

  // Converte stage + week em uma ordem cronológica única (1..22)
  chronologicalOrder(scoreDoc) {
    const w = Number(scoreDoc.week || 0);
    if (scoreDoc.stage === 'playoffs') return 18 + w;
    return w;
  },

  buildOverallRanking(users, scores, maxChronoWeek = Infinity) {
    const list = users.map(u => {
      const userScores = scores.filter(
        s => s.userId === u.uid && this.chronologicalOrder(s) <= maxChronoWeek
      );

      const roundPts = userScores.reduce((sum, s) => sum + Number(s.points || 0), 0);
      const preseasonPts = Number(u.preseasonPoints || 0);
      const total = +(roundPts + preseasonPts).toFixed(2);
      const winnerHits = userScores.reduce((sum, s) => sum + Number(s.winnerHits || 0), 0);
      const difficultyHits = userScores.reduce((sum, s) => sum + Number(s.difficultyHits || 0), 0);

      return {
        uid: u.uid,
        name: u.name || u.email || 'Participante',
        favoriteTeam: u.favoriteTeam || '',
        total,
        winnerHits,
        difficultyHits
      };
    });

    list.sort((a, b) =>
      b.total - a.total ||
      b.winnerHits - a.winnerHits ||
      b.difficultyHits - a.difficultyHits ||
      a.name.localeCompare(b.name, 'pt-BR')
    );

    const rankMap = new Map();
    list.forEach((item, index) => {
      item.rank = index + 1;
      rankMap.set(item.uid, item);
    });

    return { list, rankMap };
  },

  renderAvatar(user) {
    const team = typeof Bolao.teamByAbbr === 'function'
      ? Bolao.teamByAbbr(user.favoriteTeam)
      : null;

    if (team?.logo) {
      return `<img class="dash-avatar-img" src="${team.logo}" alt="${team.name}" title="${team.name}">`;
    }

    const initials = (user.name || '?')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map(part => part[0]?.toUpperCase() || '')
      .join('');

    return `<span class="dash-avatar-fallback">${initials || '🏈'}</span>`;
  },

  renderPodium(podiumUsers, refWeek) {
    if (!refWeek || !podiumUsers.length) {
      return `
        <div class="card dash-empty">
          O pódio da rodada anterior será exibido aqui após a apuração da primeira rodada (atualizado toda terça-feira às 06h).
        </div>
      `;
    }

    const medals = [
      { pos: 1, cls: 'gold', icon: '🥇', label: '1º Lugar' },
      { pos: 2, cls: 'silver', icon: '🥈', label: '2º Lugar' },
      { pos: 3, cls: 'bronze', icon: '🥉', label: '3º Lugar' }
    ];

    const weekLabel = refWeek <= 18
      ? `Rodada ${refWeek}`
      : (['Wild Card', 'Divisional', 'Finais de Conferência', 'Super Bowl'][refWeek - 19] || `Rodada ${refWeek}`);

    return `
      <div class="dash-podium-header">
        <div>
          <h2>Pódio da rodada anterior</h2>
          <span class="muted">${weekLabel} · Atualizado toda terça-feira às 06h</span>
        </div>
      </div>

      <div class="dash-podium-grid">
        ${medals.map((medal, idx) => {
          const player = podiumUsers[idx];
          if (!player) {
            return `
              <div class="dash-podium-card \${medal.cls} is-empty">
                <div class="dash-podium-pos">\${medal.label}</div>
                <div class="dash-podium-name muted">Aguardando</div>
                <div class="dash-podium-medal">\${medal.icon}</div>
              </div>
            `;
          }

          return `
            <div class="dash-podium-card \${medal.cls}">
              <div class="dash-podium-pos">\${medal.label}</div>
              <div class="dash-podium-avatar">\${this.renderAvatar(player)}</div>
              <div class="dash-podium-name" title="${player.name}">${player.name}</div>
              <div class="dash-podium-pts">\${this.formatPoints(player.roundPoints)} pts</div>
              <div class="dash-podium-medal" aria-label="Medalha ${medal.cls}">${medal.icon}</div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  },

  renderMoversList(items, type) {
    const isUp = type === 'up';
    if (!items.length) {
      return `<div class="muted dash-movers-empty">Sem variação de posições registrada ainda.</div>`;
    }

    return items.map(item => `
      <div class="dash-mover-row">
        <div class="dash-mover-left">
          ${this.renderAvatar(item)}
          <div class="dash-mover-info">
            <div class="dash-mover-name" title="${item.name}">${item.name}</div>
            <div class="dash-mover-sub">Geral #${item.currentRank}</div>
          </div>
        </div>
        <div class="dash-mover-delta ${isUp ? 'is-up' : 'is-down'}">
          ${isUp ? '▲' : '▼'} ${Math.abs(item.delta)}
        </div>
      </div>
    `).join('');
  },

  async render() {
    const week = this.currentWeek();
    const prevWeek = this.previousCompletedWeek();
    localStorage.setItem('bolao_week', String(week));

    Bolao.App.content(`
      <div class="hero">
        <h1>Olá, ${Bolao.Auth.user.name}! 🏈</h1>
        <p>Acompanhe a rodada, registre seus palpites e dispute o topo.</p>
      </div>

      <div class="grid">
        <div class="card">
          <div class="muted">Rodada atual</div>
          <div class="metric">${week}</div>
        </div>
        <div class="card">
          <div class="muted">Pontos acumulados</div>
          <div class="metric" id="my-points">...</div>
        </div>
        <div class="card">
          <div class="muted">Posição na classificação geral</div>
          <div class="metric" id="my-rank">...</div>
        </div>
      </div>

      <section id="dash-podium" class="dash-section">
        <div class="card">Carregando pódio da rodada anterior...</div>
      </section>

      <section class="dash-movers-grid">
        <div class="card dash-movers-card">
          <div class="dash-movers-title is-up">
            <span>↗ Subindo a ladeira</span>
            <small class="muted">Top 5 altas</small>
          </div>
          <div id="dash-movers-up" class="dash-movers-list">
            <div class="muted">Calculando variações...</div>
          </div>
        </div>

        <div class="card dash-movers-card">
          <div class="dash-movers-title is-down">
            <span>↘ Caindo pelas tabelas</span>
            <small class="muted">Top 5 quedas</small>
          </div>
          <div id="dash-movers-down" class="dash-movers-list">
            <div class="muted">Calculando variações...</div>
          </div>
        </div>
      </section>
    `);

    try {
      const [usersSnap, scoresSnap] = await Promise.all([
        Bolao.db.collection('users').get(),
        Bolao.db.collection('roundScores')
          .where('season', '==', BOLAO_CONFIG.season)
          .get()
      ]);

      const users = usersSnap.docs
        .map(d => ({ uid: d.id, ...d.data() }))
        .filter(u => u.active !== false);

      const scores = scoresSnap.docs.map(d => d.data());

      // 1. Classificação geral atualizada (todas as rodadas já apuradas)
      const currentStandings = this.buildOverallRanking(users,
