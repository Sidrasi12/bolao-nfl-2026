Bolao.Dashboard = {
  weekStartTuesday(week) {
    // Terça-feira de início da Semana 1 (08/09/2026 00:00 Brasília)
    const weekOne = new Date(2026, 8, 8, 0, 0, 0, 0);
    return new Date(weekOne.getTime() + (week - 1) * 7 * 24 * 60 * 60 * 1000);
  },

  currentWeek() {
    const now = new Date();
    const brasilia = new Date(
      now.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' })
    );

    const weekOneTuesday = new Date(2026, 8, 8, 0, 0, 0, 0);
    const elapsed = brasilia.getTime() - weekOneTuesday.getTime();
    const calculated = Math.floor(elapsed / (7 * 24 * 60 * 60 * 1000)) + 1;

    return Math.max(1, Math.min(22, calculated));
  },

  // Última rodada fechada (vira toda terça-feira às 00:00)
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
          O pódio da rodada anterior será exibido aqui após a apuração da primeira rodada (atualizado toda terça-feira).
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
          <span class="muted">${weekLabel} · Atualizado toda terça-feira</span>
        </div>
      </div>

      <div class="dash-podium-grid">
        ${medals.map((medal, idx) => {
          const player = podiumUsers[idx];
          if (!player) {
            return `
              <div class="dash-podium-card ${medal.cls} is-empty">
                <div class="dash-podium-pos">${medal.label}</div>
                <div class="dash-podium-name muted">Aguardando</div>
                <div class="dash-podium-medal">${medal.icon}</div>
              </div>
            `;
          }

          return `
            <div class="dash-podium-card ${medal.cls}">
              <div class="dash-podium-pos">${medal.label}</div>
              <div class="dash-podium-avatar">${this.renderAvatar(player)}</div>
              <div class="dash-podium-name" title="${player.name}">${player.name}</div>
              <div class="dash-podium-pts">${this.formatPoints(player.roundPoints)} pts</div>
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
      const currentStandings = this.buildOverallRanking(users, scores, Infinity);
      const me = currentStandings.rankMap.get(Bolao.Auth.user.uid);

      document.querySelector('#my-points').textContent = me
        ? this.formatPoints(me.total)
        : '0,00';
      document.querySelector('#my-rank').textContent = me
        ? this.formatOrdinal(me.rank)
        : '—';

      // 2. Pódio da rodada anterior (atualizado toda terça-feira)
      // Se a rodada anterior imediata ainda não foi apurada, usa a última rodada apurada <= prevWeek
      const completedOrders = [...new Set(scores.map(s => this.chronologicalOrder(s)))]
        .filter(o => o > 0 && o <= prevWeek)
        .sort((a, b) => b - a);

      const podiumWeek = completedOrders[0] || 0;
      let podiumUsers = [];

      if (podiumWeek > 0) {
        podiumUsers = users
          .map(u => {
            const wScores = scores.filter(
              s => s.userId === u.uid && this.chronologicalOrder(s) === podiumWeek
            );
            const roundPoints = +wScores.reduce((sum, s) => sum + Number(s.points || 0), 0).toFixed(2);
            const winnerHits = wScores.reduce((sum, s) => sum + Number(s.winnerHits || 0), 0);
            const difficultyHits = wScores.reduce((sum, s) => sum + Number(s.difficultyHits || 0), 0);
            return {
              uid: u.uid,
              name: u.name || u.email || 'Participante',
              favoriteTeam: u.favoriteTeam || '',
              roundPoints,
              winnerHits,
              difficultyHits,
              hasScore: wScores.length > 0
            };
          })
          .filter(u => u.hasScore)
          .sort((a, b) =>
            b.roundPoints - a.roundPoints ||
            b.winnerHits - a.winnerHits ||
            b.difficultyHits - a.difficultyHits ||
            a.name.localeCompare(b.name, 'pt-BR')
          )
          .slice(0, 3);
      }

      document.querySelector('#dash-podium').innerHTML = this.renderPodium(podiumUsers, podiumWeek);

      // 3. Movimentação no ranking geral (compara standings após podiumWeek vs podiumWeek - 1)
      let risers = [];
      let fallers = [];

      if (podiumWeek >= 2) {
        const latestStandings = this.buildOverallRanking(users, scores, podiumWeek);
        const beforeStandings = this.buildOverallRanking(users, scores, podiumWeek - 1);

        const deltas = latestStandings.list.map(player => {
          const prev = beforeStandings.rankMap.get(player.uid);
          const previousRank = prev ? prev.rank : player.rank;
          // Positivo = subiu posições (ex: era #11, foi para #8 => delta = +3)
          const delta = previousRank - player.rank;
          return {
            uid: player.uid,
            name: player.name,
            favoriteTeam: player.favoriteTeam,
            currentRank: player.rank,
            previousRank,
            delta
          };
        });

        risers = deltas
          .filter(d => d.delta > 0)
          .sort((a, b) => b.delta - a.delta || a.currentRank - b.currentRank)
          .slice(0, 5);

        fallers = deltas
          .filter(d => d.delta < 0)
          .sort((a, b) => a.delta - b.delta || b.currentRank - a.currentRank)
          .slice(0, 5);
      }

      document.querySelector('#dash-movers-up').innerHTML = this.renderMoversList(risers, 'up');
      document.querySelector('#dash-movers-down').innerHTML = this.renderMoversList(fallers, 'down');
    } catch (error) {
      document.querySelector('#my-points').textContent = '--';
      document.querySelector('#my-rank').textContent = '--';
      document.querySelector('#dash-podium').innerHTML =
        '<div class="card">Não foi possível carregar o pódio da rodada.</div>';
      document.querySelector('#dash-movers-up').innerHTML =
        '<div class="muted">Erro ao carregar.</div>';
      document.querySelector('#dash-movers-down').innerHTML =
        '<div class="muted">Erro ao carregar.</div>';
      console.error('Falha ao carregar o dashboard:', error);
    }
  }
};
