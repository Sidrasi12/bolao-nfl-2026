Bolao.Ranking = {
  preseasonColumns: [
    { key: 'champion', label: 'Campeão' },
    { key: 'runner', label: 'Vice-campeão' },
    { key: 'worst', label: 'Pior time' },
    { key: 'mvp', label: 'MVP' },
    { key: 'div_AFC_Leste', label: 'AFC Leste' },
    { key: 'div_AFC_Oeste', label: 'AFC Oeste' },
    { key: 'div_AFC_Sul', label: 'AFC Sul' },
    { key: 'div_AFC_Norte', label: 'AFC Norte' },
    { key: 'div_NFC_Leste', label: 'NFC Leste' },
    { key: 'div_NFC_Oeste', label: 'NFC Oeste' },
    { key: 'div_NFC_Sul', label: 'NFC Sul' },
    { key: 'div_NFC_Norte', label: 'NFC Norte' },
    { key: 'wcAFC1', label: 'WC AFC 1' },
    { key: 'wcAFC2', label: 'WC AFC 2' },
    { key: 'wcAFC3', label: 'WC AFC 3' },
    { key: 'wcNFC1', label: 'WC NFC 1' },
    { key: 'wcNFC2', label: 'WC NFC 2' },
    { key: 'wcNFC3', label: 'WC NFC 3' }
  ],

  normalizarTexto(texto) {
    if (!texto) return '';
    return texto
      .toString()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '')
      .trim();
  },

  async render() {
    Bolao.App.content(`
      <div class="section-title">
        <h1>Ranking e premiação</h1>
        <select id="rank-mode" style="width:250px">
          <option value="general">Classificação geral</option>
          <option value="preseason">Pré-temporada</option>
          <option value="accumulated_regular">Temporada regular (Acumulado)</option>
          <option value="accumulated_playoffs">Playoffs (Acumulado)</option>
          <optgroup label="Rodadas - Temporada Regular">
            ${Array.from({ length: 18 }, (_, i) => `<option value="regular_${i + 1}">Rodada ${i + 1}</option>`).join('')}
          </optgroup>
          <optgroup label="Rodadas - Playoffs">
            ${['Wild Card', 'Divisional', 'Finais de Conferência', 'Super Bowl'].map((x, i) => `<option value="playoffs_${i + 1}">${x}</option>`).join('')}
          </optgroup>
        </select>
      </div>
      <div id="finance-summary" class="grid"></div>
      <div class="card" id="ranking" style="margin-top:16px">Carregando...</div>
      <div class="card" id="awards" style="margin-top:16px"></div>
      <div class="card" id="round-details" style="margin-top:16px"></div>
    `);
    document.querySelector('#rank-mode').onchange = e => this.load(e.target.value);
    await this.load('general');
  },

  async source() {
    const [us, ss, rs, ps] = await Promise.all([
      Bolao.db.collection('users').get(),
      Bolao.db.collection('roundScores').where('season', '==', BOLAO_CONFIG.season).get(),
      Bolao.db.collection('roundResults').where('season', '==', BOLAO_CONFIG.season).get(),
      Bolao.db.collectionGroup('preseason').where('season', '==', String(BOLAO_CONFIG.season)).get().catch(() => ({ docs: [] }))
    ]);
    return {
      users: us.docs.map(d => ({ uid: d.id, ...d.data() })).filter(x => x.active !== false),
      scores: ss.docs.map(d => d.data()),
      roundResults: rs.docs.map(d => ({ id: d.id, ...d.data() })),
      preseason: ps.docs.map(d => ({ uid: d.ref.parent.parent.id, ...d.data() }))
    };
  },

  async loadPreseasonMatrix(users) {
    const gabSnap = await Bolao.db
      .collection('adminSettings')
      .doc(`preseason_result_${BOLAO_CONFIG.season}`)
      .get();

    const gabData = gabSnap.exists ? (gabSnap.data() || {}) : {};
    const gabarito = gabData.picks || gabData;

    const matrix = await Promise.all(users.map(async u => {
      const preSnap = await Bolao.db
        .collection('userPredictions')
        .doc(u.uid)
        .collection('preseason')
        .doc(String(BOLAO_CONFIG.season))
        .get();

      const picks = preSnap.exists ? (preSnap.data().picks || {}) : {};
      let acertos = 0;
      let erros = 0;
      let pontosCalculados = 0;
      const items = {};

      this.preseasonColumns.forEach(col => {
        const oficial = gabarito[col.key];
        const palpite = picks[col.key] || '—';
        const temOficial = Boolean(oficial && this.normalizarTexto(oficial) !== 'pendente');
        const acertou = temOficial && this.normalizarTexto(oficial) === this.normalizarTexto(palpite);
        const pts = acertou ? 5 : 0;

        if (temOficial) {
          if (acertou) {
            acertos++;
            pontosCalculados += pts;
          } else {
            erros++;
          }
        }

        items[col.key] = { palpite, temOficial, acertou, pts };
      });

      const total = Number(u.preseasonPoints ?? pontosCalculados);
      return { uid: u.uid, name: u.name || u.email, total, acertos, erros, items };
    }));

    return {
      gabarito,
      rows: matrix.sort((a, b) => b.total - a.total || b.acertos - a.acertos || a.name.localeCompare(b.name))
    };
  },

  renderPreseasonTable(box, matrixData) {
    const { gabarito, rows } = matrixData;

    const headers = [
      '<th>#</th>',
      '<th>Participante</th>',
      '<th>Total</th>',
      '<th>Acertos / Erros</th>',
      ...this.preseasonColumns.map(col => `<th>${col.label}</th>`)
    ].join('');

    const gabaritoCells = this.preseasonColumns.map(col => {
      const val = gabarito[col.key];
      const isPendente = !val || this.normalizarTexto(val) === 'pendente';
      return `<td>${isPendente ? '<span class="muted">Pendente</span>' : `<b>${val}</b>`}</td>`;
    }).join('');

    const gabaritoRow = `
      <tr class="gabarito-row" data-is-gabarito="true" style="background:rgba(255,255,255,0.06);border-bottom:2px solid rgba(255,255,255,0.15)">
        <td>★</td>
        <td><b>Gabarito Oficial</b></td>
        <td>—</td>
        <td>—</td>
        ${gabaritoCells}
      </tr>
    `;

    const participantRows = rows.map((row, idx) => {
      const cells = this.preseasonColumns.map(col => {
        const item = row.items[col.key];
        let statusHtml = '<span class="muted">0 pts (Aguardando)</span>';

        if (item.temOficial) {
          statusHtml = item.acertou
            ? `<span style="color:#1e8e3e;font-weight:600">+${item.pts} pts ✓</span>`
            : `<span style="color:#d93025;font-weight:600">0 pts ✕</span>`;
        }

        return `<td><div>${item.palpite}</div><small>${statusHtml}</small></td>`;
      }).join('');

      return `
        <tr class="${row.uid === Bolao.Auth.user.uid ? 'me' : ''}">
          <td class="rank">${idx + 1}</td>
          <td><b>${row.name}</b></td>
          <td><b>${row.total.toFixed(2)}</b></td>
          <td><span style="color:#27ae60">${row.acertos}✓</span> / <span style="color:#e74c3c">${row.erros}✕</span></td>
          ${cells}
        </tr>
      `;
    }).join('');

    box.innerHTML = `
      <div class="table-wrap" style="overflow-x:auto">
        <table style="white-space:nowrap">
          <thead><tr>${headers}</tr></thead>
          <tbody>
            ${gabaritoRow}
            ${participantRows || '<tr><td colspan="22" class="muted">Nenhum participante encontrado.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
  },

  rows(users, scores, mode, preseasonData = []) {
    if (mode === 'general') {
      return users.map(u => {
        const a = scores.filter(x => x.userId === u.uid);
        const regular = a.filter(x => x.stage === 'regular' || !x.stage).reduce((s, x) => s + (x.points || 0), 0);
        const playoffs = a.filter(x => x.stage === 'playoffs').reduce((s, x) => s + (x.points || 0), 0);
        const userPre = preseasonData.find(p => p.uid === u.uid);
        const preseason = u.preseasonPoints || userPre?.points || 0;
        const winnerHits = a.reduce((s, x) => s + (x.winnerHits || 0), 0);
        const difficultyHits = a.reduce((s, x) => s + (x.difficultyHits || 0), 0);
        const total = +(regular + playoffs + preseason).toFixed(2);
        return { uid: u.uid, name: u.name || u.email, regular, playoffs, preseason, total, winnerHits, difficultyHits };
      });
    }

    if (mode === 'accumulated_regular') {
      return users.map(u => {
        const a = scores.filter(x => x.userId === u.uid && (x.stage === 'regular' || !x.stage));
        const regular = a.reduce((s, x) => s + (x.points || 0), 0);
        const winnerHits = a.reduce((s, x) => s + (x.winnerHits || 0), 0);
        const difficultyHits = a.reduce((s, x) => s + (x.difficultyHits || 0), 0);
        return { uid: u.uid, name: u.name || u.email, regular, playoffs: 0, preseason: 0, total: +regular.toFixed(2), winnerHits, difficultyHits };
      });
    }

    if (mode === 'accumulated_playoffs') {
      return users.map(u => {
        const a = scores.filter(x => x.userId === u.uid && x.stage === 'playoffs');
        const playoffs = a.reduce((s, x) => s + (x.points || 0), 0);
        const winnerHits = a.reduce((s, x) => s + (x.winnerHits || 0), 0);
        const difficultyHits = a.reduce((s, x) => s + (x.difficultyHits || 0), 0);
        return { uid: u.uid, name: u.name || u.email, regular: 0, playoffs, preseason: 0, total: +playoffs.toFixed(2), winnerHits, difficultyHits };
      });
    }

    const [stage, w] = mode.split('_');
    return users.map(u => {
      const a = scores.filter(x => x.userId === u.uid && (x.stage || 'regular') === stage && Number(x.week) === Number(w));
      const pts = a.reduce((s, x) => s + (x.points || 0), 0);
      const winnerHits = a.reduce((s, x) => s + (x.winnerHits || 0), 0);
      const difficultyHits = a.reduce((s, x) => s + (x.difficultyHits || 0), 0);
      return {
        uid: u.uid,
        name: u.name || u.email,
        regular: stage === 'regular' ? pts : 0,
        playoffs: stage === 'playoffs' ? pts : 0,
        preseason: 0,
        total: +pts.toFixed(2),
        winnerHits,
        difficultyHits
      };
    });
  },

  async load(mode) {
    const box = document.querySelector('#ranking');
    const awardsBox = document.querySelector('#awards');
    const detail = document.querySelector('#round-details');
    box.textContent = 'Carregando...';
    awardsBox.innerHTML = '';
    detail.innerHTML = '';

    try {
      const data = await this.source();
      const f = Bolao.Finance.summary(data.users);

      document.querySelector('#finance-summary').innerHTML = `
        <div class="card"><div class="muted">Participantes ativos</div><div class="metric">${f.participants}</div></div>
        <div class="card"><div class="muted">Arrecadação</div><div class="metric">${Bolao.Finance.money(f.total)}</div></div>
        <div class="card"><div class="muted">Prêmio por rodada</div><div class="metric">${Bolao.Finance.money(f.roundPrize)}</div></div>
      `;

      if (mode === 'preseason') {
        const matrixData = await this.loadPreseasonMatrix(data.users);
        this.renderPreseasonTable(box, matrixData);
        return;
      }

      const rows = this.rows(data.users, data.scores, mode, data.preseason)
        .sort((a, b) => Bolao.Finance.compare(a, b));

      box.innerHTML = `
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>#</th><th>Participante</th><th>Regular</th><th>Playoffs</th><th>Pré</th><th>Total</th><th>Vencedores</th><th>VD/VF</th></tr>
            </thead>
            <tbody>
              ${rows.map((r, i) => `
                <tr class="${r.uid === Bolao.Auth.user.uid ? 'me' : ''}">
                  <td class="rank">${i + 1}</td>
                  <td>${r.name}</td>
                  <td>${r.regular.toFixed(2)}</td>
                  <td>${r.playoffs.toFixed(2)}</td>
                  <td>${r.preseason.toFixed(2)}</td>
                  <td><b>${r.total.toFixed(2)}</b></td>
                  <td>${r.winnerHits}</td>
                  <td>${r.difficultyHits}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;

      await this.renderAwards(mode, data, rows, f);
      if (mode.includes('_') && mode !== 'accumulated_regular' && mode !== 'accumulated_playoffs') {
        await this.details(mode);
      }
    } catch (e) {
      box.textContent = 'Erro ao carregar ranking: ' + e.message;
    }
  }
};
