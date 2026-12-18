window.API = (function () {
  function isConfigured() {
    const url = (window.APP_CONFIG && window.APP_CONFIG.SCRIPT_URL) || '';
    return url && url.indexOf('YOUR_DEPLOYED_SCRIPT_ID') === -1;
  }

  /**
   * إرسال طلب POST بنوع text/plain;charset=utf-8 لتفادي مشكلة CORS Preflight
   * مع Google Apps Script Web App.
   */
  async function call(action, payload) {
    if (!isConfigured()) {
      throw new Error('لم يتم ضبط رابط SCRIPT_URL في ملف js/config.js بعد.');
    }

    const body = Object.assign({ action: action }, payload || {});
    const res = await fetch(window.APP_CONFIG.SCRIPT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
      redirect: 'follow'
    });

    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch (e) {
      throw new Error('استجابة غير صالحة من الخادم. تأكد من نشر Apps Script بصلاحية Anyone.');
    }

    if (!json.ok) {
      throw new Error(json.error || 'تعذر تنفيذ الطلب.');
    }
    return json;
  }

  return {
    isConfigured: isConfigured,
    call: call
  };
})();
