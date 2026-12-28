# DIAGONAL 买家秀 0.3.8 所用的第三方组件

感谢以下项目的作者和维护者。随包保留各项目的许可原文和版权声明。复制或分发时请一并保留，并遵守各组件适用的条款。

## 1. ShopPrism · 评价读取

[monagisa/shop-prism](https://github.com/monagisa/shop-prism) 的 [source/core/rate.js](https://github.com/monagisa/shop-prism/blob/main/source/core/rate.js) 是本扩展 [probe.js](probe.js) 的改写基础。扩展针对搜索页的商品、图片和原评匹配做了调整。

Copyright (c) 2026 ShopPrism · [MIT 原文](LICENSE-ShopPrism.txt) · [上游许可](https://github.com/monagisa/shop-prism/blob/main/LICENSE)

## 2. TinyCLIP · 照片排序

- [Microsoft Cream / TinyCLIP](https://github.com/microsoft/Cream/tree/main/TinyCLIP) · [wkcn 原模型](https://huggingface.co/wkcn/TinyCLIP-ViT-8M-16-Text-3M-YFCC15M) · [onnx-community 的 ONNX 转换版本](https://huggingface.co/onnx-community/TinyCLIP-ViT-8M-16-Text-3M-YFCC15M-ONNX/tree/9463a9c508a344c837ffefe9d724f3827bf2dc79/onnx)
- 从量化模型中提取输出 `image_embeds` 所需的计算图，生成 `ai/vision.onnx`。用同一模型的文本编码器计算两组固定描述的方向向量，保存在 `ai/style.json`。
- 原始量化文件 SHA-256 为 `10921310ddef06557ec1598d1260470a0a4db53f70ffe0deb60b946dcad6d27a`。裁剪后的视觉模型摘要见[随包校验表](SHA256SUMS.txt)。
- Copyright (c) Microsoft Corporation. · [MIT 及上游附注全文](ai/LICENSE-TinyCLIP.txt) · [上游许可](https://github.com/microsoft/Cream/blob/main/TinyCLIP/LICENSE)。附注涉及 CLIP、CoFi、OpenCLIP 和 PyTorch，保留附注不表示打包了这些项目的完整代码。

## 3. 中文 BGE · 原评选句与反馈排序

- [FlagOpen/FlagEmbedding](https://github.com/FlagOpen/FlagEmbedding) · [BAAI/bge-small-zh-v1.5 原模型](https://huggingface.co/BAAI/bge-small-zh-v1.5) · [Xenova 转换版本](https://huggingface.co/Xenova/bge-small-zh-v1.5/tree/75c43b069aac4d136ba6bc1122f995fedcfd2781)
- `ai/zh.onnx` 对应转换版的 `onnx/model_quantized.onnx`，仅更名。SHA-256 为 `15b717c382bcb518ba457b93ea6850ede7f4f1cd8937454aa06972366cd19bcc`。
- 原模型卡标注 MIT。FlagEmbedding 版权为 Copyright (c) 2022 staoxiao · [许可原文](ai/LICENSE-BGE.txt) · [上游许可](https://github.com/FlagOpen/FlagEmbedding/blob/master/LICENSE)。[转换说明](https://huggingface.co/Xenova/bge-small-zh-v1.5) 标注了基础模型，所用转换版本未见单列的许可文件。这里分别记录两者的来源。

## 4. 中文词表

`ai/vocab.txt` 来自 [Xenova BGE 转换包](https://huggingface.co/Xenova/bge-small-zh-v1.5/blob/75c43b069aac4d136ba6bc1122f995fedcfd2781/vocab.txt)，与 [Google BERT 中文词表](https://huggingface.co/google-bert/bert-base-chinese/blob/main/vocab.txt) 逐字节相同，未修改。随附 [Apache License 2.0](ai/LICENSE-BERT.txt) · [Google BERT](https://github.com/google-research/bert) · [模型卡](https://huggingface.co/google-bert/bert-base-chinese)。本扩展未打包完整的 Google BERT 模型。

## 5. ONNX Runtime Web 1.22.0 · 浏览器本地推理

[Microsoft ONNX Runtime](https://github.com/microsoft/onnxruntime/tree/v1.22.0) · [onnxruntime-web 1.22.0](https://www.npmjs.com/package/onnxruntime-web/v/1.22.0)

以下三个文件与该版本 npm 包中的 dist 文件一致。

- `ai/ort.wasm.min.mjs`
- `ai/ort-wasm-simd-threaded.mjs`
- `ai/ort-wasm-simd-threaded.wasm`

Copyright (c) Microsoft Corporation · [MIT 原文](ai/LICENSE-ONNX.txt) · [上游许可](https://github.com/microsoft/onnxruntime/blob/v1.22.0/LICENSE) · [微软第三方软件完整声明](ai/ThirdPartyNotices.txt)

## 平台与内容

上述许可与淘宝平台访问权限、商标、商家图片和买家评价的使用权限分开。请遵守[淘宝网法律声明](https://terms.alicdn.com/legal-agreement/terms/suit_bu1_taobao/suit_bu1_taobao201811121436_80276.html)，并在使用或转载相关内容前取得所需许可。
