// Shared file checks for media read in the service worker or source page.
;(() => {
  const MAX_TRANSFER_SIZE = 200 * 1024 * 1024

  async function boundedBlob(response, mediaKind, convertAvif = false) {
    const declared = Number(response.headers.get('content-length'))
    if (declared > MAX_TRANSFER_SIZE) throw new Error('媒体文件过大，无法导入')
    if (!response.body) throw new Error('无法读取媒体数据')
    const reader = response.body.getReader()
    const chunks = []
    let total = 0
    let maxSize = MAX_TRANSFER_SIZE
    const header = new Uint8Array(32)
    let headerSize = 0
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        total += value.byteLength
        if (total > maxSize) {
          await reader.cancel()
          throw new Error('媒体文件过大，无法导入')
        }
        if (mediaKind === 'image' && headerSize < header.length) {
          const part = value.subarray(0, header.length - headerSize)
          header.set(part, headerSize)
          headerSize += part.length
          if (headerSize === header.length) {
            const image = globalThis.__forgeImagePreflight
            const format = image.formatOf(header)
            if (
              format === 'avif' &&
              convertAvif &&
              response.status !== 206 &&
              !response.headers.has('content-range') &&
              image.avifConversionAvailable()
            ) {
              maxSize = image.MAX_AVIF_BYTES
              if (declared > maxSize || total > maxSize) {
                await reader.cancel().catch(() => {})
                throw new Error('媒体文件过大，无法导入')
              }
            } else if (!['jpeg', 'png', 'webp'].includes(format)) {
              await reader.cancel().catch(() => {})
              await image.validate(new Blob([header]))
            }
          }
        }
        chunks.push(value)
      }
    } finally {
      reader.releaseLock()
    }
    return new Blob(chunks, {
      type: response.headers.get('content-type')?.split(';')[0] || '',
    })
  }
  async function completeMp4(blob, expectedDuration) {
    let offset = 0
    let moov = false
    let mdat = false
    while (offset < blob.size) {
      const bytes = new Uint8Array(
        await blob.slice(offset, offset + 16).arrayBuffer()
      )
      if (bytes.length < 8) return false
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
      let size = view.getUint32(0)
      const type = String.fromCharCode(...bytes.slice(4, 8))
      if (type === 'moof') {
        // An initialization segment alone cannot prove a fragmented file is
        // complete. Compare its full duration with the selected player.
        return !!(await globalThis.__forgeMseRemux?.matchesFragmentedVideoDuration?.(
          blob,
          expectedDuration
        ))
      }
      let header = 8
      if (size === 1) {
        if (bytes.length < 16) return false
        size = view.getUint32(8) * 0x100000000 + view.getUint32(12)
        header = 16
      } else if (size === 0) size = blob.size - offset
      if (
        !Number.isSafeInteger(size) ||
        size < header ||
        size > blob.size - offset
      )
        return false
      if (type === 'moov') moov = true
      if (type === 'mdat' && size > header) mdat = true
      offset += size
    }
    return moov && mdat
  }
  async function ebmlElement(blob, offset, end) {
    const data = new Uint8Array(
      await blob.slice(offset, Math.min(offset + 12, end)).arrayBuffer()
    )
    if (data.length < 2) return null
    const width = (byte) => {
      for (let i = 1; i <= 8; i++) if (byte & (0x80 >> (i - 1))) return i
      return 0
    }
    const idWidth = width(data[0])
    if (!idWidth || idWidth > 4 || data.length <= idWidth) return null
    const sizeWidth = width(data[idWidth])
    if (!sizeWidth || data.length < idWidth + sizeWidth) return null
    let id = 0
    for (let i = 0; i < idWidth; i++) id = id * 256 + data[i]
    let size = data[idWidth] & (0xff >> sizeWidth)
    let unknown = size === 0xff >> sizeWidth
    for (let i = 1; i < sizeWidth; i++) {
      size = size * 256 + data[idWidth + i]
      unknown = unknown && data[idWidth + i] === 0xff
    }
    const start = offset + idWidth + sizeWidth
    if (unknown || !Number.isSafeInteger(size) || start + size > end) return null
    return { id, start, end: start + size }
  }
  async function completeWebm(blob) {
    const header = await ebmlElement(blob, 0, blob.size)
    if (!header || header.id !== 0x1a45dfa3) return false
    const segment = await ebmlElement(blob, header.end, blob.size)
    if (!segment || segment.id !== 0x18538067 || segment.end !== blob.size)
      return false
    let offset = segment.start
    let tracks = false
    let cluster = false
    while (offset < segment.end) {
      const element = await ebmlElement(blob, offset, segment.end)
      if (!element) return false
      if (element.id === 0x1654ae6b && element.end > element.start) tracks = true
      if (element.id === 0x1f43b675 && element.end > element.start) cluster = true
      offset = element.end
    }
    return tracks && cluster
  }
  async function checkedVideoResponse(response, expectedDuration) {
    if (!response.ok) throw new Error(`无法获取媒体（HTTP ${response.status}）`)
    if (response.status === 206 || response.headers.get('content-range'))
      throw new Error('获取到的视频不完整')
    const type = (response.headers.get('content-type') || '')
      .split(';')[0]
      .trim()
      .toLowerCase()
    if (
      type &&
      ![
        'video/mp4',
        'video/webm',
        'video/quicktime',
        'application/octet-stream',
      ].includes(type)
    )
      throw new Error('获取到的内容不是受支持的视频')
    const blob = await boundedBlob(response)
    const encoding = response.headers.get('content-encoding')
    const length = response.headers.get('content-length')
    if (
      (!encoding || encoding === 'identity') &&
      length !== null &&
      Number(length) !== blob.size
    )
      throw new Error('获取到的视频不完整')
    const head = new Uint8Array(await blob.slice(0, 12).arrayBuffer())
    const mp4 =
      head.length >= 12 && String.fromCharCode(...head.slice(4, 8)) === 'ftyp'
    const webm =
      head.length >= 4 &&
      head[0] === 0x1a &&
      head[1] === 0x45 &&
      head[2] === 0xdf &&
      head[3] === 0xa3
    if (
      (mp4 && (await completeMp4(blob, expectedDuration))) ||
      (webm && (await completeWebm(blob)))
    )
      return new Blob([blob], {
        type: webm
          ? 'video/webm'
          : type === 'video/quicktime'
          ? type
          : 'video/mp4',
      })
    throw new Error('视频格式不受支持或数据不完整')
  }

  globalThis.__forgeMediaFile = { boundedBlob, checkedVideoResponse }
})()
