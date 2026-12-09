// Only inspect sources explicitly attached to the video the user selected.
;(() => {
  const MAX_TIKTOK_PLAYBACK_URLS = 6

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

  function selectedTikTokVideo(selectedUrl) {
    if (
      !['https://www.tiktok.com', 'https://tiktok.com'].includes(
        location.origin
      ) ||
      typeof selectedUrl !== 'string' ||
      (!selectedUrl.startsWith(`blob:${location.origin}/`) &&
        !tiktokCdnVideoUrl(selectedUrl))
    )
      return null
    const id = /^\/@[^/]+\/video\/(\d{10,25})\/?$/.exec(location.pathname)?.[1]
    if (!id) return null
    let selected
    for (const video of document.querySelectorAll('video')) {
      if (!video.isConnected || (video.currentSrc || video.src) !== selectedUrl)
        continue
      const wrapper = video.closest('.tiktok-web-player')
      const playerId = /^xgwrapper-\d+-(\d+)$/.exec(wrapper?.id)?.[1]
      if (playerId !== id) continue
      if (selected || video.mediaKeys) return null
      selected = { video, wrapper, id }
    }
    return selected || null
  }

  function activeTikTokUrls(source, id) {
    const rendition = source?.extra
    if (
      rendition?.id !== id ||
      rendition.format !== 'MP4' ||
      !Array.isArray(rendition.url) ||
      !Array.isArray(source.urls)
    )
      return []
    const mirrors = new Set(
      rendition.url.slice(0, 12).filter(tiktokCdnVideoUrl)
    )
    const configured = source.urls
      .slice(0, 12)
      .map((entry) => entry?.url)
      .filter((url) => mirrors.has(url))
    return configured.length
      ? [...new Set([...configured, ...mirrors])].slice(0, 4)
      : []
  }

  // TikTok can keep a default URL in the React props after it switches to a
  // different rendition. Keep only sources bound to the selected work.
  function tiktokPlaybackUrls(selectedUrl) {
    const selected = selectedTikTokVideo(selectedUrl)
    if (!selected) return []
    const { wrapper, id } = selected
    const fiberKey = Object.keys(wrapper).find((key) =>
      /^__react(?:Fiber|InternalInstance)\$/.test(key)
    )
    let fiber = wrapper[fiberKey]
    let activeUrls = []
    let declaredUrl
    for (let depth = 0; fiber && depth < 8; depth++, fiber = fiber.return) {
      const props = fiber.memoizedProps
      if (props?.id !== id) continue
      if (!activeUrls.length)
        activeUrls = activeTikTokUrls(
          props.player?.player?.__controller?.__source,
          id
        )
      if (!declaredUrl && props.videoSource && tiktokCdnVideoUrl(props.url))
        declaredUrl = props.url
      if (activeUrls.length && declaredUrl) break
    }
    return [...new Set([...activeUrls, declaredUrl, selectedUrl])]
      .filter(tiktokCdnVideoUrl)
      .slice(0, MAX_TIKTOK_PLAYBACK_URLS)
  }

  globalThis.__forgeVideoCandidates = {
    videoCandidates,
    selectedTikTokVideo,
    tiktokPlaybackUrls,
    tiktokCdnVideoUrl,
    MAX_TIKTOK_PLAYBACK_URLS,
  }
})()
