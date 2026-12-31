# Forge Anywhere · v1.0.54

[English](README.en.md)

把网页上的图片、视频和音频发送到已打开的 Forge 或 Tusi 画布。支持桌面版 Chrome 和 Edge。

**[下载 Forge Anywhere 最新版](https://github.com/shipenghe/forge-anywhere/releases/latest)**

## 安装

1. 打开上面的发布页，在 **Assets** 下下载 `Forge-Anywhere-v*.zip`。**Source code (zip)** 是源码压缩包。
2. 解压安装包，把其中的 `Forge-Anywhere` 文件夹放在打算长期保留的位置。
3. 在浏览器地址栏输入 `chrome://extensions`（Chrome）或 `edge://extensions`（Edge）。开启 **开发者模式**，点击 **加载已解压的扩展程序**，选择直接包含 `manifest.json` 的 `Forge-Anywhere` 文件夹。
4. 打开工具栏的扩展菜单，将 Forge Anywhere 固定到工具栏，方便在画布和素材网页间切换时打开面板。

## 第一次发送素材

1. 登录 Forge 或 Tusi，打开一个工作流画布。在该标签页打开 Forge Anywhere，点击 **设为接收**，然后保持画布标签页打开。
2. 切换到素材网页，在图片、视频或音频播放器上右键，选择对应的 **发送图片到画布**、**发送视频到画布** 或 **发送音频到画布**。网站有自己的右键菜单时，可将鼠标移到右键后出现的 Forge 图标上确认识别类型，再点击发送。也可以在扩展面板点击 **选取素材**，点选网页上的媒体，再点击 **发送到画布**。
3. 浏览器要求站点权限时，按提示授权。如果面板显示 **授权并重试**，从这里授权后继续。媒体可能由独立域名提供，权限提示里的域名可能与当前网页不同。
4. 面板上的 **发送完成** 表示文件已交给画布。点击接收画布旁的 **查看**，确认素材已上传并生成节点。

画布关闭、刷新或切换后，需要重新设为接收。连续导入的图片和视频每 10 个排成一行，从首次导入时的视口中央开始，可能和画布已有节点重叠。要从空白处开始新一组排列，可先平移到空白区域，再重新设置接收画布。

## 媒体支持

| 类型 | 可以发送的内容 |
| --- | --- |
| 图片 | 优先把网页当前画面导出为 PNG。回退到原文件时支持 JPEG、PNG 和静态 WebP。静态 AVIF 可转成 PNG，最大 16 MiB、约 1678 万像素，单边不超过 8192 像素。 |
| 视频 | 优先获取完整视频。支持的非加密分段 MP4 可以发送已准备好的连续片段，面板会标明全片、片段或无声。 |
| 音频 | 支持 MP3、WAV、M4A、AAC、OGG 和 FLAC。在 QQ 音乐网页播放器先播放歌曲，再右键歌曲信息或进度条，也可用 **选取素材** 点选播放栏。试听地址可能只提供试听片段。 |

网页缩略图和预览可能比详情页的清晰度低。需要完整素材时，可打开详情页或播放页后选取。网页背景图、画布绘制内容、部分跨域嵌入播放器和加密内容受浏览器或网站限制。各平台的测试样本及版本记录见 [网页媒体兼容性](COMPATIBILITY.md)。

自动准备视频最多同时处理四个网页，每页缓存上限为 64 MiB。网站访问权限用于识别和准备素材，可在扩展管理页限制访问范围。视频或音频发送后，可在面板中播放最近一次交付的文件。

## 常见问题

- **右键没有入口**。在素材网页打开一次扩展面板，再右键，或直接用 **选取素材**。按 Esc 可退出选取。
- **只选中了视频封面，或视频片段不足**。在播放页先播放一段再选取。**自动准备视频** 默认开启，修改该设置后刷新已打开的素材页。片段在本地准备，点击发送后才交给画布。
- **提示发送完成，但画布上找不到素材**。先查看画布的上传提示和已有节点，再决定是否重试，避免重复导入。
- **想切换语言**。打开面板右上角的设置，可选 **跟随浏览器**、**简体中文**或 **English**。

## 更新

从 v1.0.54 起，插件通过固定的 GitHub 仓库 ID 检查更新。若旧版在发布者改名后无法检查更新，请从上方的下载链接手动更新一次。

从设置页的 **Update** 提示打开发布页，或直接从 GitHub 下载新版安装包。解压后，用新版文件覆盖原 `Forge-Anywhere` 文件夹中的文件，保留原目录和路径。在扩展管理页点击 **重新加载**，刷新素材页并重新设置接收画布。

找不到原安装目录时，可在设置页点击 **查看扩展详情和安装目录**，再从浏览器扩展详情页打开该路径。

## 从源码构建

需要 Node.js 20 或更新版本。在仓库目录运行：

```sh
npm ci
npm test
npm run package
```

`npm run package` 会构建本地化资源和视频组装 bundle，生成 `dist/Forge-Anywhere-v1.0.54.zip`。从源码调试时，运行 `npm run build`，再在扩展管理页加载仓库根目录。常规测试使用已提交的样本，样本生成方式见 [fixtures/README.md](fixtures/README.md)。

## 其他插件

<table>
  <tr>
    <td><a href="https://github.com/shipenghe/douzou#readme"><img src="https://raw.githubusercontent.com/shipenghe/douzou/main/icons/icon128.png" width="56" height="56" alt="兜走 DouZou"></a></td>
    <td><strong><a href="https://github.com/shipenghe/douzou#readme">兜走 DouZou</a></strong><br>把网页图片、视频和音频保存到电脑。</td>
  </tr>
  <tr>
    <td><a href="https://github.com/shipenghe/geshao-collector#readme"><img src="https://raw.githubusercontent.com/shipenghe/geshao-collector/main/icons/icon128.png" width="56" height="56" alt="歌烧素材助手"></a></td>
    <td><strong><a href="https://github.com/shipenghe/geshao-collector#readme">歌烧素材助手</a></strong><br>从音乐网页收集音频与歌词，为制作串烧准备素材。</td>
  </tr>
</table>
