-- フェーズ0: 認証ホワイトリストのみ
-- ドメインテーブル(projects / scripts 等)はフェーズ1で追加

-- ホワイトリスト: アクセスを許可するメールアドレス一覧
CREATE TABLE IF NOT EXISTS allowed_emails (
  email TEXT PRIMARY KEY
);

-- 自分のメールアドレスを挿入してください
-- 例: INSERT INTO allowed_emails (email) VALUES ('your@email.com');
INSERT INTO allowed_emails (email) VALUES ('YOUR_EMAIL_HERE');
