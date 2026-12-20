# U-AIM DRUM — drum.u-aim.com

ブラウザで叩けるドラム。キーボード・タップ・USB電子ドラム(Web MIDI)対応。
静的サイト(ビルド不要)。GitHub Pages で配信。

- `js/kits.js` 音色(すべてWeb Audioで合成、サンプル音源なし)
- `js/songs.js` レッスンと曲(オリジナルのリズム・コード進行)
- `js/chart.js` 譜面の組み立て、MIDI / Clone Hero .chart の読み込み、MIDI書き出し
- `js/game.js` 譜面ゲーム(スケジューラ・判定・描画)
- `js/app.js` 画面

## 記事 (/blog/)

- 記事の元は `tools/blog/posts/*.md`。`python3 -I tools/blog/build.py` で `blog/` と `sitemap.xml` の /blog/ 部分を作り直します。
- リズムの図(`[[grid:名前]]`)は `js/songs.js` のパターンから描くので、アプリのレッスンと必ず同じになります。
- アプリへのリンクは `[[app:#game/曲のid|文言|補足]]`。
