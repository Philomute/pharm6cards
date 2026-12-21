/* 轻量安装入口：Android/桌面走 beforeinstallprompt，iPhone 给出“添加到主屏幕”说明。 */
(function () {
  'use strict';
  var standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
  if (standalone) return;

  var deferred = null;
  var btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'pwa-install';
  btn.textContent = '安装到手机';
  btn.setAttribute('aria-label', '安装药理学六格卡到手机或电脑');
  document.body.appendChild(btn);

  var ua = navigator.userAgent || '';
  var isIOS = /iphone|ipad|ipod/i.test(ua);
  var isWeChat = /micromessenger/i.test(ua);

  function showHelp() {
    var old = document.querySelector('.pwa-help-mask');
    if (old) old.remove();
    var mask = document.createElement('div');
    mask.className = 'pwa-help-mask';
    mask.innerHTML =
      '<div class="pwa-help" role="dialog" aria-modal="true" aria-label="手机安装说明">' +
      '<button type="button" class="pwa-help-close" aria-label="关闭">×</button>' +
      '<h3>把药理学六格卡装到手机</h3>' +
      (isWeChat
        ? '<p>微信里打开网页会限制安装。请点右上角「…」→「在浏览器打开」，再用下面方法安装。</p>'
        : '') +
      '<ol>' +
      '<li><strong>Android</strong>：用 Chrome / Edge 打开本页 → 浏览器菜单 →「安装应用」或「添加到主屏幕」。</li>' +
      '<li><strong>iPhone</strong>：用 Safari 打开本页 → 点底部「分享」→「添加到主屏幕」。</li>' +
      '<li><strong>电脑</strong>：Chrome / Edge 地址栏右侧安装图标，或菜单 →「安装药理学六格卡」。</li>' +
      '</ol>' +
      '<p class="pwa-help-note">安装后桌面会出现「药理」图标，断网也能打开。直接双击本地 HTML 文件时，浏览器通常不提供安装；把整个文件夹放到 HTTPS 网站（例如 GitHub Pages）后再在手机上打开即可安装。</p>' +
      '<button type="button" class="btn pwa-help-ok">知道了</button>' +
      '</div>';
    document.body.appendChild(mask);
    function close() { mask.remove(); }
    mask.addEventListener('click', function (e) { if (e.target === mask) close(); });
    mask.querySelector('.pwa-help-close').addEventListener('click', close);
    mask.querySelector('.pwa-help-ok').addEventListener('click', close);
    mask.querySelector('.pwa-help-ok').focus();
  }

  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    deferred = event;
    btn.classList.add('ready');
    btn.textContent = '安装到手机';
  });

  btn.addEventListener('click', function () {
    if (deferred) {
      deferred.prompt();
      deferred.userChoice.then(function () { deferred = null; btn.classList.remove('ready'); }).catch(function () { deferred = null; });
      return;
    }
    showHelp();
  });

  if (isIOS) btn.textContent = '安装到 iPhone';
  btn.hidden = false;

  window.addEventListener('appinstalled', function () {
    btn.hidden = true;
    if (deferred) { deferred = null; }
  });
})();
