# Privacy policy · プライバシーポリシー

This policy covers the Yomiiro Chrome extension. The feasibility lab and development tools are separate. [Report a concern](SECURITY.md).

## What stays in Chrome

Yomiiro stores your library in the extension's local IndexedDB. It requires no account or server and does not use browser sync for reading data. The extension has no analytics, tracking, remote AI calls or automatic uploads. Sites you visit, Chrome itself and other software on your device can make their own requests.

- On a permitted page, the reader examines visible text to locate existing marks. Selecting a tag saves your quote, position and up to 64 Unicode code points of context on each side. For repeated text, a local digest of matching positions can distinguish identical passages. It stores no additional words. Continuous mode can save further selections until you exit. A site can observe your selection and visible marks.
- A document key is derived from the page address, conversation route, local HTML path and visible text or PDF contents. A digest can still identify known material. File paths and PDF files are excluded from the library. The last page of a saved PDF document stays in this profile and is removed when you delete the document. Text you select or type can contain identifying information.
- Your notes, tags, review status, collections and study settings stay in the profile. Saving a title and link or a visible-text snapshot takes a separate action. Paths can be sensitive even after credentials, queries and fragments are removed. A snapshot can include unrelated visible text.

Saved explanations and remaining questions are local records linked to a highlight. Yomiiro stores a digest of the selected passage and position to detect changes. Pasted answers are plain text. They stay separate from notes and are included in encrypted backups. Deleting the highlight removes its explanations and questions.

## Control access

The toolbar uses `activeTab` to inspect the current tab on request, including a local check for PDF content type on web pages, `scripting` for authorized reading and `sidePanel` for the reading panel. No site access is required at installation. A saved HTTPS host grant covers all ports. The broader all-HTTPS option is separate. Embedded reading requires both sites. Local HTML needs a file grant and Chrome's file access switch. Incognito is disabled.

Choose or drop a saved PDF without granting broad file access. **Reopen in Yomiiro** can read a local PDF tab directly only with the file grant and Chrome’s file access switch. The reader uses a one-time handoff between tabs. For an HTTPS PDF, **Reopen in Yomiiro** requests the current document again from its original site. The site can observe this request, including any query in the address. The request omits credentials and referrer and rejects redirects. If blocked, choose a saved copy. Yomiiro does not save local file paths or upload PDFs.

Automatic PDF opening is off by default. Enabling it grants site access and repeats that request for foreground PDFs on the selected HTTPS origin. The setting stays in this profile. Turn it off in Access settings or revoke site access.

Pause, exclude a site or revoke grants from the toolbar. These controls affect page access. They leave saved records intact.

## What can leave your device

Review the exact output before copying or downloading. Markdown, study JSON and AI prompts are readable. For example, a quote-only export of “blue sky” can omit the URL but still disclose the words. Check passage notes and separately selected document notes. Clearing a scope filter can change the selection. Clipboard history, other apps and synced folders may keep copies. You choose whether to share anything with a provider.

**Ask AI** builds the preview locally. **Copy and open** copies the preview, then visits the displayed HTTPS homepage. The website sees a normal browser visit and may recognize your signed-in session. Yomiiro does not include the prompt in the address, fill the chat, submit a message or read a reply. Check the site before pasting. It may see and retain text as soon as you paste. Your clipboard history may also keep a copy.

**Ask a follow-up** puts your saved question into an editable draft. Only **Include this explanation** adds the selected answer to the prompt. Ordinary study exports omit these records, even when you include notes.

When you opt into structured explanations, the prompt includes temporary references and a random session ID. Using **Copy prompt** or **Copy and open** saves a local mapping for the five most recently copied sessions, each with up to 100 highlights. It links these references to highlight IDs and digests of the document and selection. These local identifiers stay out of the prompt. Mappings stay outside backups and study exports. They can outlast a deleted passage until replaced or cleared. Choose **Import AI response → Clear import references** to remove all mappings. This leaves saved explanations intact.

Paste a JSON response manually and review the quote and answer together. Only checked answers are saved when you confirm. The extension checks the references but cannot verify the accuracy of the answers.

**Task shortcuts** stores up to three pinned task IDs in this profile. Recent templates are off by default. If enabled, the list records only the last three distinct template IDs after successful copies. It excludes free-form questions and edits. These preferences stay outside backups and exports. Turn off recent templates to clear the list and choose **Not pinned** for each task to remove its shortcut.

If you save a default assistant, only its site address is stored as a device preference in this Chrome profile. It stays out of study exports and encrypted backups. Save **Clipboard only** as the default to remove it.

Only backups use password encryption. The live library is readable to someone with sufficient profile access. Under **Local recovery**, use a unique password, keep it separately and avoid synced folders. There is no password reset. Uninstalling may erase your library.

Delete a passage or document, or use **Erase local data and settings** to clear the library and revoke grants. Deleting a document removes its associated notes, snapshots and marks. Deletion cannot erase external copies or guarantee removal of disk remnants. Restoring a backup can bring deleted items back.

## 日本語

このポリシーは Chrome 拡張機能「読み色」が対象です。検証用の実験環境や開発ツールは対象外です。[問題の報告方法](SECURITY.md)

### Chrome に保存する情報

ライブラリは拡張機能の IndexedDB に保存します。アカウントやサーバーは不要です。読書データにブラウザーの同期機能は使いません。アクセス解析、追跡、外部 AI の呼び出し、自動送信は行いません。閲覧先のサイトや Chrome、他のアプリは独自に通信する場合があります。

- 許可したページでは、保存済みの箇所を見つけるために表示中の文章を調べます。タグを選ぶと、引用、位置、前後それぞれ最大64コードポイントの文章を保存します。同じ文章が繰り返される場合は、選んだ箇所を区別するため、一致する位置のハッシュ値を端末内に保存することがあります。追加の文章は保存しません。連続モードでは終了するまで次の選択も保存されます。サイト側から選択範囲や表示した印が見える場合があります。
- ページのアドレス、会話のパス、ローカル HTML のファイルパスと表示テキスト、または PDF の内容から識別用のハッシュ値を作ります。既知の資料と照合できる場合があります。ファイルのパスや PDF 本体は保存しませんが、引用や入力した文章自体に個人情報が含まれる場合があります。
- メモ、タグ、学習状態、コレクション、学習設定はプロファイル内に保存します。タイトルとリンク、表示中の本文は個別に保存を選べます。認証情報、クエリ、フラグメントを除いても URL のパスに機密情報が残る場合があります。本文には無関係な文章も含まれます。

解説と未解決の質問はハイライトに紐づけて端末内に保存します。選択範囲の変更を検出するために引用と位置のハッシュ値を保存します。貼り付けた解説はプレーンテキストとしてメモとは別に扱い、暗号化バックアップに含めます。ハイライトを削除すると解説と質問も削除されます。

**追加で質問する** では、保存した質問を編集可能な下書きに入れます。**この解説を含める** を選んだときだけその解説を指示文に追加します。通常の学習用書き出しではメモを選んでも解説や未解決の質問は含みません。

### 権限と共有

インストール時にサイトの許可は不要です。ツールバーの操作時に現在のタブ（ウェブページが PDF かどうかのローカル判定を含む）を確認するための `activeTab`、許可したページで読むための `scripting`、読書パネル用の `sidePanel` を使います。HTTPS の許可は対象ホストの全ポートに適用されます。全 HTTPS サイトの許可は別に選びます。埋め込みには両方のサイトの許可が必要です。ローカル HTML にはファイルの許可と Chrome 側の設定が必要です。保存済み PDF はファイルアクセスの許可なしで選択またはドロップできます。ローカル PDF のタブから「読み色で開き直す」で直接読み込むには、ファイルへのアクセス許可と Chrome の設定の両方が必要です。タブ間の受け渡しは一度限りです。HTTPS の PDF を「読み色で開き直す」と、元のサイトから同じ文書を再取得します。サイトにはクエリを含むリクエストが届きます。認証情報と参照元は送信せず、リダイレクトは拒否します。失敗した場合は保存済みのファイルを選択してください。ファイルパスは保存せず、PDF はアップロードしません。ライブラリに登録された PDF の最終ページはプロファイル内に記録し、文書の削除時に消去します。シークレットモードでは動作しません。PDF の自動表示は初期状態でオフです。有効にするとサイトへのアクセスを許可し、指定した HTTPS オリジンで手前に開いた PDF を再取得します。設定はプロファイルに保存され、アクセス設定で解除できます。

ツールバーから一時停止、サイトの除外、許可の取り消しができます。保存済みの記録は残ります。

コピーやダウンロードの前に出力全体を確認してください。Markdown、学習用 JSON、AI 用の指示文は平文です。URL を省いても引用した文章は相手に伝わります。範囲の変更後は、箇所のメモと個別に選んだ文書メモも確認してください。クリップボード履歴、他のアプリ、同期フォルダーにコピーが残る場合があります。外部サービスに渡すかどうかは利用者が決めます。

**AI に質問** のプレビューは端末内で作成します。**コピーして開く** は文章をコピーし、表示された HTTPS サイトを開きます。サイトには通常のアクセスが伝わり、ログイン中のアカウントが認識される場合があります。読み色は質問を URL に含めず、チャットへの入力・送信や回答の読み取りを行いません。貼り付けた時点でサイトが内容を取得・保存できるため、貼り付け先を確認してください。

構造化回答を選び、「プロンプトをコピー」または「コピーして開く」でコピーすると、直近5回分（各最大100件）の一時参照と端末内のハイライト識別子・文書と選択範囲のハッシュの対応を保存します。プロンプトには識別子として一時参照とランダムなセッション識別子のみを含め、参照対応は書き出しやバックアップに含めません。JSON の回答は手動で貼り付け、確認して保存する項目を選びます。内容の正確さはご自身で確認してください。ハイライトの削除後も参照対応は入れ替わるまで残る場合があります。「AI 回答を取り込む」→「取り込み用参照を削除」で全件削除できます。保存済みの解説は残ります。

**タスクのショートカット** は固定したタスクの識別子を最大3件、このプロファイルに保存します。最近のテンプレートの記録は既定でオフです。有効にするとコピーに成功した直近のテンプレートの識別子だけを重複なしで3件まで記録します。自由入力の質問や編集内容は記録しません。これらの設定はバックアップや書き出しに含めません。記録をオフにすると履歴が消え、各タスクで **固定なし** を選ぶと固定を解除できます。

既定のアシスタントを設定すると、サイトのアドレスだけをこの Chrome プロファイルの端末設定に保存します。学習用の書き出しや暗号化バックアップには含めません。**クリップボードのみ** を既定にすると削除できます。

### バックアップと削除

暗号化するのはバックアップだけです。プロファイルへの十分なアクセス権があればライブラリを読めます。「ローカル復元」で専用のパスワードを設定し、ファイルとは別に保管してください。同期フォルダーは避けてください。パスワードは再発行できません。アンインストールするとデータが消える場合があります。

ハイライトや文書は個別に削除できます。文書を削除すると関連するメモ、本文、ハイライトも消えます。「すべてのデータと設定を消去」でライブラリの消去と許可の取り消しができます。外部のコピーは残り、ディスク上の痕跡の完全な消去は保証できません。復元すると削除した記録が戻る場合があります。
