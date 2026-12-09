// Only inspect sources explicitly attached to the video the user selected.
;(() => {
  function videoCandidates(video) {
    const result = []
    const seen = new Set([video.currentSrc || video.src])
    const add = (raw, declaredType) => {
      if (!raw || typeof raw !== 'string') return
      let url
      try {
        url = new URL(raw, video.ownerDocument.baseURI)
      } catch {
        return
      }
      if (!['http:', 'https:'].includes(url.protocol) || seen.has(url.href))
        return
      const type = (declaredType || '').split(';')[0].trim().toLowerCase()
      const supported = ['video/mp4', 'video/webm', 'video/quicktime']
      if (type && !supported.includes(type)) return
      if (!type && !/\.(mp4|webm|mov)$/i.test(url.pathname)) return
      if (/\.(m4s|m3u8|mpd|ts)$/i.test(url.pathname)) return
      seen.add(url.href)
      result.push(url.href)
    }
    add(video.getAttribute('src'), '')
    for (const source of video.querySelectorAll('source[src]')) {
      if (source.getAttribute('media')) {
        try {
          if (!window.matchMedia(source.getAttribute('media')).matches) continue
        } catch {
          continue
        }
      }
      add(source.getAttribute('src'), source.getAttribute('type'))
      if (result.length >= 5) break
    }
    return result
  }
  function tiktokCdnVideoUrl(raw) {
    if (typeof raw !== 'string' || raw.length > 4096) return null
    try {
      const url = new URL(raw)
      if (
        url.protocol === 'https:' &&
        /^v\d+-webapp-prime\.[a-z]{2}\.tiktok\.com$/.test(url.hostname) &&
        url.pathname.startsWith('/video/tos/') &&
        !url.port &&
        !url.username &&
        !url.password
      )
        return url
    } catch {}
    return null
  }

  // Serialized by chrome.scripting and executed in the selected document.
  // Prefer the selected player's active rendition. TikTok can retain a
  // different default URL in the React props after it starts playback.
  function tiktokPlaybackUrls(blobUrl) {
    if (
      !['https://www.tiktok.com', 'https://tiktok.com'].includes(
        location.origin
      ) ||
      typeof blobUrl !== 'string' ||
      !blobUrl.startsWith(`blob:${location.origin}/`)
    )
      return []
    const id = /^\/@[^/]+\/video\/(\d{10,25})\/?$/.exec(location.pathname)?.[1]
    if (!id) return []
    const matches = [...document.querySelectorAll('video')].filter(
      (video) => (video.currentSrc || video.src) === blobUrl
    )
    if (matches.length !== 1 || matches[0].mediaKeys) return []
    const wrapper = matches[0].closest('.tiktok-web-player')
    const playerId = /^xgwrapper-\d+-(\d+)$/.exec(wrapper?.id)?.[1]
    if (playerId !== id) return []
    const fiberKey = Object.keys(wrapper).find((key) =>
      /^__react(?:Fiber|InternalInstance)\$/.test(key)
    )
    let fiber = wrapper[fiberKey]
    let activeUrl
    let declaredUrl
    const playableUrl = (url) => typeof url === 'string' && url.length <= 4096
    for (let depth = 0; fiber && depth < 8; depth++, fiber = fiber.return) {
      const props = fiber.memoizedProps
      if (props?.id !== id) continue
      const source = props.player?.player?.__controller?.__source
      const url = source?.urls?.[0]?.url
      if (
        !activeUrl &&
        source?.extra?.id === id &&
        source.extra.format === 'MP4' &&
        playableUrl(url) &&
        Array.isArray(source.extra.url) &&
        source.extra.url.slice(0, 4).includes(url)
      )
        activeUrl = url
      if (!declaredUrl && props.videoSource && playableUrl(props.url))
        declaredUrl = props.url
      if (activeUrl && declaredUrl) break
    }
    return [...new Set([activeUrl, declaredUrl].filter(Boolean))]
  }

  globalThis.__forgeVideoCandidates = {
    videoCandidates,
    tiktokPlaybackUrls,
    tiktokCdnVideoUrl,
  }
})()
