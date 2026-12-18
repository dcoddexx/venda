export interface InAppBrowserInfo {
  isInApp: boolean
  appName: string | null
}

const IN_APP_PATTERNS: Array<{ regex: RegExp; name: string }> = [
  { regex: /Instagram/i, name: 'Instagram' },
  { regex: /FBAN|FBAV|FB_IAB/i, name: 'Facebook' },
  { regex: /Messenger/i, name: 'Messenger' },
  { regex: /BytedanceWebview|TikTok|musical_ly/i, name: 'TikTok' },
  { regex: /Snapchat/i, name: 'Snapchat' },
  { regex: /Line\//i, name: 'Line' },
]

export function detectInAppBrowser(userAgent?: string): InAppBrowserInfo {
  const ua =
    userAgent ??
    (typeof navigator !== 'undefined' ? navigator.userAgent : '')

  if (!ua) {
    return { isInApp: false, appName: null }
  }

  for (const entry of IN_APP_PATTERNS) {
    if (entry.regex.test(ua)) {
      return { isInApp: true, appName: entry.name }
    }
  }

  return { isInApp: false, appName: null }
}
