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

function tiktokFixture({
  origin = 'https://www.tiktok.com',
  routeId = itemId,
  wrapperId = itemId,
  propsId = itemId,
  currentSrc = blobUrl,
  videoSource = {},
  mediaKeys = null,
  duplicate = false,
  active,
} = {}) {
  const wrapper = {
    id: `xgwrapper-2-${wrapperId}`,
    __reactFiber$test: {
      return: {
        memoizedProps: {
          id: propsId,
          url: tiktokVideoUrl,
          videoSource,
          ...(active && {
            player: { player: { __controller: { __source: active } } },
          }),
        },
      },
    },
  }
  const video = { currentSrc, mediaKeys, closest: () => wrapper }
  const context = {
    URL,
    location: new URL(`${origin}/@creator/video/${routeId}?q=search`),
    document: {
      querySelectorAll: () => (duplicate ? [video, video] : [video]),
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

test('does not use a TikTok player bound to another video or protected media', () => {
  for (const options of [
    { propsId: '1234567890123456789' },
    { wrapperId: '1234567890123456789' },
    { routeId: '1234567890123456789' },
    { currentSrc: `${blobUrl}-different` },
    { origin: 'https://tiktok.com.example.com' },
    { videoSource: null },
    { mediaKeys: {} },
    { duplicate: true },
  ])
    assert.deepEqual(
      Array.from(tiktokFixture(options).tiktokPlaybackUrls(blobUrl)),
      []
    )
})
