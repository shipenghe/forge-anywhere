// Only inspect sources explicitly attached to the video the user selected.
;(() => {
  const MAX_TIKTOK_PLAYBACK_URLS = 6
  const TIKTOK_CARD_PLAYER = 'div[class*="--DivVideoPlayerContainer"]'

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
  function httpsUrl(raw) {
    if (typeof raw !== 'string' || raw.length > 4096) return null
    try {
      const url = new URL(raw)
      if (
        url.protocol === 'https:' &&
        !url.port &&
        !url.username &&
        !url.password
      )
        return url
    } catch {}
    return null
  }

  function isPrimeVideoUrl(url) {
    return (
      /^v\d+-webapp-prime\.[a-z]{2}\.tiktok\.com$/.test(url?.hostname) &&
      url.pathname.startsWith('/video/tos/')
    )
  }

  function tiktokCdnVideoUrl(raw) {
    const url = httpsUrl(raw)
    return isPrimeVideoUrl(url) ? url : null
  }

  function tiktokPlaybackRequestUrl(raw, expectedItemId) {
    const url = httpsUrl(raw)
    if (isPrimeVideoUrl(url)) return url
    if (
      !url ||
      url.hostname !== 'www.tiktok.com' ||
      url.pathname !== '/aweme/v1/play/' ||
      url.hash
    )
      return null
    const [itemId, ...otherItemIds] = url.searchParams.getAll('item_id')
    const [videoId, ...otherVideoIds] = url.searchParams.getAll('video_id')
    if (
      otherItemIds.length ||
      otherVideoIds.length ||
      !/^\d{10,25}$/.test(itemId) ||
      !/^[a-zA-Z0-9_-]{16,64}$/.test(videoId) ||
      (expectedItemId !== undefined && itemId !== expectedItemId)
    )
      return null
    return url
  }

  function tiktokPlaybackResponseUrl(raw) {
    const url = httpsUrl(raw)
    if (isPrimeVideoUrl(url)) return url
    if (
      url &&
      /^v\d+m-default\.tiktokcdn(?:-us)?\.com$/.test(url.hostname) &&
      /^\/[a-f\d]{32}\/[a-f\d]{8}\/video\/tos\/.+/i.test(url.pathname)
    )
      return url
    return null
  }

  function isTikTokPage() {
    return ['https://www.tiktok.com', 'https://tiktok.com'].includes(
      globalThis.location?.origin
    )
  }

  function tiktokPlayerId(wrapper) {
    return /^xgwrapper-\d+-(\d{10,25})$/.exec(wrapper?.id)?.[1]
  }

  function tiktokCardVideo(container) {
    if (
      !isTikTokPage() ||
      !container?.matches(TIKTOK_CARD_PLAYER) ||
      !container.parentElement?.matches('section[id^="media-card-"]')
    )
      return null
    const players = container.querySelectorAll('.tiktok-web-player')
    if (players.length !== 1) return null
    const wrapper = players[0]
    const id = tiktokPlayerId(wrapper)
    const videos = wrapper.querySelectorAll('video')
    if (!id || videos.length !== 1 || !videos[0].isConnected) return null
    return { video: videos[0], wrapper, id }
  }

  function isTikTokVideoSource(url) {
    return (
      typeof url === 'string' &&
      (url.startsWith(`blob:${location.origin}/`) || !!tiktokCdnVideoUrl(url))
    )
  }

  function selectedTikTokVideo(selectedUrl, selectedId) {
    if (!isTikTokPage() || !isTikTokVideoSource(selectedUrl)) return null
    const detailId = /^\/@[^/]+\/video\/(\d{10,25})\/?$/.exec(
      location.pathname
    )?.[1]
    if (!detailId && !/^\/(?:foryou\/?)?$/.test(location.pathname)) return null
    let selected
    for (const video of document.querySelectorAll('video')) {
      const url = video.currentSrc || video.src
      if (!video.isConnected || (url && !isTikTokVideoSource(url))) continue
      if (!selectedId && url !== selectedUrl) continue
      const wrapper = video.closest('.tiktok-web-player')
      const id = tiktokPlayerId(wrapper)
      if (
        !id ||
        (selectedId && id !== selectedId) ||
        (detailId && id !== detailId)
      )
        continue
      if (
        !detailId &&
        tiktokCardVideo(video.closest(TIKTOK_CARD_PLAYER))?.video !== video
      )
        continue
      if (selected || video.mediaKeys) return null
      selected = { video, wrapper, id }
    }
    return selected || null
  }

  function tiktokSelectionId(video) {
    const selected = selectedTikTokVideo(video.currentSrc || video.src)
    return selected?.video === video ? selected.id : undefined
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
      rendition.url
        .slice(0, 12)
        .filter((url) => tiktokPlaybackRequestUrl(url, id))
    )
    const configured = source.urls
      .slice(0, 12)
      .map((entry) => entry?.url)
      .filter((url) => mirrors.has(url))
    if (!configured.length) return []
    const directMirrors = [...mirrors].filter(tiktokCdnVideoUrl)
    const urls = [...new Set([...configured, ...directMirrors])].slice(0, 4)
    const playback = [...mirrors].find((url) => !tiktokCdnVideoUrl(url))
    // A matched configured source establishes the active rendition. The player
    // can drop its fallback route from that list after cycling through it.
    if (playback && !urls.includes(playback)) urls.push(playback)
    return urls
  }

  function declaredTikTokUrls(source, urlList, id) {
    if (
      source.id !== id ||
      source.format !== 'MP4' ||
      !Array.isArray(source.url) ||
      !Array.isArray(urlList)
    )
      return []
    const urls = new Set(source.url.slice(0, 12))
    return urlList
      .slice(0, 12)
      .filter((url) => urls.has(url) && tiktokPlaybackRequestUrl(url, id))
  }

  // TikTok can keep a default URL in the React props after it switches to a
  // different rendition. Keep only sources bound to the selected work.
  function tiktokPlaybackUrls(selectedUrl, selectedId) {
    const selected = selectedTikTokVideo(selectedUrl, selectedId)
    if (!selected) return []
    const { wrapper, id } = selected
    const fiberKey = Object.keys(wrapper).find((key) =>
      /^__react(?:Fiber|InternalInstance)\$/.test(key)
    )
    let fiber = wrapper[fiberKey]
    let activeUrls = []
    let declaredUrl
    let declaredUrls = []
    for (let depth = 0; fiber && depth < 8; depth++, fiber = fiber.return) {
      const props = fiber.memoizedProps
      if (props?.id !== id) continue
      if (!activeUrls.length)
        activeUrls = activeTikTokUrls(
          props.player?.player?.__controller?.__source,
          id
        )
      const source = props.videoSource
      if (
        source &&
        (source.id == null || source.id === id) &&
        (source.format == null || source.format === 'MP4')
      ) {
        if (!declaredUrl && tiktokCdnVideoUrl(props.url))
          declaredUrl = props.url
        if (!declaredUrls.length)
          declaredUrls = declaredTikTokUrls(source, props.urlList, id)
      }
      if (activeUrls.length && declaredUrl && declaredUrls.length) break
    }
    const currentUrl = selected.video.currentSrc || selected.video.src
    const candidates = [
      ...new Set([...activeUrls, declaredUrl, ...declaredUrls, currentUrl]),
    ].filter((url) => tiktokPlaybackRequestUrl(url, id))
    const result = candidates.slice(0, MAX_TIKTOK_PLAYBACK_URLS)
    const fallback = declaredUrls.find((url) => !tiktokCdnVideoUrl(url))
    // Reserve room for the verified MP4 fallback when the active rendition
    // contributes enough mirrors to fill the candidate budget.
    if (fallback && !result.includes(fallback))
      result[MAX_TIKTOK_PLAYBACK_URLS - 1] = fallback
    return result
  }

  globalThis.__forgeVideoCandidates = {
    videoCandidates,
    tiktokCardVideo,
    selectedTikTokVideo,
    tiktokSelectionId,
    tiktokPlaybackUrls,
    tiktokCdnVideoUrl,
    tiktokPlaybackRequestUrl,
    tiktokPlaybackResponseUrl,
    MAX_TIKTOK_PLAYBACK_URLS,
  }
})()
