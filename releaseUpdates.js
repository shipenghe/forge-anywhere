;(() => {
  // Keep the existing endpoint first while the repository is being renamed.
  const repositories = [
    'shipenghe/inkloom-forge-anywhere',
    'shipenghe/forge-anywhere',
  ]
  const cacheKey = 'forgeReleaseCheck'
  const popupCacheTtl = 5 * 60 * 1000
  let pendingCheck

  async function fetchReleaseFrom(repository) {
    const response = await fetch(
      `https://api.github.com/repos/${repository}/releases/latest`,
      { credentials: 'omit', cache: 'no-cache' }
    ).catch(() => null)
    if (!response?.ok) return null
    const { tag_name: tag, draft, prerelease, assets } = await response.json()
    if (
      draft ||
      prerelease ||
      typeof tag !== 'string' ||
      !/^v\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(tag)
    )
      return null

    const fileName = `Forge-Anywhere-${tag}.zip`
    const asset = Array.isArray(assets)
      ? assets.find(
          (item) =>
            item.name === fileName &&
            item.state === 'uploaded' &&
            repositories.some(
              (name) =>
                item.browser_download_url ===
                `https://github.com/${name}/releases/download/${tag}/${fileName}`
            )
        )
      : null
    if (!asset) return null
    const actualRepository = repositories.find((name) =>
      asset.browser_download_url.startsWith(
        `https://github.com/${name}/releases/download/`
      )
    )
    return {
      version: tag.slice(1),
      downloadUrl: asset.browser_download_url,
      releaseUrl: `https://github.com/${actualRepository}/releases/tag/${tag}`,
    }
  }

  async function fetchRelease() {
    for (const repository of repositories) {
      const release = await fetchReleaseFrom(repository).catch(() => null)
      if (release) return release
    }
    return null
  }

  async function fetchAndCacheRelease() {
    const release = await fetchRelease().catch(() => null)
    if (!release) return null
    await chrome.storage.local
      .set({ [cacheKey]: { release, checkedAt: Date.now() } })
      .catch(() => {})
    return release
  }

  async function readRelease(recheck) {
    if (!recheck && !pendingCheck) {
      const saved = await chrome.storage.local.get(cacheKey).catch(() => ({}))
      const cached = saved[cacheKey]
      if (
        !pendingCheck &&
        cached?.release?.releaseUrl &&
        Date.now() - cached.checkedAt < popupCacheTtl
      )
        return cached.release
    }
    pendingCheck ||= fetchAndCacheRelease().finally(() => {
      pendingCheck = undefined
    })
    return pendingCheck
  }

  function isNewer(latestVersion, installedVersion) {
    const installed = installedVersion.split('.').map(Number)
    for (const [index, part] of latestVersion.split('.').entries()) {
      const difference = Number(part) - (installed[index] ?? 0)
      if (difference) return difference > 0
    }
    return false
  }

  globalThis.checkForgeRelease = async (recheck = false) => {
    const release = await readRelease(recheck)
    if (!release) return null
    return {
      ...release,
      available: isNewer(release.version, chrome.runtime.getManifest().version),
    }
  }
})()
