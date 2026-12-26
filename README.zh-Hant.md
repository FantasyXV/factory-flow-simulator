# 產線模擬器

[在第 8 秒看產線](https://fantasyxv.github.io/zh/projects/digital-twin-factory/?line=mill-8-1-1-5-8-timing-conveyor1x4-buffer2-machine3-inspect1#demo) · [English](README.md) · [排程方法](docs/method.md)

**把等候區加大，零件就能更早做完嗎？** 我做了一條可以暫停、倒帶的模擬產線。碰到堵塞時，可以跟著一個零件，看它到底在哪裡等，再改一個條件重跑。

在這個八件的小例子裡，暫存區從兩格加到四格，輸送帶晚了三秒才堵住，整批仍然要 **29 秒**。把機台每件加工時間從三秒改為一秒，才把完工時間縮短到 **13 秒**。

[![八個零件的時間軸。U5 加工與移動共 8 秒，在輸送帶卡住 2 秒，在暫存區等了 6 秒。](docs/workshop.svg)](https://fantasyxv.github.io/zh/projects/digital-twin-factory/#compare-line)

[比較 U5 在三條產線的時間軸](https://fantasyxv.github.io/zh/projects/digital-twin-factory/#compare-line)，再換成 U8，看看第一次堵塞移到哪裡。[用 TypeScript 重跑三組範例](https://fantasyxv.github.io/zh/code/#line)。

## 打開三次模擬

| 設定 | 第一次堵塞 | 全批完工 | 看時間軸 |
| --- | ---: | ---: | --- |
| [原始設定](examples/workshop.json) | 第 8 秒，U5 | 29 秒 | [追蹤 U5](https://fantasyxv.github.io/zh/projects/digital-twin-factory/?line=mill-8-1-1-5-8-timing-conveyor1x4-buffer2-machine3-inspect1#demo) |
| [暫存從兩格增加到四格](examples/more-space.json) | 第 11 秒，U8 | 29 秒 | [看堵塞延後](https://fantasyxv.github.io/zh/projects/digital-twin-factory/?line=mill-8-1-1-8-11-timing-conveyor1x4-buffer4-machine3-inspect1#demo) |
| [機台從三秒縮短到一秒](examples/faster-machine.json) | 沒有堵塞 | 13 秒 | [比較兩條曲線](https://fantasyxv.github.io/zh/projects/digital-twin-factory/?line=mill-8-1-3-5-8-timing-conveyor1x4-buffer2-machine1-inspect1#demo) |

原始設定下，第 8 秒時 U5 已經走完輸送帶，下一站卻被 U3 和 U4 佔滿了。U5 在輸送帶末端等到第 10 秒，進了暫存區後，又等到第 16 秒才能開始加工。加大暫存區會改變等候的位置，機台仍然每三秒才能接一件。

## 在自己的電腦重跑

使用 Node.js 20.18 以上版本。建置只需要 TypeScript，編譯完成後可離線執行。

```sh
npm ci
npm test
node tools/flow.mjs --part 5 --at 8
```

第一行會顯示 `8 parts in 29 s`。報表末尾有能直接打開網頁時間軸的連結。加上 `--sweep` 和工站編號，就能依序測試這一站所有可用的設定。

```sh
node tools/flow.mjs --sweep 2
node tools/flow.mjs --sweep 3
node tools/flow.mjs examples/production.json --sweep 5
```

[量產範例](examples/production.json)有 24 個零件和 12 個工站。機台從三秒改為一秒，整批從 88.5 秒縮短到 63.5 秒。沖壓機前的輸送帶仍然在第 5 秒首次堵塞。

## 帶走結果

```sh
node tools/flow.mjs --format csv --out visits.csv
node tools/flow.mjs --format svg --out timeline.svg
node tools/flow.mjs --at 8 --format json
node tools/flow.mjs --from "https://fantasyxv.github.io/zh/projects/digital-twin-factory/?line=mill-8-1-3-5-8-timing-conveyor1x4-buffer2-machine1-inspect1#demo" --format json
```

CSV 列出每次進站、作業結束與離站的時間。SVG 用顏色和紋理標出加工、堵塞與排隊。JSON 提供當下狀態、工站統計與零件紀錄。`--out` 只會建立新檔案。在[網頁編輯器](https://fantasyxv.github.io/zh/projects/digital-twin-factory/#demo)按「複製連結」，再把連結貼到 `--from` 後面的引號內，就能離線重跑。

## 範圍與驗證

這個專案取自我公開網頁的[排程核心](https://github.com/FantasyXV/fantasyxv.github.io/blob/33145599b8a96ba90fcb3f67512c51b39ba72602/src/line/model.ts)，採用單一路徑、固定加工時間與先進先出佇列。所有資料都是模擬範例，無法直接推估真實工廠的產量，也沒有連接或控制現場設備。

測試會用[另一套逐步模擬器](verification/reference.mjs)每 0.25 秒推進一次，逐項核對 1,000 條產線的進出站時間，也會檢查同時交接、暫存區容量為零、錯誤輸入與網頁連結還原。

[查看程式](src/model.ts) · [方法與限制](docs/method.md) · [呂冠廷的作品集](https://fantasyxv.github.io/zh/)
