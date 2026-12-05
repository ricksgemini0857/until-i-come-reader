# 《直到我來》小說閱讀站

GitHub Pages 靜態網站。內建《直到我來》第一章選段，以及可匯入本機 EPUB 3 的閱讀器。電子書、偏好、書籤、續讀位置保存在瀏覽器。同一瀏覽器會保存最近匯入的一本，配圖或複雜版面請使用支援完整 EPUB 的專用閱讀器。

## 本機預覽

在此資料夾執行 `python3 -m http.server 8000`，在瀏覽器開啟 `http://localhost:8000/`。由伺服器載入模組與開啟 EPUB 解析。

## GitHub Pages

將本目錄檔案放入儲存庫的 `main` 根目錄。在 Settings → Pages 選 Deploy from a branch、`main`、`/(root)`。以設定頁顯示的正式網址為準。網站用相對路徑，可放在 GitHub Pages 的專案子路徑。

## 參考站拆解

[聖術師公開源碼](https://github.com/linfish51302/sanctarist-novel)的 `index.html` 用影片、遮罩與標題分層呈現氛圍，並讓目錄、角色、世界觀和閱讀入口有獨立路徑。`universe.html` 提供捲動進度和互動熱區，`prologue.html` 使用章節跳轉及可點開的正文道具。此專案採用自有水彩封面、穩定可點擊的試閱入口、按需展開的資料卡與閱讀續讀。

公開內容在 `sample.mjs`，網站不含完整小說、未公開附錄或本機電子書檔。要擴充公開內容，可依同一章節結構新增經授權發行的章節。
