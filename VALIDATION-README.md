# HuBERT検証版（公開前）

正式版とは別のリポジトリとして公開するためのローカル準備物。録音・音響分析・教材は元のアプリから複製し、保存先を `hatsuon-audio-c6-test-v1` と検証版専用localStorageキーに変更した。正式版の保存データは読み込まない。

HuBERTは録音後に「音素を確認」を押した場合だけ読み込む。音声はIndexedDBからWorkerへ端末内で渡し、外部へ送信しない。音素列・子音・母音・各音素の上位3候補を表示する。値は発音の正解率ではない。空出力は認識不能として扱う。

モデル：`air-air/japanese-hubert-base-phoneme-ctc-v4-ONNX` の `model_q4.onnx`。公開時には `models/.../onnx/model_q4.onnx` を明示的に追加する。現在は `.gitignore` 対象で、公開もGitコミットもしていない。出典・ライセンス本文は `licenses/`。Transformers.js 4.3.2、ONNX Runtime Web 1.31.0-dev.20260914-8d85527a0 のライセンスも同梱。

検証音声、本人の音声、C1～C4の結果JSON、証明書、アクセス鍵は公開対象にしない。検証版のService Workerはモデル/WASMを初回使用時にキャッシュする。iPhone Safari・PWA・オフラインの実機動作は公開後に確認する。
