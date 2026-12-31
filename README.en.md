# Forge Anywhere · v1.0.54

[简体中文](README.md)

Send images, videos, and audio from webpages to an open Forge or Tusi canvas. Forge Anywhere works with desktop Chrome and Edge.

**[Download the latest Forge Anywhere release](https://github.com/shipenghe/forge-anywhere/releases/latest)**

## Install

1. Open the release page above and download `Forge-Anywhere-v*.zip` under **Assets**. **Source code (zip)** is the source archive.
2. Extract the ZIP and put the `Forge-Anywhere` folder somewhere you intend to keep it.
3. Enter `chrome://extensions` in Chrome or `edge://extensions` in Edge. Enable **Developer mode**, choose **Load unpacked**, and select the `Forge-Anywhere` folder that directly contains `manifest.json`.
4. Open the browser's Extensions menu and pin Forge Anywhere to the toolbar so the panel is easy to open from your canvas or a media page.

## Send your first item

1. Sign in to Forge or Tusi and open a workflow canvas. Open Forge Anywhere on that tab and click **Set destination**. Keep the canvas tab open.
2. Switch to a webpage with media. Right-click an image, video, or audio player and choose **Send image to canvas**, **Send video to canvas**, or **Send audio to canvas**. If the site has its own context menu, hover over the Forge icon that appears after you right-click to confirm the detected type, then click to send. You can also open the extension panel, click **Choose media**, select an item on the page, and click **Send to canvas**.
3. Grant site access if prompted. If the panel shows **Allow and retry**, use that button to continue. Media can be hosted on a different domain from the page you are visiting.
4. **Sent** means the extension has handed the file to the canvas. Click **Open** beside the destination to confirm that the canvas uploaded the file and created a node.

Set the destination again after closing, refreshing, or switching the canvas. Consecutive image and video imports fill rows of 10, starting in the center of the viewport at the first import. Imported items may overlap existing nodes. To start a new group in an empty area, pan there before setting the destination again.

## Supported media

| Type | What you can send |
| --- | --- |
| Images | The displayed image is exported as PNG when readable. Direct files can be JPEG, PNG, or static WebP. Static AVIF can be converted to PNG up to 16 MiB, 16,777,216 pixels, and 8192 pixels per side. |
| Video | The extension tries to obtain the full video first. For supported unencrypted segmented MP4, it can send a prepared continuous clip. The panel indicates a full video, a clip, or missing audio where applicable. |
| Audio | MP3, WAV, M4A, AAC, OGG, and FLAC. In the QQ Music web player, start playback and right-click the track information or progress bar, or use **Choose media** and click the playback bar. Trial sources may only provide a preview clip. |

Thumbnails and previews can be lower quality than the media on its own page. For the full item, try selecting it on the detail or playback page. Browser and site restrictions limit access to standalone CSS backgrounds, canvas drawings, some cross-origin embedded players, and encrypted media. The [site compatibility report in Chinese](COMPATIBILITY.md) lists samples and the versions tested.

Automatic video preparation covers up to four pages at once, with a 64 MiB buffer per page. Site access lets the extension detect and prepare media. You can restrict access on the browser’s extensions page. After sending video or audio, you can play the most recently sent file in the panel.

## Troubleshooting

- **The right-click action is missing**. Open the extension once on the media page and try again, or use **Choose media**. Press Esc to exit selection.
- **Only the video cover was selected, or a clip is too short**. Let the video play on its playback page before selecting it. **Auto-prepare video** is on by default. Refresh open media pages after changing the setting. Preparation happens locally, and files are handed to the canvas when you send them.
- **The panel shows Sent, but the item is missing**. Check the canvas for upload feedback and existing nodes before retrying to avoid duplicates.
- **Change the language**. Open Settings from the panel and select **Follow browser**, **简体中文**, or **English**.

## Update

Starting with v1.0.54, the extension checks for updates using the GitHub repository ID. If an older version stops finding updates after the publisher changes their username, use the download link above to update manually once.

Open the release from the **Update** badge in Settings, or download the latest ZIP from GitHub. Extract it and replace the files inside your existing `Forge-Anywhere` folder at the same path. On the browser's extensions page, click **Reload**. Refresh your media pages and set the destination again.

To locate the current folder, use **View extension details and installation folder** in Settings, then open the path shown on the browser's extension details page.

## Build from source

With Node.js 20 or later, run the following from the repository:

```sh
npm ci
npm test
npm run package
```

`npm run package` builds the language catalogs and video remux bundle and creates `dist/Forge-Anywhere-v1.0.54.zip`. To debug from source, run `npm run build` and load the repository root on the browser's extensions page. Tests use the committed fixture. See [fixtures/README.md](fixtures/README.md) for fixture generation.

## More extensions

<table>
  <tr>
    <td><a href="https://github.com/shipenghe/douzou/blob/main/README.en.md"><img src="https://raw.githubusercontent.com/shipenghe/douzou/main/icons/icon128.png" width="56" height="56" alt="DouZou"></a></td>
    <td><strong><a href="https://github.com/shipenghe/douzou/blob/main/README.en.md">DouZou</a></strong><br>Save images, videos, and audio from webpages to your computer.</td>
  </tr>
  <tr>
    <td><a href="https://github.com/shipenghe/geshao-collector/blob/main/README.en.md"><img src="https://raw.githubusercontent.com/shipenghe/geshao-collector/main/icons/icon128.png" width="56" height="56" alt="Geshao Collector"></a></td>
    <td><strong><a href="https://github.com/shipenghe/geshao-collector/blob/main/README.en.md">Geshao Collector</a></strong><br>Collect audio and lyrics from music websites for your medleys.</td>
  </tr>
</table>
