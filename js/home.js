/* =============================================
   home.js — 首页交互逻辑
   仅用于 index.html
   ============================================= */

(function () {
  'use strict';

  const startBtn = document.getElementById('startBtn');

  if (startBtn) {
    startBtn.addEventListener('click', function () {
      window.location.href = 'chat.html';
    });
  }
})();
