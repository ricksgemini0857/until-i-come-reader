# 《直到我來》小說閱讀站

GitHub Pages 靜態網站。內建《直到我來》公開全文（四卷 44 章、作者後記與考據附錄），也可匯入本機 EPUB 3。電子書、偏好、書籤、續讀位置保存在瀏覽器。同一瀏覽器會保存最近匯入的一本，配圖或複雜版面請使用支援完整 EPUB 的專用閱讀器。

## 本機預覽

在此資料夾執行 `python3 -m http.server 8000`，在瀏覽器開啟 `http://localhost:8000/`。由伺服器載入模組與開啟 EPUB 解析。

## GitHub Pages

將本目錄檔案放入儲存庫的 `main` 根目錄。在 Settings → Pages 選 Deploy from a branch、`main`、`/(root)`。以設定頁顯示的正式網址為準。網站用相對路徑，可放在 GitHub Pages 的專案子路徑。

## 參考站拆解

[聖術師公開源碼](https://github.com/linfish51302/sanctarist-novel)的 `index.html` 用影片、遮罩與標題分層呈現氛圍，並讓目錄、角色、世界觀和閱讀入口有獨立路徑。`universe.html` 提供捲動進度和互動熱區，`prologue.html` 使用章節跳轉及可點開的正文道具。此專案採用自有場景插畫與開場短片、書名閱讀入口、故事行旅、人物圖鑑和正文插畫。


公開全文在 `novel.mjs`，四卷正文已逐章核對 Notion 定稿。`#read/sample/0` 的舊連結會轉到全文第一章。匯入的電子書、閱讀進度和書籤各自存於讀者瀏覽器。
