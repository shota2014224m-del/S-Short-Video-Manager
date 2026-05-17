# 仕様書(spec.md)

このドキュメントは `CLAUDE.md` の補足。**機能・データモデル・画面・フロー**の詳細を記述する。
矛盾があった場合は `CLAUDE.md` を優先。

---

## 1. 全体ワークフロー

```
[プロジェクト作成]
   ↓ 目標尺(15/30/60秒)を指定
[台本/歌詞 生成] — Claude API
   ↓ ユーザーがレビュー・編集・確定
[シーン分割] — Claude API
   ↓ ユーザーが並び替え・尺調整・確定
[音楽プロンプト 生成] — Claude API
   ↓ ユーザーがコピー → Sunoで生成 → MP3アップロード(複数版可)
[音楽選定 + 尺確定]
   ↓ 採用版を選び、確定尺に応じてシーン尺を再分配
[画像プロンプト 生成(シーンごと)] — Claude API
   ↓ ユーザーがコピー → Midjourneyで生成 → 画像アップロード
[動画プロンプト 生成(シーンごと)] — Claude API
   ↓ ユーザーがコピー → Runwayで生成 → MP4アップロード
[最終アセンブリ確認]
   ↓ すべての成果物が揃ったかチェック、ダウンロード
[完成]
```

各ステップで人間のレビュー・承認が入る。自動で次に進まない。

---

## 2. データモデル

### Project

| フィールド | 型 | 説明 |
|---|---|---|
| id | uuid | PK |
| title | string | プロジェクト名 |
| sourceIdea | text | 元ネタ(バズった動画のURL・要約等) |
| targetDurationSec | int | 目標尺(15 / 30 / 60) |
| actualDurationSec | int? | 採用音楽の実尺(確定後に入る) |
| status | enum | draft / scripting / scening / music / image / video / done |
| genre | string? | コメディ / ホラー / 感動系 等(タグ用) |
| toneNote | text? | プロジェクト固有のトーン指示メモ |
| createdAt, updatedAt | timestamp | |

### Script

| フィールド | 型 | 説明 |
|---|---|---|
| id | uuid | PK |
| projectId | uuid | FK |
| version | int | バージョン番号 |
| isAdopted | bool | 採用フラグ(プロジェクトに1つだけtrue) |
| body | text | 台本/歌詞本文 |
| isLyrics | bool | 歌詞か台本か |
| promptTemplateIdsUsed | uuid[] | 生成時に参照したお手本ID |
| createdAt | timestamp | |

### Scene

| フィールド | 型 | 説明 |
|---|---|---|
| id | uuid | PK |
| projectId | uuid | FK |
| order | int | 並び順 |
| lyricChunk | text | このシーンに対応する歌詞断片 |
| plannedDurationSec | float | 想定尺(音楽尺確定前) |
| adoptedDurationSec | float? | 確定尺 |
| imagePrompt | text? | 画像生成プロンプト |
| imagePromptTemplateIdsUsed | uuid[] | |
| imageFilePath | string? | 採用画像のローカルパス |
| videoPrompt | text? | 動画生成プロンプト |
| videoPromptTemplateIdsUsed | uuid[] | |
| videoFilePath | string? | 採用動画のローカルパス |
| createdAt, updatedAt | timestamp | |

### MusicAsset

| フィールド | 型 | 説明 |
|---|---|---|
| id | uuid | PK |
| projectId | uuid | FK |
| filePath | string | MP3のローカルパス |
| durationSec | float | 実測尺 |
| isAdopted | bool | 採用フラグ |
| memo | text? | 「サビの入りが良い」等のメモ |
| promptUsed | text? | このバージョン生成時のプロンプト |
| createdAt | timestamp | |

### FinalVideo

| フィールド | 型 | 説明 |
|---|---|---|
| id | uuid | PK |
| projectId | uuid | FK |
| filePath | string | 最終MP4のパス |
| memo | text? | |
| createdAt | timestamp | |

### PromptTemplate(お手本プール、差別化機能)

| フィールド | 型 | 説明 |
|---|---|---|
| id | uuid | PK |
| type | enum | script / image_prompt / video_prompt / music_prompt / character_setting |
| contextInput | text | 何のために作ったか(状況メモ) |
| promptText | text | プロンプト本体 |
| rating | int | 1〜5(プロンプトへの即時評価) |
| resultQuality | int? | 成果物を見た後の評価(フェーズ3で実装) |
| tags | string[] | ジャンル・雰囲気タグ |
| sourceProjectId | uuid? | 生まれたプロジェクトの追跡用 |
| sourceSceneId | uuid? | 生まれたシーンの追跡用 |
| usedCount | int | 採用された回数 |
| createdAt, updatedAt | timestamp | |

---

## 3. 尺の扱い(「尺先決め」方式)

### 基本ロジック

1. プロジェクト作成時に **`targetDurationSec`** を決める(15 / 30 / 60)
2. 歌詞生成・シーン分割・Sunoへのプロンプトは **すべて目標尺を基準** に作る
3. シーン数は目標尺から自動算出(例: 30秒 → 6シーン × 5秒)
4. Sunoで音楽生成 → 採用版の **実尺(actualDurationSec)** が確定
5. 実尺と目標尺の差分を **シーン尺再分配UI** で調整

### 尺ズレ吸収UI

採用音楽選定時、目標30秒 vs 実測32.5秒なら:

- オプション1: 全シーンを等比拡張(各5秒 → 各5.42秒)
- オプション2: 特定シーンに余剰を寄せる(クライマックスシーンを長く等)
- オプション3: 動画側で前後をトリム

→ オプション1をデフォルト、オプション2/3を手動選択可能に

### Sunoへの指示

音楽プロンプト生成時、Claude APIに渡すsystem promptに以下を必ず含める:

```
- 目標尺: ${targetDurationSec}秒
- Sunoの[Duration]設定は ${targetDurationSec}秒を指定すること
- Sunoはおおよその尺で生成するため、誤差は後段で吸収される
```

---

## 4. 画面構成

### 4.1 プロジェクト一覧 (`/`)

- 制作中プロジェクト一覧(カード表示)
- 各カードに: タイトル / 目標尺 / ステータス / 最終更新日 / 進捗バー
- 「新規作成」ボタン

### 4.2 プロジェクト作成 (`/projects/new`)

- フォーム: タイトル / 元ネタ / 目標尺(15/30/60ラジオ) / ジャンル / トーンメモ
- 作成後 → `/projects/[id]/script` に遷移

### 4.3 台本作成 (`/projects/[id]/script`)

- 左: 元ネタ + 「台本生成」「歌詞生成」ボタン
- 右: 生成結果(編集可能)、バージョン履歴
- 各バージョンに「このバージョンを採用」「👍お手本に追加」ボタン

### 4.4 シーン分割 (`/projects/[id]/scenes`)

- 採用台本を表示
- 「自動分割」ボタン → Claude APIで分割案生成
- ドラッグ&ドロップで並び替え可能
- 各シーンの尺をスライダーで調整(合計が目標尺になるよう自動補正)
- 「確定」ボタン → 音楽生成ステップへ

### 4.5 音楽生成 (`/projects/[id]/music`)

- 採用歌詞 + ジャンル + 目標尺を表示
- 「Sunoプロンプト生成」ボタン → Claude APIで音楽プロンプト生成
- 生成プロンプトに「コピー」ボタン
- ユーザーがSunoで生成 → MP3を **ドラッグ&ドロップでアップロード**
- アップロード時にメタデータ(durationSec)自動抽出
- 複数バージョンをカード表示、波形 + 再生 + 「採用」「👍お手本」ボタン
- 採用時に尺ズレ吸収UIが出る(目標30秒 vs 実測Xs)

### 4.6 画像準備 (`/projects/[id]/images`)

- シーン一覧(縦並び)
- 各シーンに:
  - 歌詞断片 + 尺
  - 「画像プロンプト生成」ボタン → Claude API
  - 生成プロンプトに「コピー」ボタン
  - **画像ドロップエリア**(Midjourneyで生成した画像を投下)
  - 複数候補から「採用」を選択
- 全シーンを通して **キャラ設定テンプレ** を毎回プロンプトに差し込む

### 4.7 動画準備 (`/projects/[id]/videos`)

- シーン一覧(縦並び、画像準備済みのみ)
- 各シーンに:
  - 採用画像のプレビュー
  - 「動画プロンプト生成」ボタン → Claude API
  - コピー / 動画ドロップエリア / 採用選択

### 4.8 最終アセンブリ (`/projects/[id]/final`)

- 全シーンの動画ファイル + 音楽ファイルが揃ったかチェックリスト
- 一括ダウンロード(ZIP)
- 最終MP4のアップロード枠

### 4.9 プロンプトテンプレ管理 (`/templates`)

- お手本プール一覧
- type / tagsで絞り込み
- 編集・削除・rating変更可能
- character_setting タイプは特別扱い(プロジェクトに紐付けて自動差し込み)

---

## 5. Claude API 連携の方針

### 共通

- SDK: `@anthropic-ai/sdk`
- モデル: 環境変数で切り替え可能に。デフォルトは `claude-sonnet-4-5`
- system prompt は `lib/prompts/` に **種類ごとにファイル分け**:
  - `script.ts`
  - `scene-split.ts`
  - `image-prompt.ts`
  - `video-prompt.ts`
  - `music-prompt.ts`
- 全ての生成で **streaming** ではなく通常レスポンスでOK(尺が短いため)

### Few-shot Examples の渡し方

各生成時、以下のロジックで過去のPromptTemplateを取得し、user messageに埋め込む:

```
1. type一致のテンプレを取得
2. tagsが指定されていれば、tag一致を優先
3. rating >= 4 のもののみ
4. usedCount + rating の重み付けで上位3〜5件選定
5. Claude APIに以下の形式で渡す:

「以下は過去にうまくいったプロンプトの例です。これらの作風・粒度・
構造を参考に、今回の状況に合わせて新しいプロンプトを作ってください。

【例1】状況: ... / プロンプト: ...
【例2】状況: ... / プロンプト: ...
【例3】状況: ... / プロンプト: ...

今回の状況: ...
今回のプロンプト:」
```

### レスポンス処理

- JSONで返してほしい場合は system promptで明示
- パース失敗時はリトライ(最大2回)
- 失敗したらユーザーにエラー表示、再生成ボタンを出す

---

## 6. ストレージ抽象化

ローカルファイル運用だが、**将来のクラウド移行を想定して抽象化**:

```typescript
// lib/storage/index.ts
interface StorageAdapter {
  save(file: File | Buffer, key: string): Promise<string>; // returns path/URL
  load(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
  getPublicUrl(key: string): string; // ローカルは /storage/... 静的配信
}

// 実装: LocalStorageAdapter
// 将来: SupabaseStorageAdapter, S3StorageAdapter
```

ローカル保存場所:

```
./storage/
  projects/
    {projectId}/
      music/
        {musicAssetId}.mp3
      scenes/
        {sceneId}/
          image.{ext}
          video.mp4
      final/
        {finalVideoId}.mp4
```

Next.jsの静的配信 or 専用ルートで `/storage/...` をブラウザから参照可能に。

### `/api/storage/[...path]` 配信ルート(フェーズ2で実装)

フェーズ2(音楽アップロード)のタイミングで `app/api/storage/[...path]/route.ts` を実装する。
実装時は以下の要件を必ず満たすこと:

1. **認証ガード**: middleware の保護対象に含め、未認証アクセスは 403 を返す
2. **Content-Type**: 拡張子から正しい MIME タイプを返す
   - `.mp4` → `video/mp4`
   - `.mp3` → `audio/mpeg`
   - `.png` → `image/png`
   - `.jpg` / `.jpeg` → `image/jpeg`
   - `.webp` → `image/webp`
3. **Range リクエスト対応**: 動画シーク再生のため 206 Partial Content に対応する
4. **パストラバーサル対策**: `path.resolve` で `STORAGE_BASE_PATH` の絶対パス配下に
   収まっているか検証し、範囲外なら 403 を返す

---

## 7. 開発フェーズ詳細

### フェーズ0: 基盤

- [ ] Next.js 15 セットアップ + TypeScript + Tailwind
- [ ] Supabase プロジェクト作成、接続
- [ ] Supabase Auth(メールログイン + ホワイトリスト)
- [ ] ストレージ抽象化レイヤー(Localアダプタのみ)
- [ ] 基本レイアウト + ナビゲーション

### フェーズ1: コア機能(最初の動く形)

- [ ] Project CRUD
- [ ] 台本/歌詞生成(Claude API)
- [ ] Script CRUD + バージョン管理
- [ ] `lib/prompts/` (system prompts集約)
- [ ] `lib/anthropic/client.ts` (Claude API クライアント)
- [ ] **ここで一度通しで動かす**

### フェーズ2: シーンと音楽

- [ ] シーン分割(Claude API)
- [ ] Scene CRUD + 並び替えUI
- [ ] 音楽プロンプト生成
- [ ] MusicAsset アップロード + 採用
- [ ] 尺ズレ吸収UI
- [ ] `app/api/storage/[...path]/route.ts`(ローカルファイル配信)

### フェーズ3: 画像と動画

- [ ] 画像プロンプト生成
- [ ] 画像アップロード + 採用
- [ ] 動画プロンプト生成
- [ ] 動画アップロード + 採用

### フェーズ4: PromptTemplate 機能

- [ ] PromptTemplate CRUD
- [ ] 👍ボタンでお手本追加(各生成画面に組み込み)
- [ ] few-shot embedding(各生成APIに組み込み)
- [ ] キャラ設定テンプレの自動差し込み

### フェーズ5: 仕上げ

- [ ] 最終アセンブリ画面
- [ ] テンプレ管理画面
- [ ] 統計(usedCount等の可視化)

---

## 8. 用語集

| 用語 | 意味 |
|---|---|
| 目標尺 | プロジェクト作成時に決める尺(15/30/60秒) |
| 実尺 | Sunoで生成された音楽の実測尺 |
| お手本(PromptTemplate) | 過去に良かったプロンプトの蓄積データ |
| few-shot | お手本をプロンプトに埋め込んで参照させる手法 |
| キャラ設定テンプレ | 全画像のトーン・キャラ統一用の固定プロンプト断片 |
| 採用版 | 複数候補から選ばれた1つ(isAdopted = true) |
