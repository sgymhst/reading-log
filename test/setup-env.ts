// 各テストファイルの前に実行する。アプリのコードが DATABASE_URL を読んでも、テスト用の DB につながるようにする
import { requireTestDatabaseUrl } from "./test-database-url";

process.env.DATABASE_URL = requireTestDatabaseUrl(process.env.TEST_DATABASE_URL);
