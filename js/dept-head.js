window.DeptHeadModule = (function () {
  const SESSION_KEY = 'iu_dept_session_token';
  const state = {
    token: sessionStorage.getItem(SESSION_KEY) || '',
    user: null,
    hallSummaries: [],
    absentStudents: [],
    proctorLogs: []
  };

  function init() {
    bindEvents();
    if (state.token) {
      verifyExistingSession();
    }
  }

  async function verifyExistingSession() {
    try {
      const res = await API.call('staff_check_session', { sessionToken: state.token });
      if (res.user && res.user.role === 'DEPT_HEAD') {
        state.user = res.user;
        await showDashboard();
      } else {
        clearSession();
      }
    } catch (e) {
      clearSession();
    }
  }

  function clearSession() {
    state.token = '';
    state.user = null;
    sessionStorage.removeItem(SESSION_KEY);
    document.getElementById('dept-dashboard').classList.add('hidden');
    document.getElementById('dept-login-card').classList.remove('hidden');
  }

  async function handleLogin(e) {
    e.preventDefault();
    const btn = document.getElementById('btn-dept-login');
    Utils.setBusy(btn, true, 'جارٍ التحقق...');
    try {
      const res = await API.call('staff_login', {
        username: document.getElementById('dept-username').value,
        password: document.getElementById('dept-password').value,
        expectedRole: 'DEPT_HEAD'
      });
      state.token = res.token;
      state.user = res.user;
      sessionStorage.setItem(SESSION_KEY, state.token);
      document.getElementById('dept-password').value = '';
      Utils.toast('أهلاً بك — قسم ' + res.user.department, 'ok');
      await showDashboard();
    } catch (err) {
      Utils.toast(err.message, 'err');
    } finally {
      Utils.setBusy(btn, false);
    }
  }

  async function showDashboard() {
    document.getElementById('dept-login-card').classList.add('hidden');
    document.getElementById('dept-dashboard').classList.remove('hidden');
    document.getElementById('dept-bar-name').textContent = state.user.fullName || 'رئيس القسم';
    document.getElementById('dept-bar-dept').textContent = 'قسم: ' + (state.user.department || '');
    await loadDashboardData();
  }

  async function loadDashboardData() {
    try {
      const dateVal = document.getElementById('dept-filter-date').value;
      const res = await API.call('dept_get_dashboard', {
        sessionToken: state.token,
        date: dateVal
      });

      state.hallSummaries = res.hallSummaries || [];
      state.absentStudents = res.absentStudents || [];
      state.proctorLogs = res.proctorLogs || [];

      const dateSel = document.getElementById('dept-filter-date');
      dateSel.innerHTML = '<option value="">كل التواريخ</option>';
      (res.availableDates || []).forEach(function (d) {
        const opt = document.createElement('option');
        opt.value = d;
        opt.textContent = d;
        if (d === dateVal) opt.selected = true;
        dateSel.appendChild(opt);
      });

      renderView();
    } catch (err) {
      Utils.toast(err.message, 'err');
      if (err.message.indexOf('الجلسة') !== -1) clearSession();
    }
  }

  function renderView() {
    const q = Utils.normalizeAr(document.getElementById('dept-filter-search').value || '');

    const procPresent = state.proctorLogs.filter(function (p) { return p.status === 'حاضر'; }).length;
    const procAbsent = state.proctorLogs.filter(function (p) { return p.status === 'غائب'; }).length;

    document.getElementById('kpi-dept-halls').textContent = state.hallSummaries.length;
    document.getElementById('kpi-dept-absents').textContent = state.absentStudents.length;
    document.getElementById('kpi-dept-proc-p').textContent = procPresent;
    document.getElementById('kpi-dept-proc-a').textContent = procAbsent;

    const absFiltered = state.absentStudents.filter(function (a) {
      if (!q) return true;
      return Utils.normalizeAr([a.code, a.name, a.stage, a.hallCode, a.building].join(' ')).indexOf(q) !== -1;
    });
    const absTbody = document.getElementById('dept-absents-tbody');
    absTbody.innerHTML = absFiltered.length === 0
      ? '<tr class="empty-row"><td colspan="7">لا يوجد طلبة غائبون مسجلون لقسمك حالياً</td></tr>'
      : absFiltered.map(function (a) {
        return '<tr>' +
          '<td>' + Utils.escapeHtml(a.examDate) + '</td>' +
          '<td>' + Utils.escapeHtml(a.shift) + '</td>' +
          '<td><strong>' + Utils.escapeHtml(a.hallCode) + '</strong> — ' + Utils.escapeHtml(a.building) + '</td>' +
          '<td>' + Utils.escapeHtml(a.code || '—') + '</td>' +
          '<td><strong>' + Utils.escapeHtml(a.name) + '</strong></td>' +
          '<td>' + Utils.escapeHtml(a.stage) + '</td>' +
          '<td>' + Utils.escapeHtml(a.managerName) + '</td>' +
        '</tr>';
      }).join('');

    const procFiltered = state.proctorLogs.filter(function (p) {
      if (!q) return true;
      return Utils.normalizeAr([p.name, p.staffType, p.hallCode, p.building, p.status].join(' ')).indexOf(q) !== -1;
    });
    const procTbody = document.getElementById('dept-proctors-tbody');
    procTbody.innerHTML = procFiltered.length === 0
      ? '<tr class="empty-row"><td colspan="7">لا توجد سجلات مراقبين لقسمك حالياً</td></tr>'
      : procFiltered.map(function (p) {
        const badgeCls = p.status === 'حاضر' ? 'badge-ok' : 'badge-err';
        return '<tr>' +
          '<td>' + Utils.escapeHtml(p.examDate) + '</td>' +
          '<td>' + Utils.escapeHtml(p.shift) + '</td>' +
          '<td><strong>' + Utils.escapeHtml(p.hallCode) + '</strong> — ' + Utils.escapeHtml(p.building) + '</td>' +
          '<td><span class="badge ' + badgeCls + '">' + Utils.escapeHtml(p.status) + '</span></td>' +
          '<td><strong>' + Utils.escapeHtml(p.name) + '</strong></td>' +
          '<td>' + Utils.escapeHtml(p.staffType || '—') + '</td>' +
          '<td>' + Utils.escapeHtml(p.rank || '—') + '</td>' +
        '</tr>';
      }).join('');
  }

  function bindEvents() {
    document.getElementById('dept-login-form').addEventListener('submit', handleLogin);
    document.getElementById('btn-dept-refresh').addEventListener('click', loadDashboardData);
    document.getElementById('dept-filter-date').addEventListener('change', loadDashboardData);
    document.getElementById('dept-filter-search').addEventListener('input', renderView);

    document.getElementById('btn-dept-logout').addEventListener('click', async function () {
      try { await API.call('staff_logout', { sessionToken: state.token }); } catch (e) {}
      clearSession();
    });

    document.getElementById('btn-dept-export').addEventListener('click', function () {
      Utils.exportCsv(
        'dept_absents_' + Utils.todayIso() + '.csv',
        ['التاريخ', 'الوجبة', 'البناية', 'القاعة', 'كود الطالب', 'اسم الطالب', 'المرحلة', 'مدير المنطقة'],
        state.absentStudents.map(function (a) {
          return [a.examDate, a.shift, a.building, a.hallCode, a.code, a.name, a.stage, a.managerName];
        })
      );
    });
  }

  return { init: init };
})();
