window.QRHelper = (function () {
  let scannerInstance = null;
  let scanning = false;

  async function startCameraScanner(elementId, onDecodeSuccess) {
    if (typeof Html5Qrcode === 'undefined') {
      throw new Error('مكتبة قارئ QR لم تُحمّل بعد. تأكد من الاتصال بالإنترنت.');
    }
    await stopCameraScanner();

    scannerInstance = new Html5Qrcode(elementId);
    scanning = true;

    const config = { fps: 10, qrbox: { width: 240, height: 240 } };
    try {
      await scannerInstance.start(
        { facingMode: 'environment' },
        config,
        function (decodedText) {
          stopCameraScanner();
          onDecodeSuccess(decodedText);
        },
        function () {
          // تجاهل الإطارات الفارغة أثناء البحث عن الرمز
        }
      );
    } catch (err) {
      scanning = false;
      throw new Error('تعذر تشغيل الكاميرا. تأكد من منح إذن الكاميرا للمتصفح أو استخدم خيار التقاط صورة QR.');
    }
  }

  async function stopCameraScanner() {
    if (scannerInstance && scanning) {
      try {
        await scannerInstance.stop();
        await scannerInstance.clear();
      } catch (e) {
        // تجاهل أخطاء الإغلاق المكرر
      }
    }
    scanning = false;
    scannerInstance = null;
  }

  async function scanImageFile(file) {
    if (typeof Html5Qrcode === 'undefined') {
      throw new Error('مكتبة قارئ QR غير متوفرة حالياً.');
    }
    const tempId = 'qr-file-temp-holder';
    let holder = document.getElementById(tempId);
    if (!holder) {
      holder = document.createElement('div');
      holder.id = tempId;
      holder.style.display = 'none';
      document.body.appendChild(holder);
    }
    const fileScanner = new Html5Qrcode(tempId);
    try {
      const decodedText = await fileScanner.scanFile(file, true);
      fileScanner.clear();
      return decodedText;
    } catch (err) {
      throw new Error('لم يتم العثور على رمز QR واضح في الصورة. حاول التقاط صورة أوضح.');
    }
  }

  /**
   * توليد بطاقات QR الجاهزة للطباعة على ورق A4 (بدون روابط إنترنت)
   */
  function renderPrintableQrGrid(containerEl, halls) {
    containerEl.innerHTML = '';
    if (!halls || halls.length === 0) {
      containerEl.innerHTML = '<p class="muted">لا توجد قاعات مسجلة بعد. استخدم زر المزامنة مع moraqbat_state.json أو أضف قاعة.</p>';
      return;
    }

    const uni = (window.APP_CONFIG && window.APP_CONFIG.UNIVERSITY_NAME) || '';
    const college = (window.APP_CONFIG && window.APP_CONFIG.COLLEGE_NAME) || '';

    halls.forEach(function (h, idx) {
      const card = document.createElement('div');
      card.className = 'qr-card';
      card.innerHTML =
        '<div class="qr-card-uni">' + Utils.escapeHtml(uni) + '</div>' +
        '<div class="qr-card-uni">' + Utils.escapeHtml(college) + '</div>' +
        '<div class="qr-card-hall">قاعة: ' + Utils.escapeHtml(h.hallCode) + '</div>' +
        '<div class="qr-card-bldg">البناية: ' + Utils.escapeHtml(h.building) + '</div>' +
        '<div class="qr-code-box" id="qr-canvas-' + idx + '"></div>' +
        '<div class="qr-card-note">يُمسح حصراً من داخل تطبيق لجان القاعات (لا يفتح للطلبة)</div>';
      containerEl.appendChild(card);

      const box = card.querySelector('#qr-canvas-' + idx);
      if (typeof QRCode !== 'undefined') {
        new QRCode(box, {
          text: h.qrPayload,
          width: 170,
          height: 170,
          colorDark: '#000000',
          colorLight: '#ffffff',
          correctLevel: QRCode.CorrectLevel.M
        });
      }
    });
  }

  return {
    startCameraScanner: startCameraScanner,
    stopCameraScanner: stopCameraScanner,
    scanImageFile: scanImageFile,
    renderPrintableQrGrid: renderPrintableQrGrid
  };
})();
