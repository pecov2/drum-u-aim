/*
 * AdSense(他のU-AIMサイトと同じ自動広告)
 * - 本番(drum.u-aim.com)でだけ読み込みます。
 * - 広告の種類や出し方は AdSense の管理画面(サイト → drum.u-aim.com / u-aim.com の自動広告)で変えられます。
 */
(function () {
  'use strict';
  var CLIENT = 'ca-pub-8050823753741478';
  if (location.hostname !== 'drum.u-aim.com') return;
  var s = document.createElement('script');
  s.async = true;
  s.crossOrigin = 'anonymous';
  s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + CLIENT;
  document.head.appendChild(s);
})();
