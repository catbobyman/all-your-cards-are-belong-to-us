# 小模型认牌试验（第五轮，只在电脑上）

- `models/`：两个现成的 YOLO，2026-12-25 从 Hugging Face 下载，校验值与页面一致。
  - `yolo11n-shrimantasatpati.pt`（shrimantasatpati/yolov11_playing_cards_detection，5.5 MB）
  - `yolov8n-mustafakemal0146.pt`（mustafakemal0146/playing-cards-yolov8，6.3 MB）
  - 页面标 MIT，但文件里写着 AGPL-3.0（Ultralytics）。只作试验，不进产品。
- `safe_pt.py`、`export.py`：只解析权重，不执行模型文件里的代码。
- `yolo.c`：自写的推理程序，没有用官方 ultralytics 对过数。
- `det/`：72 张照片的原始检测结果；`jobs.txt`：当时跑的命令；`评分.txt`：评分输出。

重算评分：`node ai-eval/small-model/score.mjs`

重新识别（照片先用 `sips -s format bmp` 转成 BMP）：

    clang -O3 -ffast-math -DACCELERATE_NEW_LAPACK -o yolo yolo.c -framework Accelerate
    python3 -I export.py models/yolov8n-mustafakemal0146.pt y8.prog y8.bin "$PWD"
    ./yolo y8.prog y8.bin <输入边长> <最低把握> <方向0-3> <裁切x y 宽 高> 照片.bmp
