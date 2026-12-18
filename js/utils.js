window.Utils = (function () {
  function normalizeAr(str) {
    return String(str || '')
      .trim()
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/\s+/g, ' ')
      .toLowerCase();
  }

  function escapeHtml(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toast(message, type) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (type || '');
    el.textContent = message;
    container.appendChild(el);
    setTimeout(function () {
      el.remove();
    }, 4200);
  }

  function todayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function exportCsv(filename, headers, rows) {
    const esc = function (v) {
      const s = String(v === null || v === undefined ? '' : v).replace(/"/g, '""');
      return '"' + s + '"';
    };
    const lines = [headers.map(esc).join(',')];
    rows.forEach(function (r) {
      lines.push(r.map(esc).join(','));
    });
    const bom = '\uFEFF';
    const blob = new Blob([bom + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function setBusy(btn, busy, labelWhileBusy) {
    if (!btn) return;
    if (busy) {
      btn.dataset.origText = btn.textContent;
      btn.disabled = true;
      if (labelWhileBusy) btn.textContent = labelWhileBusy;
    } else {
      btn.disabled = false;
      if (btn.dataset.origText) btn.textContent = btn.dataset.origText;
    }
  }

  return {
    normalizeAr: normalizeAr,
    escapeHtml: escapeHtml,
    toast: toast,
    todayIso: todayIso,
    exportCsv: exportCsv,
    setBusy: setBusy
  };
})();
