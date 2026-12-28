# DIAGONAL 买家秀

逛淘宝时，能不能先看买家秀，再决定点进哪家店？

这是 DIAGONAL 第五期里做的桌面版 Chrome 扩展。点击图标，把淘宝搜索结果里的商品主图换成带图评价里的照片。再点一次，就能切回原图。

**[下载插件 ZIP](https://github.com/xiaocaochi-collab/DIAGONAL-Taobao/archive/refs/heads/main.zip)**　·　[详细使用说明](使用说明.md)　·　[开源项目与模型来源](THIRD_PARTY_NOTICES.md)

## 安装 0.3.8

1. 下载 ZIP，解压到一个可以长期保留的文件夹。两个模型都在包里，无需另装 Python 或配置 API 密钥。
2. 在电脑上的 Chrome 地址栏输入 `chrome://extensions/`，打开「开发者模式」。
3. 点击「加载已解压的扩展程序」，选择能直接看到 `manifest.json` 和 `ai` 文件夹的那一层。
4. 在浏览器的扩展菜单里固定「DIAGONAL 买家秀」。更新时重新加载扩展，刷新原来的搜索页。

## 使用前请读

这是独立开发的扩展，与淘宝没有官方合作关系。点击启动后，扩展会通过当前网页自动请求多件商品的带图评价和图片。请先阅读[淘宝网法律声明中的信息管理与访问规则](https://terms.alicdn.com/legal-agreement/terms/suit_bu1_taobao/suit_bu1_taobao201811121436_80276.html)。**仅在取得平台要求的事先书面许可并完成必要评估后使用自动读取功能。** 下载本项目并不授予访问平台或转载买家图文的权利。

在获准使用的淘宝电脑版搜索结果页点击扩展图标。鼠标停在图片上可以看短评，点击图片右下角的数字可以翻图。遇到登录、验证或限流提示时，扩展会暂停。页面和接口变动也可能导致无法显示。

- **选图**　默认把更像日常随拍的照片排在前面。照片风格无法证明评价真假。
- **短评和提醒**　每件商品只读取一页，最多 20 条带图评价。短评摘自原文。提醒可能来自同款的其他评价，不能代表所有买家。
- **数据处理**　评价和图片来自淘宝及其图片服务。选图、选句在本机运行，无需把照片或评价发给第三方 AI 服务。仓库不附带买家图文或个人登录数据。

## 感谢这些开源项目

| 项目 | 用在了哪里 |
| --- | --- |
| [ShopPrism](https://github.com/monagisa/shop-prism) | 评价读取逻辑在其代码基础上改写 |
| [Microsoft TinyCLIP](https://github.com/microsoft/Cream/tree/main/TinyCLIP) | 在本机比较照片的拍摄风格 |
| [BAAI BGE / FlagEmbedding](https://github.com/FlagOpen/FlagEmbedding) | 从中文原评里选取短句，对问题反馈排序 |
| [Google BERT](https://github.com/google-research/bert) | 中文词表，与 BGE 转换包里的词表一致 |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime/tree/v1.22.0) | 在浏览器内运行两个模型 |

模型转换版本来自 Hugging Face 的 **onnx-community** 和 **Xenova**。具体文件、修改、版权和许可原文见[第三方说明](THIRD_PARTY_NOTICES.md)。第三方许可适用于各自的组件，本仓库自有部分暂未指定统一开源许可。
