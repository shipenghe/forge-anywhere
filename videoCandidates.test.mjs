import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'

const source = await readFile(
  new URL('./videoCandidates.js', import.meta.url),
  'utf8'
)
function candidates({
  currentSrc = 'blob:https://example.com/video',
  src = null,
  sources = [],
} = {}) {
  const context = {
    URL,
    window: { matchMedia: (query) => ({ matches: query !== 'not-matching' }) },
  }
  vm.runInNewContext(source, context)
  const node = (attrs) => ({ getAttribute: (name) => attrs[name] || null })
  const video = {
    currentSrc,
    src: src || '',
    getAttribute: (name) => (name === 'src' ? src : null),
    ownerDocument: { baseURI: 'https://example.com/page' },
    querySelectorAll: () => sources.map(node),
  }
  return Array.from(context.__forgeVideoCandidates.videoCandidates(video))
}

test('only collects direct sources attached to the selected video', () => {
  assert.deepEqual(
    candidates({
      sources: [
        { src: '/one.mp4', type: 'video/mp4' },
        { src: '/one.mp4', type: 'video/mp4' },
        { src: '/two.webm' },
        { src: '/not-selected.mp4', media: 'not-matching' },
        { src: '/segment.m4s', type: 'video/mp4' },
        { src: '/playlist.m3u8', type: 'application/x-mpegURL' },
        { src: 'blob:https://example.com/another' },
        { src: '/unknown' },
      ],
    }),
    ['https://example.com/one.mp4', 'https://example.com/two.webm']
  )
})

test('does not repeat the current source or guess untyped URLs', () => {
  assert.deepEqual(
    candidates({
      currentSrc: 'https://example.com/video.mp4',
      src: '/video.mp4',
      sources: [{ src: '/unknown' }],
    }),
    []
  )
})

const itemId = '7692356896052825365'
const blobUrl = 'blob:https://www.tiktok.com/selected'
const tiktokVideoUrl = 'https://v16-webapp-prime.us.tiktok.com/video/tos/sample'
const activeVideoUrl = `${tiktokVideoUrl}-active`
const playbackUrl =
  `https://www.tiktok.com/aweme/v1/play/?video_id=${'v1'.repeat(16)}` +
  `&item_id=${itemId}&quality=540p`
const playbackCdnPath = `/${'ab'.repeat(16)}/0123abcd/video/tos/sample`

function tiktokPlayer({
  wrapperId = itemId,
  propsId = wrapperId,
  currentSrc = blobUrl,
  declaredUrl = tiktokVideoUrl,
  videoSource = {},
  urlList,
  mediaKeys = null,
  isConnected = true,
  active,
} = {}) {
  const wrapper = {
    id: `xgwrapper-2-${wrapperId}`,
    __reactFiber$test: {
      return: {
        memoizedProps: {
          id: propsId,
          url: declaredUrl,
          videoSource,
          urlList,
          ...(active && {
            player: { player: { __controller: { __source: active } } },
          }),
        },
      },
    },
  }
  return { currentSrc, mediaKeys, isConnected, closest: () => wrapper }
}

function tiktokFixture({
  origin = 'https://www.tiktok.com',
  routeId = itemId,
  duplicate = false,
  otherPlayers = [],
  ...player
} = {}) {
  const video = tiktokPlayer(player)
  const videos = [...otherPlayers.map(tiktokPlayer), video]
  if (duplicate) videos.push({ ...video })
  const context = {
    URL,
    location: new URL(`${origin}/@creator/video/${routeId}?q=search`),
    document: {
      querySelectorAll: () => videos,
    },
  }
  vm.runInNewContext(source, context)
  return context.__forgeVideoCandidates
}

function tiktokFeedCard({
  index = 4,
  wrapperId = itemId,
  duplicateVideo = false,
  duplicateWrapper = false,
  nestedContainer = false,
  ...options
} = {}) {
  const cardSelector = 'section[id^="media-card-"]'
  const containerSelector = 'div[class*="--DivVideoPlayerContainer"]'
  const card = {
    id: `media-card-${index}`,
    matches: (selector) => selector === cardSelector,
  }
  const video = Object.assign(tiktokPlayer({ wrapperId, ...options }), {
    tagName: 'VIDEO',
    readyState: 4,
    videoWidth: 540,
    videoHeight: 960,
    paused: true,
  })
  const wrapper = video.closest('.tiktok-web-player')
  const videos = duplicateVideo ? [video, { ...video }] : [video]
  const container = {
    parentElement: nestedContainer ? { matches: () => false } : card,
    matches: (selector) => selector === containerSelector,
    querySelectorAll: (selector) => {
      if (selector !== '.tiktok-web-player') return []
      return duplicateWrapper ? [wrapper, { ...wrapper }] : [wrapper]
    },
    isConnected: true,
  }
  wrapper.querySelectorAll = (selector) => (selector === 'video' ? videos : [])
  wrapper.parentElement = container
  wrapper.isConnected = true
  for (const element of videos) {
    element.parentElement = wrapper
    element.closest = (selector) => {
      if (selector === cardSelector) return card
      if (selector === containerSelector) return container
      if (selector === '.tiktok-web-player') return wrapper
      return null
    }
  }
  return { video, videos, wrapper, container }
}

function tiktokFeedFixture(cards, path = '/') {
  const context = {
    URL,
    location: new URL(path, 'https://www.tiktok.com'),
    document: {
      querySelectorAll: (selector) =>
        selector === 'video' ? cards.flatMap(({ videos }) => videos) : [],
    },
  }
  vm.runInNewContext(source, context)
  return context.__forgeVideoCandidates
}

test('reads the full playback URL from the selected TikTok detail player', () => {
  const { tiktokPlaybackUrls, tiktokCdnVideoUrl } = tiktokFixture()
  assert.deepEqual(Array.from(tiktokPlaybackUrls(blobUrl)), [tiktokVideoUrl])
  assert.equal(tiktokCdnVideoUrl(tiktokVideoUrl).href, tiktokVideoUrl)
  for (const source of [
    'https://v16-webapp-prime.us.tiktok.com.example.com/video/tos/sample',
    'https://v16-webapp-prime.us.tiktok.com/api/sample',
    'https://user@v16-webapp-prime.us.tiktok.com/video/tos/sample',
    'http://v16-webapp-prime.us.tiktok.com/video/tos/sample',
  ])
    assert.equal(tiktokCdnVideoUrl(source), null)
})

test('keeps selecting the same TikTok work when its player switches from blob to direct playback', () => {
  const lookup = tiktokFixture({
    active: {
      urls: [{ url: activeVideoUrl }],
      extra: { id: itemId, format: 'MP4', url: [activeVideoUrl, playbackUrl] },
    },
  })
  const { video } = lookup.selectedTikTokVideo(blobUrl)
  const selectedId = lookup.tiktokSelectionId(video)
  assert.equal(selectedId, itemId)
  video.currentSrc = activeVideoUrl

  assert.equal(lookup.selectedTikTokVideo(blobUrl), null)
  assert.equal(lookup.selectedTikTokVideo(blobUrl, selectedId)?.video, video)
  assert.ok(
    lookup.tiktokPlaybackUrls(blobUrl, selectedId).includes(playbackUrl)
  )
  assert.equal(lookup.selectedTikTokVideo(blobUrl, '7751938122345678901'), null)
  video.currentSrc = ''
  assert.equal(lookup.selectedTikTokVideo(blobUrl, selectedId)?.video, video)
  video.currentSrc = 'https://example.com/unrelated.mp4'
  assert.equal(lookup.selectedTikTokVideo(blobUrl, selectedId), null)
})

test('prefers the active MP4 rendition bound to the same TikTok item', () => {
  const active = {
    urls: [{ url: activeVideoUrl }],
    extra: { id: itemId, format: 'MP4', url: [activeVideoUrl] },
  }
  const urls = (options) =>
    Array.from(tiktokFixture({ active: options }).tiktokPlaybackUrls(blobUrl))
  assert.deepEqual(urls(active), [activeVideoUrl, tiktokVideoUrl])
  for (const extra of [
    { ...active.extra, id: '1234567890123456789' },
    { ...active.extra, format: 'DASH' },
    { ...active.extra, url: ['https://example.com/other'] },
  ])
    assert.deepEqual(urls({ ...active, extra }), [tiktokVideoUrl])
})

test('uses verified declared MP4 URLs when the active TikTok rendition is DASH', () => {
  const mirror = `${tiktokVideoUrl}-mirror`
  const routes = [tiktokVideoUrl, mirror, playbackUrl]
  const dashUrl = `${playbackUrl}&quality=source`
  const active = {
    urls: [{ url: dashUrl }],
    extra: { id: itemId, format: 'DASH', codec: 'h265', url: [dashUrl] },
  }
  const videoSource = {
    id: itemId,
    format: 'MP4',
    codecType: 'h264',
    url: routes,
  }
  const result = (overrides = {}) =>
    Array.from(
      tiktokFixture({
        active,
        videoSource,
        urlList: routes,
        ...overrides,
      }).tiktokPlaybackUrls(blobUrl)
    )
  assert.deepEqual(result(), routes)
  assert.deepEqual(result({ urlList: [tiktokVideoUrl, mirror] }), [
    tiktokVideoUrl,
    mirror,
  ])
  assert.deepEqual(
    result({ urlList: [tiktokVideoUrl, `${mirror}-unmatched`, dashUrl] }),
    [tiktokVideoUrl]
  )
  assert.deepEqual(
    result({ videoSource: { ...videoSource, url: [tiktokVideoUrl, mirror] } }),
    [tiktokVideoUrl, mirror]
  )
  const wrongItem = playbackUrl.replace(itemId, '7751938122345678901')
  assert.deepEqual(
    result({
      urlList: [tiktokVideoUrl, wrongItem],
      videoSource: { ...videoSource, url: [tiktokVideoUrl, wrongItem] },
    }),
    [tiktokVideoUrl]
  )
  for (const invalid of [
    { ...videoSource, id: '7751938122345678901' },
    { ...videoSource, format: 'DASH' },
    { ...videoSource, format: 'HLS' },
  ])
    assert.deepEqual(result({ videoSource: invalid }), [])
  assert.deepEqual(result({ videoSource: {} }), [tiktokVideoUrl])
})

test('keeps the declared TikTok MP4 fallback within the budget after active MP4 URLs', () => {
  const mirrors = Array.from({ length: 4 }, (_, i) => `${activeVideoUrl}-${i}`)
  const activePlayback = `${playbackUrl}&quality=720p`
  const active = {
    urls: [...mirrors, activePlayback].map((url) => ({ url })),
    extra: { id: itemId, format: 'MP4', url: [...mirrors, activePlayback] },
  }
  const urlList = [tiktokVideoUrl, `${tiktokVideoUrl}-mirror`, playbackUrl]
  const { tiktokPlaybackUrls, MAX_TIKTOK_PLAYBACK_URLS } = tiktokFixture({
    active,
    videoSource: { id: itemId, format: 'MP4', url: urlList },
    urlList,
  })
  const result = Array.from(tiktokPlaybackUrls(blobUrl))
  assert.equal(result.length, MAX_TIKTOK_PLAYBACK_URLS)
  assert.deepEqual(result, [...mirrors, activePlayback, playbackUrl])
})

test('keeps the active TikTok rendition and its declared mirrors in playback order', () => {
  const anotherId = '7751938122345678901'
  const playing = `${activeVideoUrl}?z=%2b%2F~%20&a=1&a=2`
  const alternate = `${activeVideoUrl}-alternate?token=%2f+%7E`
  const mirror = `${activeVideoUrl}-mirror`
  const reserve = `${activeVideoUrl}-reserve`
  const extraSource = `${activeVideoUrl}-extra`
  const unbound = `${activeVideoUrl}-unbound`
  const active = {
    urls: [playing, playing, unbound, alternate].map((url) => ({ url })),
    extra: {
      id: anotherId,
      format: 'MP4',
      url: [mirror, alternate, playing, mirror, reserve, extraSource],
    },
  }
  const { tiktokPlaybackUrls } = tiktokFixture({
    routeId: anotherId,
    wrapperId: anotherId,
    active,
  })
  assert.deepEqual(Array.from(tiktokPlaybackUrls(blobUrl)), [
    playing,
    alternate,
    mirror,
    reserve,
    tiktokVideoUrl,
  ])
})

test('retains the official TikTok playback route after the player drops it from its configured list', () => {
  const direct = Array.from({ length: 4 }, (_, i) => `${activeVideoUrl}-${i}`)
  const configured = [...direct, playbackUrl]
  const urls = (configured, declared) =>
    Array.from(
      tiktokFixture({
        declaredUrl: playbackUrl,
        active: {
          urls: configured.map((url) => ({ url })),
          extra: { id: itemId, format: 'MP4', url: declared },
        },
      }).tiktokPlaybackUrls(blobUrl)
    )
  assert.deepEqual(urls(configured, configured), configured)
  assert.deepEqual(urls(direct, configured), configured)
  assert.deepEqual(urls(configured, direct), direct)
  assert.deepEqual(urls([`${activeVideoUrl}-unmatched`], configured), [])
  const wrongItem = playbackUrl.replace(itemId, '7751938122345678901')
  assert.deepEqual(urls([wrongItem], [wrongItem]), [])
})

test('accepts only a work-bound playback request and a recognized final CDN path', () => {
  const { tiktokPlaybackRequestUrl, tiktokPlaybackResponseUrl } =
    tiktokFixture()
  assert.equal(tiktokPlaybackRequestUrl(playbackUrl, itemId).href, playbackUrl)
  assert.equal(tiktokPlaybackRequestUrl(playbackUrl).href, playbackUrl)
  for (const invalid of [
    playbackUrl.replace('www.tiktok.com', 'www.tiktok.com.example.org'),
    playbackUrl.replace('/aweme/v1/play/', '/other/'),
    playbackUrl.replace('/aweme/v1/play/', '/aweme/v1/play/extra'),
    `${playbackUrl}&item_id=${itemId}`,
    `${playbackUrl}&video_id=${'a'.repeat(32)}`,
    playbackUrl.replace(itemId, '7751938122345678901'),
    playbackUrl.replace('v1'.repeat(16), 'bad%2Fid'),
  ])
    assert.equal(tiktokPlaybackRequestUrl(invalid, itemId), null)

  for (const host of [
    'v16m-default.tiktokcdn-us.com',
    'v19m-default.tiktokcdn.com',
  ]) {
    const url = `https://${host}${playbackCdnPath}`
    assert.equal(tiktokPlaybackResponseUrl(url).href, url)
    assert.equal(tiktokPlaybackRequestUrl(url), null)
  }
  assert.equal(tiktokPlaybackResponseUrl(tiktokVideoUrl).href, tiktokVideoUrl)
  for (const invalid of [
    playbackUrl,
    `https://v16m-default.tiktokcdn-us.com.example.org${playbackCdnPath}`,
    `https://login.tiktokcdn-us.com${playbackCdnPath}`,
    `https://v16m-default.tiktokcdn-us.com${playbackCdnPath.replace(
      '/video/',
      '/image/'
    )}`,
  ])
    assert.equal(tiktokPlaybackResponseUrl(invalid), null)
})

test('does not admit declared TikTok mirrors without a matching active source', () => {
  const anotherId = '7751938122345678901'
  const mirror = `${activeVideoUrl}-mirror`
  const active = {
    urls: [{ url: activeVideoUrl }],
    extra: { id: anotherId, format: 'MP4', url: [mirror] },
  }
  const base = { routeId: anotherId, wrapperId: anotherId }
  for (const invalidActive of [
    active,
    {
      ...active,
      extra: { ...active.extra, id: itemId, url: [activeVideoUrl, mirror] },
    },
  ]) {
    const { tiktokPlaybackUrls } = tiktokFixture({
      ...base,
      active: invalidActive,
    })
    assert.deepEqual(Array.from(tiktokPlaybackUrls(blobUrl)), [tiktokVideoUrl])
  }
})

test('only matches the connected player belonging to the current TikTok item', () => {
  const anotherId = '7751938122345678901'
  const foreignUrl = `${tiktokVideoUrl}-different-item`
  const { tiktokPlaybackUrls } = tiktokFixture({
    routeId: anotherId,
    wrapperId: anotherId,
    otherPlayers: [
      { declaredUrl: foreignUrl },
      { declaredUrl: foreignUrl, wrapperId: '7782938156789012345' },
      { declaredUrl: foreignUrl, wrapperId: anotherId, isConnected: false },
    ],
  })
  assert.deepEqual(Array.from(tiktokPlaybackUrls(blobUrl)), [tiktokVideoUrl])
})

test('uses a selected TikTok CDN file as a final fallback without duplicating it', () => {
  const direct = `${tiktokVideoUrl}-direct?b=%2f&b=%2F`
  const active = {
    urls: [{ url: activeVideoUrl }],
    extra: { id: itemId, format: 'MP4', url: [activeVideoUrl] },
  }
  const urls = (selected, declaredUrl) =>
    Array.from(
      tiktokFixture({
        currentSrc: selected,
        declaredUrl,
        active,
      }).tiktokPlaybackUrls(selected)
    )
  assert.deepEqual(urls(direct), [activeVideoUrl, tiktokVideoUrl, direct])
  assert.deepEqual(urls(direct, direct), [activeVideoUrl, direct])
  assert.deepEqual(
    urls('https://v16-webapp-prime.us.tiktok.com.example.org/video/tos/direct'),
    []
  )
})

test('does not use a TikTok player bound to another video or protected media', () => {
  for (const options of [
    { propsId: '1234567890123456789' },
    { wrapperId: '1234567890123456789' },
    { routeId: '1234567890123456789' },
    { currentSrc: `${blobUrl}-different` },
    { origin: 'https://tiktok.com.example.com' },
    { videoSource: null },
    { mediaKeys: {} },
    { isConnected: false },
    { duplicate: true },
  ])
    assert.deepEqual(
      Array.from(tiktokFixture(options).tiktokPlaybackUrls(blobUrl)),
      []
    )
})

test('resolves a paused TikTok feed player by its wrapper ID instead of the card index', () => {
  const anotherId = '7751938122345678901'
  const otherCard = tiktokFeedCard({
    index: 3,
    currentSrc: 'blob:https://www.tiktok.com/another',
    declaredUrl: `${tiktokVideoUrl}-another-item`,
  })
  const card = tiktokFeedCard({
    wrapperId: anotherId,
    active: {
      urls: [{ url: activeVideoUrl }],
      extra: { id: anotherId, format: 'MP4', url: [activeVideoUrl] },
    },
  })
  for (const path of ['/', '/foryou']) {
    const { selectedTikTokVideo, tiktokCardVideo, tiktokPlaybackUrls } =
      tiktokFeedFixture([otherCard, card], path)
    const bound = tiktokCardVideo(card.container)
    assert.equal(bound?.video, card.video)
    assert.equal(bound?.wrapper, card.wrapper)
    assert.equal(bound?.id, anotherId)
    assert.equal(selectedTikTokVideo(blobUrl)?.video, card.video)
    assert.deepEqual(Array.from(tiktokPlaybackUrls(blobUrl)), [
      activeVideoUrl,
      tiktokVideoUrl,
    ])
  }
})

test('rejects a TikTok feed source shared across multiple cards', () => {
  const first = tiktokFeedCard({ index: 3 })
  const second = tiktokFeedCard({ wrapperId: '7751938122345678901' })
  const { selectedTikTokVideo, tiktokCardVideo, tiktokPlaybackUrls } =
    tiktokFeedFixture([first, second])
  assert.equal(tiktokCardVideo(first.container)?.video, first.video)
  assert.equal(tiktokCardVideo(second.container)?.video, second.video)
  assert.equal(selectedTikTokVideo(blobUrl), null)
  assert.deepEqual(Array.from(tiktokPlaybackUrls(blobUrl)), [])
})

test('rejects an ambiguous or detached TikTok feed player', () => {
  for (const options of [
    { duplicateVideo: true },
    { duplicateWrapper: true },
    { nestedContainer: true },
    { isConnected: false },
  ]) {
    const card = tiktokFeedCard(options)
    const { selectedTikTokVideo, tiktokCardVideo } = tiktokFeedFixture([card])
    assert.equal(tiktokCardVideo(card.container), null)
    assert.equal(selectedTikTokVideo(blobUrl), null)
  }
})

test('does not read a protected or uninitialized TikTok feed video', () => {
  for (const options of [{ mediaKeys: {} }, { currentSrc: '' }]) {
    const card = tiktokFeedCard(options)
    const { selectedTikTokVideo, tiktokPlaybackUrls } = tiktokFeedFixture([
      card,
    ])
    assert.equal(selectedTikTokVideo(blobUrl), null)
    assert.deepEqual(Array.from(tiktokPlaybackUrls(blobUrl)), [])
  }
})

test('keeps the TikTok player source tied to the exact work on feed and detail pages', () => {
  const anotherId = '7751938122345678901'
  const card = tiktokFeedCard({ propsId: anotherId })
  const feed = tiktokFeedFixture([card])
  const detail = tiktokFeedFixture([card], `/@creator/video/${anotherId}`)
  assert.equal(feed.selectedTikTokVideo(blobUrl)?.video, card.video)
  assert.deepEqual(Array.from(feed.tiktokPlaybackUrls(blobUrl)), [])
  assert.equal(detail.selectedTikTokVideo(blobUrl), null)
})
