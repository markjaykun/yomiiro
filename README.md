# Yomiiro (読み色)

Highlight a passage, add a question and come back to it in Chrome. Yomiiro keeps a searchable library in your browser profile. Tag colors tell you why you marked a passage. Review status tells you whether you still want to study it.

No account is required. To build from source, follow the [contribution guide](CONTRIBUTING.md).

[Build from source](CONTRIBUTING.md#local-build) · [Changelog](CHANGELOG.md) · [Privacy](PRIVACY.md) · [日本語](#日本語)

![A blue highlight on a sample PDF about moonlight with the matching passage in the side rail](.github/images/reader.png)

## Try it

1. On an HTTPS page, open Yomiiro and allow just this site. Select a phrase and choose **Unclear** in the inline toolbar. Add a question in the reading panel. Reload to check that the same occurrence returns. Use **Reconnect** if the text no longer matches.
2. On an HTTPS PDF, click the Yomiiro toolbar icon and choose **Reopen in Yomiiro**. For a saved copy, choose **Open a PDF**. Select text directly on the rendered page, choose a tag and open **Passages and notes**. If alignment fails, choose **Read extracted text** and compare it with the image. Scans without selectable text have no OCR.
3. In the library, narrow the list by tag, site or collection. **Review today** offers up to five eligible passages. Mark one understood to remove it from the queue without changing its color.
4. Preview Markdown, JSON or a study prompt before copying or downloading. You choose whether to share it. Yomiiro makes no AI calls.

![The review queue in light mode with a question about the Moon and a document note](.github/images/library.png)

Both screenshots use invented reading material.

## Ask AI

New to the workflow? In **Library → Recent**, expand **How to learn with Ask AI** for a short guide. It stays in the extension and requires no sign-in.

1. Choose **Ask AI** on a saved highlight in the reading panel, PDF reader or library. To ask about several passages, check them first and use **Ask AI** beside the selection controls.
2. Choose **Ask your own question** for a blank field or edit a study template. Switching tasks keeps each draft until you close the dialog. Set the response language. The prompt starts with the selected quotes and task. You can add available paragraphs, tag instructions or individual passage notes.
3. Choose **Clipboard only**, ChatGPT, Claude, Gemini, Perplexity or a custom HTTPS homepage. Choose **Set as default on this device** only if you want to remember the destination. Save **Clipboard only** to clear it.
4. Choose **Preview exact text** and check the prompt. **Copy prompt** copies the text. **Copy and open** also opens the chosen site in a new tab. You decide whether to paste and submit. If copying fails, select the preview and copy it manually.

In the reading panel or PDF reader, **Ask about latest highlight** opens the newest highlight still attached in the current view. Check the quote before continuing.

In **Task shortcuts**, assign the current task to **Alt+Shift+1**, **2** or **3** (Option instead of Alt on Mac). Click the pinned button or use its shortcut while editing. This switches tasks without copying. Choose **Not pinned** to remove the shortcut. You can also opt in to showing the last three templates you copied.

With a checked highlight focused in the library, reading panel or PDF viewer, press **⌘ Enter** (**Ctrl+Enter** on Windows and Linux) to ask about all checked highlights. This opens the editor without copying or sending anything.

Inside **Ask AI**, press **⌘ Enter** (Windows and Linux **Ctrl+Enter**) to preview. From the preview, **⌘ Shift Enter** (**Ctrl+Shift+Enter**) copies without opening a site. Enter adds a line in the question. Escape closes the dialog.

### Ask about several documents

Filter by collection, tag or document and choose **Ask about matching highlights**. Collections include their subcollections. You can also check individual documents and press **⌘ Enter** or **Ctrl+Enter** on a checked document. Only highlights matching your filters are included by default.

### Bring answers back to your highlights

1. Choose **Request structured explanations for import** for up to 100 highlights. Preview the text and use **Copy prompt** or **Copy and open** so Yomiiro can match the answers later.
2. Paste the prompt into your chosen assistant. Copy the JSON alone or a single Markdown code block containing it. Leave out any surrounding commentary.
3. Choose **Import AI response** from the copied preview, reader or library, paste the JSON and press **⌘ Enter** or **Ctrl+Enter** to review. Compare each answer with the quote, check the ones you want and choose **Save selected explanations**. You can also press **⌘ Enter** or **Ctrl+Enter** with an answer checkbox focused to save the checked items.

Unknown references block import. Changed, missing and duplicate items are unavailable. This profile remembers the five most recently copied sessions. Use **Add explanation** for older answers or free-form text.

## Keep an explanation and continue later

1. On a saved passage, choose **Add explanation**. Read the quote, paste or write what helped and optionally add what is still unclear. Choose **Save explanation** or press **⌘ Enter** (**Ctrl+Enter** on Windows and Linux). You can keep more than one explanation. Saving leaves your personal notes and review status alone.
2. In the library, use **Filters → Learning → Has remaining questions** or **Has explanations**. Open **Explanations** on a passage to review, edit or delete an answer. Clear the question when you resolve it.
3. Choose **Ask a follow-up**. Edit the question or write a new one. Check **Include this explanation** only if you want to share that answer. Review the exact prompt before copying. You can switch assistants without reopening the old chat.

If a selection changes, earlier explanations remain readable and are marked as belonging to the earlier selection. To avoid losing them, Yomiiro blocks highlighting over the entire passage. Change its tag instead. Deleting the passage also deletes its explanations. Use this version or later to restore encrypted backups containing explanations.

To pick up where you left off, choose **Recent → Open questions**. Use **Resume question** beside the question you want. Review the quote and edit your draft. Expanding **Review saved explanation** only displays it. **Include this explanation** is a separate choice that starts unchecked.

## Reading PDFs

The reader opens in a new tab. **Back to original PDF** returns to the source tab. For a public HTTPS PDF, Yomiiro requests the file again from its original site without cookies or a referrer. Sites requiring a login or redirect may need a saved copy. Files stay local and the reader accepts up to 100 MiB and 1,000 pages.

- To open future PDFs automatically, open **Access settings** on a PDF and enable **Automatically open PDFs** for that site. This grants site access. Automatic requests are limited to foreground PDFs on that HTTPS origin. Disable the setting or revoke site access at any time.
- In desktop Chrome on a touchscreen, tap a PDF word and then a tag. On a web page, select text with the system selection handles and tap a tag.
- Reopening an annotated PDF with identical contents restores your last page and marks, even if you renamed the file.

## Your data

No account, backend, analytics or automatic uploads. Websites can observe selections and visible highlights. Your live library is readable to anyone with sufficient access to the browser profile. Make an encrypted backup before switching profiles or uninstalling. Save the password separately. There is no password reset.

[Privacy](PRIVACY.md) · [Report a security concern](SECURITY.md) · [Apache License 2.0](LICENSE)

[Sponsor the maintainer](https://github.com/sponsors/markjaykun) to support compatibility testing and maintenance. All features are free.

## Contributing

Start with the [local build and tests](CONTRIBUTING.md), read our [community standards](CODE_OF_CONDUCT.md) and use synthetic examples in reports. The packaged extension includes PDF.js and Zod. Its third-party notices and license texts ship alongside the extension files.

## 日本語

読み色は、選んだ文章と疑問を Chrome のプロファイルに保存する拡張機能です。色は選んだ理由を、学習状態は復習の必要性を表します。アカウントの登録は不要で、外部の AI への自動送信もありません。削除や移行の前に暗号化バックアップを作成し、パスワードは別に保管してください。

### AI に質問

ライブラリの「最近の文書」の **AI に質問して学ぶ方法** で手順を確認できます。ライブラリ、読書パネル、PDF リーダーでは、選択済みのハイライトのチェックボックスにフォーカスして **⌘ Enter**（Windows と Linux は **Ctrl+Enter**）を押すと、選択したハイライトについて質問できます。自動でコピーや送信はされません。

読書パネル、PDF リーダー、ライブラリで保存済みのハイライトから **AI に質問** を選びます。複数選択もできます。質問やテンプレート、回答言語を指定し、必要な場合だけ段落、タグの学習指示、個別のメモを追加します。

読書パネルや PDF リーダーでは **直近のハイライトについて質問** で現在の表示に対応する最新の引用を確認できます。**タスクのショートカット** で最大3件を固定し、編集中にボタンまたは **Alt+Shift+1〜3**（Mac は Option+Shift+1〜3）で切り替えます。**固定なし** で解除できます。最近コピーしたテンプレートを3件まで表示することもできます。

**自分で質問を書く** で自由に質問できます。テンプレートを切り替えても、閉じるまで下書きは残ります。**⌘ Enter** でプレビュー、プレビューで **⌘ Shift Enter** を押すとサイトを開かずにコピーできます。Windows と Linux では ⌘ の代わりに Ctrl を使います。質問欄では Enter で改行し、Esc で閉じます。

**書き出す文章を確認** で内容を確認します。**プロンプトをコピー** はコピーのみ、**コピーして開く** はコピー後に選んだサイトを新しいタブで開きます。貼り付けと送信は自分で行います。既定のサイトを解除するには **クリップボードのみ** を選び、**この端末の既定にする** を押します。

ライブラリでコレクション、タグ、文書などを絞り込み、該当するハイライトについて質問できます。コレクションには子コレクションも含まれます。文書一覧では個別または選択した文書の該当ハイライトを対象にできます。文書全体や無関係なメモは対象に含まれません。

最大100件のハイライトでは、プレビュー前に **取り込み用の構造化された解説を要求する** を選べます。「プロンプトをコピー」か「コピーして開く」を使います。回答の JSON だけ、または JSON を含むコードブロック1つをコピーします。コピー後のプレビュー、読書画面、ライブラリの **AI 回答を取り込む** に貼り付け、**⌘ Enter** または **Ctrl+Enter** で引用と回答を確認し、保存する項目だけを選びます。回答のチェックボックスにフォーカスした状態で **⌘ Enter** または **Ctrl+Enter** を押すと選択した項目を保存できます。不明な参照は拒否され、変更・削除された箇所や重複する回答は保存できません。直近5回分の参照対応は端末内に保存され、削除できます。バックアップには含まれません。

### 解説を保存して学習を続ける

ハイライトの **解説を追加** で引用を確認し、解説を貼り付けるか入力します。未解決の質問も残せます。**解説を保存** または **⌘ Enter**（Windows と Linux は **Ctrl+Enter**）で保存します。複数の解説を保存でき、個人メモや学習状態は変わりません。

ライブラリの絞り込みで **学習** から **未解決の質問あり** または **解説あり** を選びます。**解説** を開くと編集・削除できます。解決したら質問欄を空にします。**追加で質問する** で質問を書き換え、必要な場合だけ **この解説を含める** を選びます。コピーする前に内容を確認してください。

選択範囲が変わると、以前の解説には変更前のものと表示されます。解説があるハイライト全体への上書きはできません。色を変えるにはタグを変更します。ハイライトを削除すると解説も削除されます。解説を含む暗号化バックアップはこのバージョン以降で復元してください。

「最近の文書」の **未解決の質問** を開き、該当する質問の **質問を続ける** を選びます。引用を確認し、質問を編集できます。**保存した解説を確認** は表示のみです。解説も共有する場合は **この解説を含める** を選んでください。初期状態ではオフです。

### 試してみる

1. [ビルド手順](CONTRIBUTING.md#local-build)に従い、Chrome の拡張機能画面でデベロッパー モードを有効にして、展開した `build/safety/` を読み込みます。
2. HTTPS のテストページで、そのサイトだけを許可します。文章を選択して「疑問」を付け、メモを書きます。再読み込みして同じ箇所に色が付くか確認します。
3. HTTPS の PDF で「読み色で開き直す」を選ぶと、Cookie や参照元を送らずに元のサイトから再取得します。ログインや転送が必要な場合は「PDF を開く」から保存したファイルを選んでください。位置が合わない場合は「抽出したテキストを読む」で画像と照合してください。
4. ライブラリの「今日の復習」で最大 5 件のハイライトを見直せます。書き出す前に、プレビューに含まれる文章とメモを確認してください。

PDF は 100 MiB、1,000 ページまで対応します。アクセス設定でサイトごとに手前の PDF の自動表示を有効にできます。タッチ対応のパソコンでは PDF の単語、タグの順にタップします。書き込みのある同じ PDF を開くと、前回のページとハイライトが復元されます。

通常の書き出しは平文です。サイトは選択範囲やハイライトを検知できる場合があります。バックアップのパスワードは別に保管してください。リセットはできません。

[変更履歴](CHANGELOG.md) · [プライバシー](PRIVACY.md) · [セキュリティ上の問題の報告](SECURITY.md)
