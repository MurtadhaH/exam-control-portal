(function () {
  function initApp() {
    if (window.APP_CONFIG && window.APP_CONFIG.COLLEGE_NAME) {
      const sub = document.getElementById('brand-subtitle');
      if (sub) sub.textContent = window.APP_CONFIG.COLLEGE_NAME;
    }

    if (!API.isConfigured()) {
      document.getElementById('config-warning').classList.remove('hidden');
    }

    // التبديل بين البوابات الثلاث
    document.querySelectorAll('.role-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        const view = tab.dataset.view;
        QRHelper.stopCameraScanner();

        document.querySelectorAll('.role-tab').forEach(function (t) {
          t.classList.remove('active');
          t.setAttribute('aria-selected', 'false');
        });
        tab.classList.add('active');
        tab.setAttribute('aria-selected', 'true');

        document.querySelectorAll('.view-section').forEach(function (sec) {
          sec.classList.remove('active');
        });
        document.getElementById('view-' + view).classList.add('active');
      });
    });

    SectorModule.init();
    AdminModule.init();
    DeptHeadModule.init();
  }

  document.addEventListener('DOMContentLoaded', initApp);
})();
