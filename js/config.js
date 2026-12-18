/**
 * إعدادات الاتصال بالخلفية (Google Apps Script) وGoogle OAuth 2.0
 * قم بتحديث القيمتين أدناه بعد نشر السكربت وتجهيز OAuth Client ID.
 */
window.APP_CONFIG = {
  // رابط Web App بعد نشر backend/Code.gs في Google Apps Script
  SCRIPT_URL: 'https://script.google.com/macros/s/AKfycbxvTrF2TyKLnE2ceC3GqSalC5EWlwnPte1LxgXZszrrh22AVtEztHaNmOv3a0Iy5m96/exec',
  GOOGLE_CLIENT_ID: '670756327247-q4l02e628qmqmvlpupccdhnlpcludarj.apps.googleusercontent.com',

  // بيانات الترويسة الرسمية لطباعة بطاقات QR والتقارير
  UNIVERSITY_NAME: 'الجامعة الإسلامية في النجف الأشرف',
  COLLEGE_NAME: 'كلية التقنيات الطبية / لجنة الامتحانات الموحدة',

  // قائمة الوجبات الامتحانية المتاحة
  SHIFTS: [
    'صباحي / وجبة 1',
    'صباحي / وجبة 2',
    'مسائي / وجبة 1',
    'مسائي / وجبة 2',
    'وجبة التحميل'
  ],

  // الأقسام الافتراضية (تُدمج تلقائياً مع الأقسام المجلوبة من Google Sheet)
  DEFAULT_DEPARTMENTS: [
    'تقنيات التخدير',
    'تقنيات المختبرات الطبية',
    'تقنيات الأشعة',
    'تقنيات التجميل والليزر',
    'تقنيات الغسيل الكلوي'
  ],

  // المراحل الدراسية
  STAGES: ['الأولى', 'الثانية', 'الثالثة', 'الرابعة']
};
