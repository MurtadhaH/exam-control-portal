window.SectorModule = (function () {
  const STORAGE_KEY = 'iu_sector_oauth_cache_v1';

  const state = {
    idToken: '',
    email: '',
    profile: null,
    halls: [],
    proctors: [],
    students: [],
    departments: [],
    todaySchedule: {},
    entryMethod: 'يدوي',
    absentStudents: [],
    presentProctors: [],
    absentProctors: [],
    selectedProctorCandidate: null
  };

  function init() {
    populateStaticSelects();
    bindEvents();
    initGoogleSignIn();
  }

  function populateStaticSelects() {
    const shiftSel = document.getElementById('rep-shift');
    shiftSel.innerHTML = '';
    (window.APP_CONFIG.SHIFTS || []).forEach(function (s) {
      const opt = document.createElement('option');
      opt.value = s;
      opt.textContent = s;
      shiftSel.appendChild(opt);
    });

    const stageSel = document.getElementById('man-st-stage');
    stageSel.innerHTML = '';
    (window.APP_CONFIG.STAGES || []).forEach(function (st) {
      const opt = document.createElement('option');
      opt.value = st;
      opt.textContent = 'المرحلة ' + st;
      stageSel.appendChild(opt);
    });

    populateDepartmentSelect(window.APP_CONFIG.DEFAULT_DEPARTMENTS || []);
  }

  function populateDepartmentSelect(depts) {
    const merged = Array.from(new Set((window.APP_CONFIG.DEFAULT_DEPARTMENTS || []).concat(depts || []))).filter(Boolean);
    const sel = document.getElementById('man-st-dept');
    sel.innerHTML = '';
    merged.forEach(function (d) {
      const opt = document.createElement('option');
      opt.value = d;
      opt.textContent = d;
      sel.appendChild(opt);
    });
  }

  function initGoogleSignIn() {
    const clientId = (window.APP_CONFIG && window.APP_CONFIG.GOOGLE_CLIENT_ID) || '';
    const statusEl = document.getElementById('sector-auth-status');

    if (!clientId || clientId.indexOf('YOUR_GOOGLE_CLIENT_ID') !== -1) {
      statusEl.textContent = 'يرجى ضبط GOOGLE_CLIENT_ID في js/config.js لتفعيل زر الدخول عبر Google.';
      return;
    }

    const tryRender = function () {
      if (typeof google === 'undefined' || !google.accounts || !google.accounts.id) {
        setTimeout(tryRender, 250);
        return;
      }
      google.accounts.id.initialize({
        client_id: clientId,
        callback: handleGoogleCredentialResponse,
        auto_select: false
      });
      google.accounts.id.renderButton(
        document.getElementById('google-signin-btn'),
        { theme: 'filled_blue', size: 'large', text: 'signin_with', shape: 'rectangular', locale: 'ar' }
      );
    };
    tryRender();
  }

  async function handleGoogleCredentialResponse(response) {
    const statusEl = document.getElementById('sector-auth-status');
    statusEl.textContent = 'جارٍ التحقق الآمن من حساب Google...';
    try {
      state.idToken = response.credential;
      const res = await API.call('sector_verify_google', { idToken: state.idToken });
      state.email = res.email;

      if (res.registered && res.profile) {
        state.profile = res.profile;
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ email: state.email, profile: res.profile }));
        await loadSectorWorkspace();
      } else {
        // أول دخول: إجبار إدخال الاسم والتفاصيل لمرة واحدة فقط
        document.getElementById('sector-auth-card').classList.add('hidden');
        document.getElementById('sector-profile-card').classList.remove('hidden');
        document.getElementById('profile-verified-email').textContent = res.email;
        if (res.googleName) {
          document.getElementById('prof-fullname').value = res.googleName;
        }
      }
    } catch (err) {
      statusEl.textContent = err.message;
      Utils.toast(err.message, 'err');
    }
  }

  async function handleProfileSubmit(e) {
    e.preventDefault();
    const btn = document.getElementById('btn-save-profile');
    Utils.setBusy(btn, true, 'جارٍ الحفظ...');
    try {
      const res = await API.call('sector_register_profile', {
        idToken: state.idToken,
        fullName: document.getElementById('prof-fullname').value,
        phone: document.getElementById('prof-phone').value,
        sector: document.getElementById('prof-sector').value,
        notes: document.getElementById('prof-notes').value
      });
      state.profile = res.profile;
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ email: state.email, profile: res.profile }));
      Utils.toast('تم حفظ بياناتك بنجاح، ولن يُطلب إدخالها مجدداً.', 'ok');
      await loadSectorWorkspace();
    } catch (err) {
      Utils.toast(err.message, 'err');
    } finally {
      Utils.setBusy(btn, false);
    }
  }

  async function loadSectorWorkspace() {
    document.getElementById('sector-auth-card').classList.add('hidden');
    document.getElementById('sector-profile-card').classList.add('hidden');
    document.getElementById('sector-workspace').classList.remove('hidden');

    document.getElementById('sector-bar-name').textContent = state.profile.fullName;
    document.getElementById('sector-bar-sector').textContent = state.profile.sector;
    document.getElementById('sector-bar-email').textContent = state.profile.email;

    try {
      Utils.toast('جارٍ تحميل بيانات القاعات والمراقبين والطلبة...', '');
      const boot = await API.call('sector_get_bootstrap', { idToken: state.idToken });
      state.halls = boot.halls || [];
      state.proctors = boot.proctors || [];
      state.students = boot.students || [];
      state.departments = boot.departments || [];
      state.todaySchedule = boot.todaySchedule || {};

      populateDepartmentSelect(state.departments);
      renderHallsDatalist();
      document.getElementById('rep-date').value = boot.today || Utils.todayIso();
      Utils.toast('البيانات جاهزة (' + state.halls.length + ' قاعة، ' + state.proctors.length + ' مراقب، ' + state.students.length + ' طالب).', 'ok');
    } catch (err) {
      Utils.toast(err.message, 'err');
    }
  }

  function renderHallsDatalist() {
    const dl = document.getElementById('halls-datalist');
    dl.innerHTML = '';
    state.halls.forEach(function (h) {
      const opt = document.createElement('option');
      opt.value = h.hallCode;
      opt.label = h.building ? (h.hallCode + ' — ' + h.building) : h.hallCode;
      dl.appendChild(opt);
    });
  }

  function openHallForm(hallCode, building, method) {
    state.entryMethod = method || 'يدوي';
    state.absentStudents = [];
    state.presentProctors = [];
    state.absentProctors = [];
    state.selectedProctorCandidate = null;

    document.getElementById('hall-report-form').reset();
    document.getElementById('rep-manager').value = state.profile ? state.profile.fullName : '';
    document.getElementById('rep-date').value = Utils.todayIso();
    document.getElementById('rep-hall').value = hallCode;
    document.getElementById('rep-building').value = building || findBuildingForHall(hallCode);
    document.getElementById('report-entry-badge').textContent = state.entryMethod === 'QR' ? 'تم المسح عبر QR الموثّق' : 'إدخال يدوي لرقم القاعة';

    // إظهار زر جلب مراقبي القاعة إذا توفر توزيع اليوم
    const loadBtn = document.getElementById('btn-load-scheduled-proctors');
    if (state.todaySchedule && Object.keys(state.todaySchedule).length > 0) {
      loadBtn.classList.remove('hidden');
    } else {
      loadBtn.classList.add('hidden');
    }

    renderAbsentStudentsTable();
    renderProctorsTables();
    updateCountsValidation();

    document.getElementById('sector-hall-picker').classList.add('hidden');
    document.getElementById('sector-report-card').classList.remove('hidden');
  }

  function findBuildingForHall(hallCode) {
    const key = Utils.normalizeAr(hallCode);
    const match = state.halls.find(function (h) { return Utils.normalizeAr(h.hallCode) === key; });
    return match ? match.building : '';
  }

  async function processScannedQrText(rawText) {
    document.getElementById('qr-scanner-panel').classList.add('hidden');
    try {
      const res = await API.call('sector_verify_qr', {
        idToken: state.idToken,
        qrPayload: rawText
      });
      Utils.toast('تم التحقق من رمز القاعة: ' + res.hallCode, 'ok');
      openHallForm(res.hallCode, res.building, 'QR');
    } catch (err) {
      Utils.toast(err.message, 'err');
    }
  }

  // --- الإكمال التلقائي للطلبة (بالكود أو الاسم) ---
  function handleStudentSearchInput() {
    const input = document.getElementById('student-search-input');
    const listEl = document.getElementById('student-suggestions');
    const q = Utils.normalizeAr(input.value);
    if (q.length < 2) {
      listEl.classList.add('hidden');
      return;
    }

    const matches = state.students.filter(function (s) {
      return Utils.normalizeAr(s.code).indexOf(q) !== -1 || Utils.normalizeAr(s.name).indexOf(q) !== -1;
    }).slice(0, 12);

    if (matches.length === 0) {
      listEl.innerHTML = '<div class="suggestion-item muted">لا توجد نتائج مطابقة — يمكنك استخدام الإضافة اليدوية بالأسفل.</div>';
      listEl.classList.remove('hidden');
      return;
    }

    listEl.innerHTML = matches.map(function (s, idx) {
      return '<div class="suggestion-item" data-idx="' + idx + '">' +
        '<div><strong>' + Utils.escapeHtml(s.name) + '</strong> <span class="suggestion-meta">(' + Utils.escapeHtml(s.code || 'بلا كود') + ')</span></div>' +
        '<div class="suggestion-meta">' + Utils.escapeHtml(s.department) + ' — ' + Utils.escapeHtml(s.stage) + '</div>' +
      '</div>';
    }).join('');
    listEl.classList.remove('hidden');

    listEl.querySelectorAll('.suggestion-item').forEach(function (el) {
      el.addEventListener('click', function () {
        const s = matches[Number(el.dataset.idx)];
        addAbsentStudent({
          code: s.code,
          name: s.name,
          department: s.department,
          stage: s.stage,
          isManual: false
        });
        input.value = '';
        listEl.classList.add('hidden');
      });
    });
  }

  function addAbsentStudent(student) {
    const dup = state.absentStudents.some(function (x) {
      return (student.code && x.code === student.code) ||
        Utils.normalizeAr(x.name) === Utils.normalizeAr(student.name);
    });
    if (dup) {
      Utils.toast('هذا الطالب مضاف مسبقاً في قائمة الغياب.', 'err');
      return;
    }
    state.absentStudents.push(student);
    renderAbsentStudentsTable();
    // مزامنة عدد الغياب تلقائياً إذا كان أقل من عدد الأسماء المضافة
    const absInput = document.getElementById('rep-absent');
    absInput.value = state.absentStudents.length;
    const totalVal = parseInt(document.getElementById('rep-total').value, 10);
    if (!isNaN(totalVal) && totalVal >= state.absentStudents.length) {
      document.getElementById('rep-present').value = totalVal - state.absentStudents.length;
    }
    updateCountsValidation();
  }

  function renderAbsentStudentsTable() {
    const tbody = document.getElementById('absent-students-tbody');
    document.getElementById('absent-list-count').textContent = state.absentStudents.length;

    if (state.absentStudents.length === 0) {
      tbody.innerHTML = '<tr class="empty-row"><td colspan="6">لا يوجد طلبة غائبون مضافون حالياً</td></tr>';
      return;
    }

    tbody.innerHTML = state.absentStudents.map(function (s, idx) {
      return '<tr>' +
        '<td>' + (idx + 1) + '</td>' +
        '<td>' + Utils.escapeHtml(s.code || '—') + '</td>' +
        '<td>' + Utils.escapeHtml(s.name) + (s.isManual ? ' <span class="badge">يدوي</span>' : '') + '</td>' +
        '<td>' + Utils.escapeHtml(s.department) + '</td>' +
        '<td>' + Utils.escapeHtml(s.stage) + '</td>' +
        '<td><button type="button" class="btn btn-danger-outline btn-sm" data-del-st="' + idx + '">✕</button></td>' +
      '</tr>';
    }).join('');

    tbody.querySelectorAll('[data-del-st]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.absentStudents.splice(Number(btn.dataset.delSt), 1);
        renderAbsentStudentsTable();
        updateCountsValidation();
      });
    });
  }

  // --- الإكمال التلقائي للمراقبين (جلب القسم ونوع الملاك تلقائياً) ---
  function handleProctorSearchInput() {
    const input = document.getElementById('proctor-search-input');
    const listEl = document.getElementById('proctor-suggestions');
    const q = Utils.normalizeAr(input.value);
    state.selectedProctorCandidate = null;
    toggleProctorButtons(false);

    if (q.length < 2) {
      listEl.classList.add('hidden');
      return;
    }

    const matches = state.proctors.filter(function (p) {
      return Utils.normalizeAr(p.name).indexOf(q) !== -1;
    }).slice(0, 12);

    if (matches.length === 0) {
      listEl.innerHTML = '<div class="suggestion-item muted">لا يوجد مراقب مطابق في القائمة المحفوظة.</div>';
      listEl.classList.remove('hidden');
      return;
    }

    listEl.innerHTML = matches.map(function (p, idx) {
      return '<div class="suggestion-item" data-idx="' + idx + '">' +
        '<div><strong>' + Utils.escapeHtml(p.name) + '</strong></div>' +
        '<div class="suggestion-meta">' + Utils.escapeHtml(p.department) + ' | ' + Utils.escapeHtml(p.staffType || '—') + (p.rank ? ' (' + Utils.escapeHtml(p.rank) + ')' : '') + '</div>' +
      '</div>';
    }).join('');
    listEl.classList.remove('hidden');

    listEl.querySelectorAll('.suggestion-item').forEach(function (el) {
      el.addEventListener('click', function () {
        const p = matches[Number(el.dataset.idx)];
        state.selectedProctorCandidate = p;
        input.value = p.name;
        listEl.classList.add('hidden');
        const preview = document.getElementById('selected-proctor-preview');
        preview.innerHTML = '<strong>المختار:</strong> ' + Utils.escapeHtml(p.name) +
          ' — <strong>القسم:</strong> ' + Utils.escapeHtml(p.department || '—') +
          ' — <strong>نوع الملاك:</strong> ' + Utils.escapeHtml(p.staffType || '—') +
          (p.rank ? ' (' + Utils.escapeHtml(p.rank) + ')' : '');
        preview.classList.remove('hidden');
        toggleProctorButtons(true);
      });
    });
  }

  function toggleProctorButtons(enabled) {
    document.getElementById('btn-add-proctor-present').disabled = !enabled;
    document.getElementById('btn-add-proctor-absent').disabled = !enabled;
    if (!enabled) {
      document.getElementById('selected-proctor-preview').classList.add('hidden');
    }
  }

  function addProctor(status) {
    const p = state.selectedProctorCandidate;
    if (!p) return;

    const normName = Utils.normalizeAr(p.name);
    const existsInPresent = state.presentProctors.some(function (x) { return Utils.normalizeAr(x.name) === normName; });
    const existsInAbsent = state.absentProctors.some(function (x) { return Utils.normalizeAr(x.name) === normName; });

    if (existsInPresent || existsInAbsent) {
      Utils.toast('هذا المراقب مضاف مسبقاً في إحدى القائمتين.', 'err');
      return;
    }

    if (status === 'present') {
      state.presentProctors.push(p);
    } else {
      state.absentProctors.push(p);
    }

    document.getElementById('proctor-search-input').value = '';
    state.selectedProctorCandidate = null;
    toggleProctorButtons(false);
    renderProctorsTables();
  }

  function renderProctorsTables() {
    document.getElementById('present-proctors-count').textContent = state.presentProctors.length;
    document.getElementById('absent-proctors-count').textContent = state.absentProctors.length;

    const renderList = function (tbodyId, list, listType) {
      const tbody = document.getElementById(tbodyId);
      if (list.length === 0) {
        tbody.innerHTML = '<tr class="empty-row"><td colspan="4">' + (listType === 'present' ? 'لم يُضف مراقبون حضور' : 'لا يوجد مراقبون غائبون') + '</td></tr>';
        return;
      }
      tbody.innerHTML = list.map(function (p, idx) {
        return '<tr>' +
          '<td>' + Utils.escapeHtml(p.name) + '</td>' +
          '<td>' + Utils.escapeHtml(p.department || '—') + '</td>' +
          '<td>' + Utils.escapeHtml(p.staffType || '—') + '</td>' +
          '<td><button type="button" class="btn btn-danger-outline btn-sm" data-del-pr="' + listType + ':' + idx + '">✕</button></td>' +
        '</tr>';
      }).join('');

      tbody.querySelectorAll('[data-del-pr]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const parts = btn.dataset.delPr.split(':');
          const arr = parts[0] === 'present' ? state.presentProctors : state.absentProctors;
          arr.splice(Number(parts[1]), 1);
          renderProctorsTables();
        });
      });
    };

    renderList('present-proctors-tbody', state.presentProctors, 'present');
    renderList('absent-proctors-tbody', state.absentProctors, 'absent');
  }

  function updateCountsValidation() {
    const total = parseInt(document.getElementById('rep-total').value, 10);
    const present = parseInt(document.getElementById('rep-present').value, 10);
    const absent = parseInt(document.getElementById('rep-absent').value, 10);
    const msgEl = document.getElementById('count-validation-msg');

    if (isNaN(total) && isNaN(present) && isNaN(absent)) {
      msgEl.textContent = '';
      msgEl.className = 'validation-hint';
      return;
    }

    if (!isNaN(total) && !isNaN(present) && !isNaN(absent)) {
      if (present + absent !== total) {
        msgEl.textContent = 'تنبيه: مجموع الحضور (' + present + ') + الغياب (' + absent + ') لا يساوي عدد الطلبة الكلي (' + total + ').';
        msgEl.className = 'validation-hint err';
        return;
      }
      if (absent !== state.absentStudents.length) {
        msgEl.textContent = 'تنبيه: عدد الغياب المكتوب (' + absent + ') يختلف عن عدد الأسماء المضافة بالأسفل (' + state.absentStudents.length + ').';
        msgEl.className = 'validation-hint err';
        return;
      }
      msgEl.textContent = 'الأعداد متطابقة وجاهزة للرفع ✓';
      msgEl.className = 'validation-hint ok';
    }
  }

  async function handleReportSubmit(e) {
    e.preventDefault();
    const total = parseInt(document.getElementById('rep-total').value, 10);
    const present = parseInt(document.getElementById('rep-present').value, 10);
    const absent = parseInt(document.getElementById('rep-absent').value, 10);

    if (isNaN(total) || isNaN(present) || isNaN(absent) || present + absent !== total) {
      Utils.toast('تأكد من أن الحضور + الغياب = عدد الطلبة في القاعة.', 'err');
      return;
    }
    if (absent > 0 && state.absentStudents.length === 0) {
      Utils.toast('يرجى إضافة أسماء الطلبة الغائبين.', 'err');
      return;
    }
    if (state.presentProctors.length === 0 && state.absentProctors.length === 0) {
      Utils.toast('يرجى إضافة المراقبين (الحضور أو الغياب).', 'err');
      return;
    }

    const btn = document.getElementById('btn-submit-report');
    Utils.setBusy(btn, true, 'جارٍ رفع التقرير وتوثيقه...');
    try {
      const res = await API.call('sector_submit_report', {
        idToken: state.idToken,
        report: {
          managerName: document.getElementById('rep-manager').value,
          examDate: document.getElementById('rep-date').value,
          shift: document.getElementById('rep-shift').value,
          building: document.getElementById('rep-building').value,
          hallCode: document.getElementById('rep-hall').value,
          totalStudents: total,
          presentStudents: present,
          absentCount: absent,
          absentStudents: state.absentStudents,
          presentProctors: state.presentProctors,
          absentProctors: state.absentProctors,
          notes: document.getElementById('rep-notes').value,
          entryMethod: state.entryMethod
        }
      });

      Utils.toast(res.message || 'تم رفع التقرير بنجاح!', 'ok');
      document.getElementById('sector-report-card').classList.add('hidden');
      document.getElementById('sector-hall-picker').classList.remove('hidden');
      document.getElementById('manual-hall-input').value = '';
    } catch (err) {
      Utils.toast(err.message, 'err');
    } finally {
      Utils.setBusy(btn, false);
    }
  }

  function bindEvents() {
    document.getElementById('sector-profile-form').addEventListener('submit', handleProfileSubmit);

    document.getElementById('btn-edit-profile').addEventListener('click', function () {
      document.getElementById('sector-workspace').classList.add('hidden');
      document.getElementById('sector-profile-card').classList.remove('hidden');
      document.getElementById('profile-verified-email').textContent = state.profile.email;
      document.getElementById('prof-fullname').value = state.profile.fullName;
      document.getElementById('prof-phone').value = state.profile.phone;
      document.getElementById('prof-sector').value = state.profile.sector;
      document.getElementById('prof-notes').value = state.profile.notes || '';
    });

    document.getElementById('btn-sector-logout').addEventListener('click', function () {
      QRHelper.stopCameraScanner();
      state.idToken = '';
      state.profile = null;
      localStorage.removeItem(STORAGE_KEY);
      document.getElementById('sector-workspace').classList.add('hidden');
      document.getElementById('sector-report-card').classList.add('hidden');
      document.getElementById('sector-hall-picker').classList.remove('hidden');
      document.getElementById('sector-auth-card').classList.remove('hidden');
      document.getElementById('sector-auth-status').textContent = 'تم تسجيل الخروج بنجاح.';
    });

    document.getElementById('btn-open-qr-scanner').addEventListener('click', async function () {
      const panel = document.getElementById('qr-scanner-panel');
      panel.classList.remove('hidden');
      try {
        await QRHelper.startCameraScanner('qr-reader', processScannedQrText);
      } catch (err) {
        panel.classList.add('hidden');
        Utils.toast(err.message, 'err');
      }
    });

    document.getElementById('btn-close-qr-scanner').addEventListener('click', function () {
      QRHelper.stopCameraScanner();
      document.getElementById('qr-scanner-panel').classList.add('hidden');
    });

    document.getElementById('qr-file-input').addEventListener('change', async function (e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const text = await QRHelper.scanImageFile(file);
        await processScannedQrText(text);
      } catch (err) {
        Utils.toast(err.message, 'err');
      } finally {
        e.target.value = '';
      }
    });

    document.getElementById('btn-open-manual-hall').addEventListener('click', function () {
      const code = document.getElementById('manual-hall-input').value.trim();
      if (!code) {
        Utils.toast('يرجى كتابة رقم القاعة أولاً.', 'err');
        return;
      }
      openHallForm(code, findBuildingForHall(code), 'يدوي');
    });

    document.getElementById('btn-change-hall').addEventListener('click', function () {
      document.getElementById('sector-report-card').classList.add('hidden');
      document.getElementById('sector-hall-picker').classList.remove('hidden');
    });

    ['rep-total', 'rep-present', 'rep-absent'].forEach(function (id) {
      document.getElementById(id).addEventListener('input', updateCountsValidation);
    });

    document.getElementById('student-search-input').addEventListener('input', handleStudentSearchInput);

    document.getElementById('btn-add-manual-student').addEventListener('click', function () {
      const name = document.getElementById('man-st-name').value.trim();
      if (!name) {
        Utils.toast('يرجى كتابة اسم الطالب.', 'err');
        return;
      }
      addAbsentStudent({
        code: document.getElementById('man-st-code').value.trim(),
        name: name,
        department: document.getElementById('man-st-dept').value,
        stage: document.getElementById('man-st-stage').value,
        isManual: true
      });
      document.getElementById('man-st-code').value = '';
      document.getElementById('man-st-name').value = '';
    });

    document.getElementById('proctor-search-input').addEventListener('input', handleProctorSearchInput);
    document.getElementById('btn-add-proctor-present').addEventListener('click', function () { addProctor('present'); });
    document.getElementById('btn-add-proctor-absent').addEventListener('click', function () { addProctor('absent'); });

    document.getElementById('btn-load-scheduled-proctors').addEventListener('click', function () {
      const hallCode = Utils.normalizeAr(document.getElementById('rep-hall').value);
      let loaded = 0;
      Object.keys(state.todaySchedule || {}).forEach(function (shiftKey) {
        const shiftHalls = state.todaySchedule[shiftKey];
        if (!shiftHalls || typeof shiftHalls !== 'object') return;
        Object.keys(shiftHalls).forEach(function (hKey) {
          if (Utils.normalizeAr(hKey) !== hallCode) return;
          const slots = shiftHalls[hKey];
          if (Array.isArray(slots)) {
            slots.forEach(function (slot) {
              const name = typeof slot === 'string' ? slot : (slot.name || slot.fullName || '');
              if (!name) return;
              const found = state.proctors.find(function (p) { return Utils.normalizeAr(p.name) === Utils.normalizeAr(name); }) ||
                { name: name, department: slot.dept || slot.department || '', staffType: slot.roleType || 'تدريسي', rank: slot.rank || '' };
              const exists = state.presentProctors.some(function (x) { return Utils.normalizeAr(x.name) === Utils.normalizeAr(found.name); });
              if (!exists) {
                state.presentProctors.push(found);
                loaded++;
              }
            });
          }
        });
      });
      if (loaded > 0) {
        renderProctorsTables();
        Utils.toast('تم جلب (' + loaded + ') مراقب من جدول اليوم كحضور (يمكنك نقل الغائب منهم).', 'ok');
      } else {
        Utils.toast('لم يُعثر على توزيع مسجل لهذه القاعة في تاريخ اليوم.', '');
      }
    });

    document.getElementById('hall-report-form').addEventListener('submit', handleReportSubmit);

    // إغلاق قوائم الاقتراحات عند النقر خارجها
    document.addEventListener('click', function (e) {
      if (!e.target.closest('.autocomplete-wrap')) {
        document.getElementById('student-suggestions').classList.add('hidden');
        document.getElementById('proctor-suggestions').classList.add('hidden');
      }
    });
  }

  return { init: init };
})();
