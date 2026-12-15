# Yomiiro (読み色)

Highlight a passage, add a question and come back to it in Chrome. Yomiiro keeps a searchable library in your browser profile. Tag colors tell you why you marked a passage. Review status tells you whether you still want to study it.

**Development preview.** Use a disposable profile and synthetic examples. Build from source with the [contribution guide](CONTRIBUTING.md).

[Build from source](CONTRIBUTING.md#local-build) · [Changelog](CHANGELOG.md) · [Privacy](PRIVACY.md) · [日本語](#日本語)

![A blue highlight on a sample PDF about moonlight with the matching passage in the side rail](.github/images/reader.png)

## Try it

1. On an HTTPS page, open Yomiiro and allow just this site. Select a phrase and choose **Unclear** in the inline toolbar. Add a question in the reading panel. Reload to check that the same occurrence returns. Use **Reconnect** if the text no longer matches.
2. Choose **Open a PDF** and pick or drop a saved file. Select text directly on the rendered page, choose a tag and open **Passages and notes**. If alignment fails, choose **Read extracted text** and compare it with the image. Scans without selectable text have no OCR.
3. In the library, narrow the list by tag, site or collection. **Review today** offers up to five eligible passages. Mark one understood to remove it from the queue without changing its color.
4. Preview Markdown, JSON or a study prompt before copying or downloading. You choose whether to share it. Yomiiro makes no AI calls.

![The review queue in light mode with a question about the Moon and a document note](.github/images/library.png)

Both screenshots use invented reading material.

## Your data

No account, backend, analytics or automatic uploads. Websites can observe selections and visible highlights. Your live library is readable to anyone with sufficient access to the browser profile. Make an encrypted backup before switching profiles or uninstalling. Save the password separately. There is no password reset.

[Privacy](PRIVACY.md) · [Report a security concern](SECURITY.md) · [Apache License 2.0](LICENSE)

[Sponsor the maintainer](https://github.com/sponsors/markjaykun) to support compatibility testing and maintenance. All features are free.

## Contributing

Start with the [local build and tests](CONTRIBUTING.md), read our [community standards](CODE_OF_CONDUCT.md) and use synthetic examples in reports. The packaged extension includes PDF.js and Zod. Its third-party notices and license texts ship alongside the extension files.

## 日本語

読み色は、選んだ文章と疑問を Chrome のプロファイルに保存する拡張機能です。色は選んだ理由を、学習状態は復習の必要性を表します。開発版ではテスト用プロファイルと架空の文章をお使いください。外部の AI への自動送信はありません。削除や移行の前に暗号化バックアップを作成し、パスワードは別に保管してください。

### 試してみる

1. [ビルド手順](CONTRIBUTING.md#local-build)に従い、Chrome の拡張機能画面でデベロッパー モードを有効にして、展開した `build/safety/` を読み込みます。
2. HTTPS のテストページで、そのサイトだけを許可します。文章を選択して「疑問」を付け、メモを書きます。再読み込みして同じ箇所に色が付くか確認します。
3. 「PDF を開く」から保存済みのテスト用 PDF を選び、ページ上の文章を選択します。位置が合わない場合は「抽出したテキストを読む」で画像と照合してください。
4. ライブラリの「今日の復習」で最大 5 件のハイライトを見直せます。書き出す前に、プレビューに含まれる文章とメモを確認してください。

通常の書き出しは平文です。サイトは選択範囲やハイライトを検知できる場合があります。バックアップのパスワードは別に保管してください。リセットはできません。

[変更履歴](CHANGELOG.md) · [プライバシー](PRIVACY.md) · [セキュリティ上の問題の報告](SECURITY.md)
