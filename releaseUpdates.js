;(() => {
  const repository = 'shipenghe/forge-anywhere'
  const latestReleaseUrl = `https://api.github.com/repos/${repository}/releases/latest`
  const releasesUrl = `https://github.com/${repository}/releases`
  const cacheKey = 'forgeReleaseCheck'
  const popupCacheTtl = 5 * 60 * 1000
  let pendingCheck

  async function fetchRelease() {
    const response = await fetch(latestReleaseUrl, {
      credentials: 'omit',
      cache: 'no-cache',
    }).catch(() => null)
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
    const downloadUrl = `${releasesUrl}/download/${tag}/${fileName}`
    const asset = Array.isArray(assets)
      ? assets.find(
          (item) =>
            item.name === fileName &&
            item.state === 'uploaded' &&
            item.browser_download_url === downloadUrl
        )
      : null
    if (!asset) return null
    return {
      version: tag.slice(1),
      downloadUrl,
      releaseUrl: `${releasesUrl}/tag/${tag}`,
    }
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
        cached?.release?.releaseUrl?.startsWith(`${releasesUrl}/tag/`) &&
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
