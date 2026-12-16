### Screen QR Reader
[English](#english) | [日本語](#%E6%97%A5%E6%9C%AC%E8%AA%9E)

---

#### English
**Screen QR Reader** is a lightweight Chrome Extension (Manifest V3) that scans QR codes currently visible in your active browser tab—without needing a smartphone or external scanner app—so you can inspect, copy, or safely open their URLs.

<img width="364" height="175" alt="image" src="https://github.com/user-attachments/assets/1837cb2b-d3c4-4158-87ce-a7c534aa117f" />

##### Features
*   **Instant Screen Scan:** Captures the visible area of your active tab and detects QR codes in one click or via keyboard shortcut.
*   **High-Accuracy Multi-Pass Detection:**
    *   Uses Chrome's native `BarcodeDetector` API when available, with an automatic fallback to `jsQR`.
    *   Combines downscaled scans (for HiDPI / Retina displays and large QR codes), overlapping 3×2 grid tiles (for small or multiple QR codes), and dark-mode color inversion.
*   **URL Inspection & Safe Actions:**
    *   Displays a cropped thumbnail of each detected QR code alongside the extracted domain and full URL (or plain text).
    *   Lets you open valid `http://` / `https://` links in a **new tab**, open in the **current tab**, or **copy** the raw content to your clipboard.
*   **Privacy First:** Runs 100% locally in your browser. Requires only the minimal `activeTab` permission (activated strictly when you click the icon or press the shortcut) and sends no data to external servers.

<img width="1422" height="725" alt="image" src="https://github.com/user-attachments/assets/41a3586c-49c0-4920-97be-5dbc2e08e8f2" />

##### Shortcuts & Usage
1. Navigate to a webpage displaying one or more QR codes.
2. Trigger the extension using **either** method:
    *   Click the **Screen QR Reader** icon in the Chrome toolbar.
    *   Press the shortcut key:

| Shortcut | Action |
| ------ | ------ |
| `Alt + Shift + Q` | Scan QR codes visible in the current tab |

3. Review the detected QR code(s) in the popup and choose **Open in new tab**, **Current tab**, or **Copy**.

**Note on Restricted Pages:** Due to Chrome security restrictions, extensions cannot capture internal browser pages (`chrome://...`, `edge://...`), the Chrome Web Store, or local `file://` URLs unless explicitly allowed in extension settings.

##### Installation (Load Unpacked)
1. Get the extension files using **either** method:
    *   **Download ZIP:** Click the green **<> Code** button near the top of this repository page, select **Download ZIP**, and extract the downloaded archive.
    *   **Clone via Git:**
```bash
git clone https://github.com/shiro-qube/screen-qr-reader.git
```
2. Open Chrome (or any Chromium-based browser such as Edge, Brave, Arc) and navigate to `chrome://extensions/`.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the `screen-qr-reader` folder.

##### Project Structure
```text
screen-qr-reader/
├── README.md
├── LICENSE
├── THIRD_PARTY_LICENSES.md
├── manifest.json
├── popup.html
├── popup.css
├── popup.js
├── jsQR.js
└── icons/
    └── icon128.png
```

##### Third-Party Libraries
*   **[jsQR](https://github.com/cozmo/jsQR)** — Copyright (c) 2018 Cosmo Wolfe, licensed under the [Apache License 2.0](THIRD_PARTY_LICENSES.md).

##### Contributing
Issues and Pull Requests are welcome!
*   **Detection edge cases:** If a specific QR code style, contrast ratio, or screen resolution fails to scan, please open an issue with details (such as display scaling or QR size).

##### License
[MIT License](LICENSE)

---

#### 日本語
**Screen QR Reader** は、ブラウザの現在のタブに表示されているQRコードをスマホなしでそのまま読み取り、URLの確認・コピー・安全なアクセスができる軽量なChrome拡張機能（Manifest V3）です。

<img width="364" height="175" alt="image" src="https://github.com/user-attachments/assets/727b831d-6599-42fe-a858-0380d00d34d0" />

##### 特徴
*   **ワンクリックで画面上のQRコードをスキャン:** アクティブなタブの表示領域をキャプチャし、画面内のQRコードを即座に検出します。
*   **高精度なマルチパス検出:**
    *   利用可能な環境ではブラウザ標準の `BarcodeDetector` API を優先使用し、未対応環境では `jsQR` に自動でフォールバックします。
    *   縮小スキャン（HiDPI / Retinaディスプレイや大きなQRコード対策）、3×2のグリッド分割スキャン（小さなQRコードや複数同時検出に対応）、ダークモード等の色反転検出を組み合わせています。
*   **アクセス前のURL確認と便利なアクション:**
    *   検出したQRコードの切り抜きサムネイルとともに、ドメイン名とフルURL（またはテキスト内容）を一覧表示します。
    *   有効な `http://` / `https://` URLの場合は **「Open in new tab（新しいタブで開く）」「Current tab（現在のタブで開く）」「Copy（コピー）」** から操作を選べます。
*   **プライバシー重視のローカル完結設計:** 処理はすべてブラウザ内で完結し、外部サーバーへの通信は一切行いません。要求する権限も最小限の `activeTab`（アイコンクリックまたはショートカット実行時のみ有効）だけです。

<img width="1422" height="725" alt="image" src="https://github.com/user-attachments/assets/dd8a5e5c-708f-4830-9ae4-fa8625262381" />

##### ショートカット・使い方
1. QRコードが表示されているWebページを開きます。
2. 以下の **どちらか** の方法で拡張機能を起動します。
    *   Chromeツールバーの **Screen QR Reader** アイコンをクリックする。
    *   ショートカットキーを押す：

| ショートカット | 機能 |
| ------ | ------ |
| `Alt + Shift + Q` | 現在のタブに表示されているQRコードをスキャン |

3. ポップアップに検出結果が表示されたら、**Open in new tab**・**Current tab**・**Copy** のいずれかを選択します。

**制限付きページに関する仕様について:** Chromeのセキュリティ仕様により、`chrome://` などのブラウザ内部ページや Chrome ウェブストアのページでは画面キャプチャが制限されているためスキャンできません。

##### インストール方法
1. 以下の **どちらか** の方法で拡張機能のファイルを入手します。
    *   **ZIPでダウンロード:** このページ上部にある緑色の **<> Code** ボタンをクリックし、**Download ZIP** を選択してダウンロード後、ZIPファイルを解凍します。
    *   **Gitでクローン:**
```bash
git clone https://github.com/shiro-qube/screen-qr-reader.git
```
2. Chrome（またはEdge・Brave等のChromium系ブラウザ）で `chrome://extensions/` を開きます。
3. 右上の **「デベロッパー モード」** をオンにします。
4. 左上の **「パッケージ化されていない拡張機能を読み込む」** をクリックし、`screen-qr-reader` フォルダを選択します。

##### ディレクトリ構造
```text
screen-qr-reader/
├── README.md
├── LICENSE
├── THIRD_PARTY_LICENSES.md
├── manifest.json
├── popup.html
├── popup.css
├── popup.js
├── jsQR.js
└── icons/
    └── icon128.png
```

##### サードパーティライブラリ
*   **[jsQR](https://github.com/cozmo/jsQR)** — Copyright (c) 2018 Cosmo Wolfe（[Apache License 2.0](THIRD_PARTY_LICENSES.md)）

##### コントリビュート
バグ報告・改善提案・Pull Requestを歓迎します！
*   **読み取り精度の改善:** 特定の配色や解像度・サイズのQRコードが読み取れない場合は、画面の拡大率や状況などの詳細を添えてIssueでお知らせください。

##### ライセンス
[MIT License](LICENSE)
