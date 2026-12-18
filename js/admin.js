window.AdminModule = (function () {
  const SESSION_KEY = 'iu_admin_session_token';
  const state = {
    token: sessionStorage.getItem(SESSION_KEY) || '',
    user: null,
    activeTab: 'reports',
    reports: [],
    absentStudents: [],
    proctorLogs: [],
    sectorManagers: [],
    qrHalls: [],
    users: []
  };

  function init() {
    bindEvents();
    populateDepartmentsDatalist();
    if (state.token) {
      verifyExistingSession();
    }
  }

  function populateDepartmentsDatalist(extraDepts) {
    const dl = document.getElementById('depts-datalist');
    const merged = Array.from(new Set((window.APP_CONFIG.DEFAULT_DEPARTMENTS || []).concat(extraDepts || []))).filter(Boolean);
    dl.innerHTML = merged.map(function (d) {
      return '<option value="' + Utils.escapeHtml(d) + '"></option>';
    }).join('');
  }

  async function verifyExistingSession() {
    try {
      const res = await API.call('staff_check_session', { sessionToken: state.token });
      if (res.user && res.user.role === 'UNIFIED_ADMIN') {
        state.user = res.user;
        showDashboard();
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
    document.getElementById('admin-dashboard').classList.add('hidden');
    document.getElementById('admin-login-card').classList.remove('hidden');
  }

  async function handleLogin(e) {
    e.preventDefault();
    const btn = document.getElementById('btn-admin-login');
    Utils.setBusy(btn, true, 'جارٍ التحقق...');
    try {
      const res = await API.call('staff_login', {
        username: document.getElementById('admin-username').value,
        password: document.getElementById('admin-password').value,
        expectedRole: 'UNIFIED_ADMIN'
      });
      state.token = res.token;
      state.user = res.user;
      sessionStorage.setItem(SESSION_KEY, state.token);
      document.getElementById('admin-password').value = '';
      Utils.toast('مرحباً ' + res.user.fullName, 'ok');
      await showDashboard();
    } catch (err) {
      Utils.toast(err.message, 'err');
    } finally {
      Utils.setBusy(btn, false);
    }
  }

  async function showDashboard() {
    document.getElementById('admin-login-card').classList.add('hidden');
    document.getElementById('admin-dashboard').classList.remove('hidden');
    document.getElementById('admin-bar-name').textContent = state.user.fullName || 'مسؤول الامتحانات الموحدة';
    await loadDashboardData();
  }

  async function loadDashboardData() {
    try {
      const dateVal = document.getElementById('admin-filter-date').value;
      const deptVal = document.getElementById('admin-filter-dept').value;
      const res = await API.call('admin_get_dashboard', {
        sessionToken: state.token,
        date: dateVal,
        department: deptVal
      });

      state.reports = res.reports || [];
      state.absentStudents = res.absentStudents || [];
      state.proctorLogs = res.proctorLogs || [];
      state.sectorManagers = res.sectorManagers || [];

      populateFilterSelect('admin-filter-date', res.availableDates || [], 'كل التواريخ', dateVal);
      populateFilterSelect('admin-filter-dept', res.availableDepartments || [], 'كل الأقسام', deptVal);
      populateDepartmentsDatalist(res.availableDepartments || []);

      renderKpis();
      renderTables();
      renderSectorManagers();
    } catch (err) {
      Utils.toast(err.message, 'err');
      if (err.message.indexOf('الجلسة') !== -1) clearSession();
    }
  }

  function populateFilterSelect(id, items, defaultLabel, currentVal) {
    const sel = document.getElementById(id);
    sel.innerHTML = '<option value="">' + Utils.escapeHtml(defaultLabel) + '</option>';
    items.forEach(function (item) {
      const opt = document.createElement('option');
      opt.value = item;
      opt.textContent = item;
      if (item === currentVal) opt.selected = true;
      sel.appendChild(opt);
    });
  }

  function getSearchTerm() {
    return Utils.normalizeAr(document.getElementById('admin-filter-search').value || '');
  }

  function renderKpis() {
    let total = 0, present = 0, absent = 0, procP = 0, procA = 0;
    state.reports.forEach(function (r) {
      total += Number(r.totalStudents || 0);
      present += Number(r.presentStudents || 0);
      absent += Number(r.absentCount || 0);
      procP += Number(r.presentProctorsCount || 0);
      procA += Number(r.absentProctorsCount || 0);
    });
    document.getElementById('kpi-admin-reports').textContent = state.reports.length;
    document.getElementById('kpi-admin-total').textContent = total;
    document.getElementById('kpi-admin-present').textContent = present;
    document.getElementById('kpi-admin-absent').textContent = absent;
    document.getElementById('kpi-admin-proc-p').textContent = procP;
    document.getElementById('kpi-admin-proc-a').textContent = procA;
  }

  function renderTables() {
    const q = getSearchTerm();

    // 1) التقارير
    const repRows = state.reports.filter(function (r) {
      if (!q) return true;
      return Utils.normalizeAr([r.hallCode, r.building, r.managerName, r.involvedDepts, r.shift].join(' ')).indexOf(q) !== -1;
    });
    const repTbody = document.getElementById('admin-reports-tbody');
    repTbody.innerHTML = repRows.length === 0
      ? '<tr class="empty-row"><td colspan="7">لا توجد تقارير مطابقة حالياً</td></tr>'
      : repRows.map(function (r) {
        return '<tr>' +
          '<td><strong>' + Utils.escapeHtml(r.examDate) + '</strong><div class="small muted">' + Utils.escapeHtml(r.shift) + '</div></td>' +
          '<td><strong>' + Utils.escapeHtml(r.hallCode) + '</strong><div class="small muted">' + Utils.escapeHtml(r.building) + '</div></td>' +
          '<td>' + Utils.escapeHtml(r.managerName) + '<div class="small muted">' + Utils.escapeHtml(r.managerPhone) + '</div></td>' +
          '<td>' + r.totalStudents + ' / <span class="text-success">' + r.presentStudents + '</span> / <span class="text-danger">' + r.absentCount + '</span></td>' +
          '<td><span class="text-success">' + r.presentProctorsCount + '</span> / <span class="text-danger">' + r.absentProctorsCount + '</span></td>' +
          '<td>' + Utils.escapeHtml(r.involvedDepts || '—') + '</td>' +
          '<td><span class="badge badge-info">' + Utils.escapeHtml(r.entryMethod) + '</span></td>' +
        '</tr>';
      }).join('');

    // 2) الطلبة الغائبون
    const absRows = state.absentStudents.filter(function (a) {
      if (!q) return true;
      return Utils.normalizeAr([a.code, a.name, a.department, a.stage, a.hallCode, a.building].join(' ')).indexOf(q) !== -1;
    });
    const absTbody = document.getElementById('admin-absents-tbody');
    absTbody.innerHTML = absRows.length === 0
      ? '<tr class="empty-row"><td colspan="7">لا يوجد طلبة غائبون مطابقون</td></tr>'
      : absRows.map(function (a) {
        return '<tr>' +
          '<td>' + Utils.escapeHtml(a.examDate) + '</td>' +
          '<td>' + Utils.escapeHtml(a.hallCode) + ' — ' + Utils.escapeHtml(a.building) + '</td>' +
          '<td>' + Utils.escapeHtml(a.code || '—') + '</td>' +
          '<td><strong>' + Utils.escapeHtml(a.name) + '</strong></td>' +
          '<td>' + Utils.escapeHtml(a.department) + '</td>' +
          '<td>' + Utils.escapeHtml(a.stage) + '</td>' +
          '<td>' + Utils.escapeHtml(a.managerName) + '</td>' +
        '</tr>';
      }).join('');

    // 3) المراقبون
    const procRows = state.proctorLogs.filter(function (p) {
      if (!q) return true;
      return Utils.normalizeAr([p.name, p.department, p.staffType, p.hallCode, p.status].join(' ')).indexOf(q) !== -1;
    });
    const procTbody = document.getElementById('admin-proctors-tbody');
    procTbody.innerHTML = procRows.length === 0
      ? '<tr class="empty-row"><td colspan="7">لا توجد سجلات مراقبين مطابقة</td></tr>'
      : procRows.map(function (p) {
        const badgeCls = p.status === 'حاضر' ? 'badge-ok' : 'badge-err';
        return '<tr>' +
          '<td>' + Utils.escapeHtml(p.examDate) + '</td>' +
          '<td>' + Utils.escapeHtml(p.hallCode) + '</td>' +
          '<td><span class="badge ' + badgeCls + '">' + Utils.escapeHtml(p.status) + '</span></td>' +
          '<td><strong>' + Utils.escapeHtml(p.name) + '</strong></td>' +
          '<td>' + Utils.escapeHtml(p.department) + '</td>' +
          '<td>' + Utils.escapeHtml(p.staffType || '—') + '</td>' +
          '<td>' + Utils.escapeHtml(p.rank || '—') + '</td>' +
        '</tr>';
      }).join('');
  }

  function renderSectorManagers() {
    document.getElementById('admin-sm-count').textContent = state.sectorManagers.length;
    const tbody = document.getElementById('admin-sm-tbody');
    tbody.innerHTML = state.sectorManagers.length === 0
      ? '<tr class="empty-row"><td colspan="5">لم يسجل أي مسؤول قطاع بعد</td></tr>'
      : state.sectorManagers.map(function (m) {
        return '<tr>' +
          '<td><strong>' + Utils.escapeHtml(m.fullName) + '</strong></td>' +
          '<td dir="ltr">' + Utils.escapeHtml(m.email) + '</td>' +
          '<td dir="ltr">' + Utils.escapeHtml(m.phone) + '</td>' +
          '<td>' + Utils.escapeHtml(m.sector) + '</td>' +
          '<td dir="ltr">' + Utils.escapeHtml(m.lastLogin) + '</td>' +
        '</tr>';
      }).join('');
  }

  async function loadQrHalls() {
    try {
      const res = await API.call('admin_get_qr_list', { sessionToken: state.token });
      state.qrHalls = res.halls || [];
      QRHelper.renderPrintableQrGrid(document.getElementById('qr-print-grid'), state.qrHalls);
    } catch (err) {
      Utils.toast(err.message, 'err');
    }
  }

  async function loadUsersList() {
    try {
      const res = await API.call('admin_list_users', { sessionToken: state.token });
      state.users = res.users || [];
      const tbody = document.getElementById('admin-users-tbody');
      tbody.innerHTML = state.users.map(function (u) {
        const roleLabel = u.role === 'UNIFIED_ADMIN' ? 'مسؤول امتحانات موحدة' : 'رئيس قسم';
        const statusCls = u.status === 'نشط' ? 'badge-ok' : 'badge-err';
        return '<tr>' +
          '<td dir="ltr"><strong>' + Utils.escapeHtml(u.username) + '</strong></td>' +
          '<td>' + Utils.escapeHtml(u.fullName) + '</td>' +
          '<td>' + roleLabel + '</td>' +
          '<td>' + Utils.escapeHtml(u.department) + '</td>' +
          '<td><span class="badge ' + statusCls + '">' + Utils.escapeHtml(u.status) + '</span></td>' +
          '<td><button type="button" class="btn btn-outline btn-sm" data-toggle-user="' + Utils.escapeHtml(u.username) + '">' +
            (u.status === 'نشط' ? 'تعطيل' : 'تفعيل') + '</button></td>' +
        '</tr>';
      }).join('');

      tbody.querySelectorAll('[data-toggle-user]').forEach(function (btn) {
        btn.addEventListener('click', async function () {
          try {
            const r = await API.call('admin_manage_user', {
              sessionToken: state.token,
              mode: 'toggle',
              username: btn.dataset.toggleUser
            });
            Utils.toast(r.message, 'ok');
            await loadUsersList();
          } catch (err) {
            Utils.toast(err.message, 'err');
          }
        });
      });
    } catch (err) {
      Utils.toast(err.message, 'err');
    }
  }

  function exportCurrentTabCsv() {
    if (state.activeTab === 'absents') {
      Utils.exportCsv(
        'absent_students_' + Utils.todayIso() + '.csv',
        ['التاريخ', 'الوجبة', 'البناية', 'القاعة', 'كود الطالب', 'اسم الطالب', 'القسم', 'المرحلة', 'مدير المنطقة'],
        state.absentStudents.map(function (a) {
          return [a.examDate, a.shift, a.building, a.hallCode, a.code, a.name, a.department, a.stage, a.managerName];
        })
      );
      return;
    }
    if (state.activeTab === 'proctors') {
      Utils.exportCsv(
        'proctors_log_' + Utils.todayIso() + '.csv',
        ['التاريخ', 'الوجبة', 'البناية', 'القاعة', 'الحالة', 'اسم المراقب', 'القسم', 'نوع الملاك', 'اللقب العلمي'],
        state.proctorLogs.map(function (p) {
          return [p.examDate, p.shift, p.building, p.hallCode, p.status, p.name, p.department, p.staffType, p.rank];
        })
      );
      return;
    }
    Utils.exportCsv(
      'hall_reports_' + Utils.todayIso() + '.csv',
      ['رقم التقرير', 'التاريخ', 'الوجبة', 'البناية', 'القاعة', 'مدير المنطقة', 'العدد الكلي', 'الحضور', 'الغياب', 'المراقبون الحضور', 'المراقبون الغياب', 'الأقسام'],
      state.reports.map(function (r) {
        return [r.reportId, r.examDate, r.shift, r.building, r.hallCode, r.managerName, r.totalStudents, r.presentStudents, r.absentCount, r.presentProctorsCount, r.absentProctorsCount, r.involvedDepts];
      })
    );
  }

  function bindEvents() {
    document.getElementById('admin-login-form').addEventListener('submit', handleLogin);
    document.getElementById('btn-admin-refresh').addEventListener('click', loadDashboardData);
    document.getElementById('btn-admin-export-csv').addEventListener('click', exportCurrentTabCsv);

    document.getElementById('btn-admin-logout').addEventListener('click', async function () {
      try { await API.call('staff_logout', { sessionToken: state.token }); } catch (e) {}
      clearSession();
    });

    document.getElementById('admin-filter-date').addEventListener('change', loadDashboardData);
    document.getElementById('admin-filter-dept').addEventListener('change', loadDashboardData);
    document.getElementById('admin-filter-search').addEventListener('input', renderTables);

    document.querySelectorAll('[data-admin-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const target = btn.dataset.adminTab;
        state.activeTab = target;
        document.querySelectorAll('[data-admin-tab]').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        document.querySelectorAll('.admin-panel').forEach(function (p) { p.classList.add('hidden'); });
        document.getElementById('admin-tab-' + target).classList.remove('hidden');

        const filterBar = document.getElementById('admin-filter-bar');
        if (target === 'qr' || target === 'settings') {
          filterBar.classList.add('hidden');
        } else {
          filterBar.classList.remove('hidden');
        }

        if (target === 'qr') loadQrHalls();
        if (target === 'settings') loadUsersList();
      });
    });

    document.getElementById('btn-reload-qr').addEventListener('click', loadQrHalls);
    document.getElementById('btn-print-qr').addEventListener('click', function () { window.print(); });

    document.getElementById('admin-add-hall-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        const res = await API.call('admin_add_hall', {
          sessionToken: state.token,
          hallCode: document.getElementById('new-hall-code').value,
          building: document.getElementById('new-hall-bldg').value,
          notes: document.getElementById('new-hall-notes').value
        });
        Utils.toast(res.message, 'ok');
        e.target.reset();
        await loadQrHalls();
      } catch (err) {
        Utils.toast(err.message, 'err');
      }
    });

    document.getElementById('btn-sync-moraqbat').addEventListener('click', async function () {
      const btn = this;
      Utils.setBusy(btn, true, 'جارٍ المزامنة مع Google Drive...');
      try {
        const res = await API.call('admin_sync_moraqbat', { sessionToken: state.token });
        Utils.toast(res.message, 'ok');
      } catch (err) {
        Utils.toast(err.message, 'err');
      } finally {
        Utils.setBusy(btn, false);
      }
    });

    document.getElementById('admin-create-user-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      try {
        const res = await API.call('admin_manage_user', {
          sessionToken: state.token,
          mode: 'create',
          username: document.getElementById('nu-username').value,
          fullName: document.getElementById('nu-fullname').value,
          password: document.getElementById('nu-password').value,
          role: document.getElementById('nu-role').value,
          department: document.getElementById('nu-dept').value
        });
        Utils.toast(res.message, 'ok');
        e.target.reset();
        await loadUsersList();
      } catch (err) {
        Utils.toast(err.message, 'err');
      }
    });
  }

  return { init: init };
})();
