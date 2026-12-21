# Timestamp Injector for Gemini

Browser extension to inject timestamps into AI chat interfaces (currently tailored for Gemini).

## Features

- Gemini が記録した各ターンの日時を、質問と回答の下に表示します。両方に同じターンの日時を使います。
- ポップアップで文字色・サイズ・日時形式を変更できます。Font で Google Sans（拡張機能に同梱、SIL OFL 1.1）や端末のフォントを選び、Italic で斜体を個別に切り替えられます。端末にないフォントを選ぶと、同じ系統の代替フォントで表示します。
- 12時間（AM/PM）と24時間を切り替えられます。日時が届いていないターンは空欄になり、履歴の読み込み後に表示されます。

The popup lets you set Google Sans (bundled locally under SIL OFL 1.1), a local system font, italics, text color, size, date format and a 12- or 24-hour clock. If a chosen system font is unavailable, the browser uses a fallback. Both messages show the recorded turn time. When no time is available, the extension leaves it blank. Firefox offers preset colors only.

Firefox では文字色をプリセットから選べます。

## Project Structure

- `extension/` - Source code for the Chrome/Edge/Firefox Browser Extension.

## Installation

### From the store

- **Chrome**: [Chrome Web Store](https://chromewebstore.google.com/detail/timestamp-injector-for-ge/onanhdgcojiopbbokcfkjafpebbmapcn)
- **Firefox**: [Firefox Add-ons (AMO)](https://addons.mozilla.org/uk/firefox/addon/timestamp-injector-for-gemini/)
- **Edge**: [Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/timestamp-injector-for-ge/leanejedojdajemfoacfpljdggeloobf?hl=en-US)

### From source (unpacked)

1. Clone or download this repository.
2. Open your browser and go to the extensions page (`chrome://extensions/` or `edge://extensions/`).
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the `extension/` directory.

*(For release builds, please use `npm run build` to generate zip files for each browser in the `dist/` directory.)*

## Usage

Simply open Gemini. Timestamps will automatically be injected under each message. Click the extension icon to customize the appearance and format of the timestamps.

## Privacy & Data Usage

This extension operates entirely locally within your browser. It does not collect, store, or transmit any personal data, chat history, or usage statistics to external servers. See the [Privacy Policy](PRIVACY_POLICY.md) for more details.

## Help and feedback / お問い合わせ

- [Report a bug or request a feature on GitHub](https://github.com/KUDsCo/timestamp-injector-for-gemini/issues/new) · [不具合の報告・機能の要望](https://github.com/KUDsCo/timestamp-injector-for-gemini/issues/new) — Public, GitHub sign-in required / 公開・GitHub ログインが必要です。
- [Ask on the KUDs Blog in Japanese](https://kuds.blog/google/timestamp-injector-for-gemini/#comment-reply-btn) · [紹介記事で質問する](https://kuds.blog/google/timestamp-injector-for-gemini/#comment-reply-btn) — Public comments / コメントは公開されます。
- [Contact KUDs privately by email](https://kuds.jp/#about) · [メールで非公開の相談をする](https://kuds.jp/#about) — Use this for security issues or if you do not use GitHub. Include the product name, Timestamp Injector for Gemini.

Please keep personal information, credentials, chat content and unredacted screenshots out of public reports. The extension opens these links only when you click and never attaches your chat or browsing URL.

脆弱性の報告や GitHub を使わない場合は、上記のメール窓口に製品名（Timestamp Injector for Gemini）を添えてご連絡ください。公開欄に個人情報、認証情報、会話内容、加工していない画面写真を載せないでください。リンクはクリックしたときだけ開き、拡張機能が会話や閲覧中の URL を添付することはありません。

## License

MIT License

Bundled Google Sans font files in `extension/fonts/` are subsetted to timestamp glyphs (`0-9`, `-`, `/`, `:`, space, `A`, `M`, `P`) and licensed under the [SIL Open Font License 1.1](extension/fonts/OFL.txt).
