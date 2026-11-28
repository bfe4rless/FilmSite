/**
 * Hard navigation guard.
 *
 * Nothing this page does may open a tab or move the browser to another host. Only URLs on
 * our own origin are allowed through. This covers four escape routes:
 *
 *   1. window.open / window.open(url) — pop-unders from any script running on the page.
 *   2. <a target="_blank"> and <a href="//elsewhere"> clicks (capture phase, before the
 *      browser acts on them).
 *   3. form submissions pointing off-site.
 *   4. top-level navigations, via the Navigation API where available.
 *
 * It cannot reach inside a cross-origin iframe — that is a browser boundary. Which is why
 * the player is proxied through our own origin: the injected guard in the proxied document
 * applies the same rules there.
 */

const sameHost = (value: string): boolean => {
  try {
    return new URL(value, location.href).host === location.host
  } catch {
    return false
  }
}

type Cleanup = () => void

export function installNavigationGuard(): Cleanup {
  const w = window as Window & { navigation?: EventTarget }
  const nativeOpen = window.open
  const blocked: string[] = []

  window.open = function guardedOpen(url?: string | URL, ...rest: unknown[]) {
    if (!url) return null
    const target = String(url)
    if (sameHost(target)) {
      return nativeOpen.call(window, target as string, ...(rest as []))
    }
    blocked.push(target)
    console.warn('[guard] blocked new tab →', target)
    return null
  } as typeof window.open

  const onClick = (event: MouseEvent) => {
    const anchor = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
    if (!anchor) return
    const href = anchor.getAttribute('href') ?? ''
    if (href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:')) return

    const goesElsewhere = !sameHost(anchor.href)
    const newTab = anchor.target === '_blank' || anchor.target === '_new'

    // A new tab is only tolerated when it stays on this host.
    if (goesElsewhere) {
      event.preventDefault()
      event.stopImmediatePropagation()
      blocked.push(anchor.href)
      console.warn('[guard] blocked link →', anchor.href)
      return
    }
    if (newTab && !sameHost(anchor.href)) {
      event.preventDefault()
      blocked.push(anchor.href)
    }
  }

  const onSubmit = (event: Event) => {
    const form = event.target as HTMLFormElement | null
    if (!form?.action) return
    if (sameHost(form.action)) return
    event.preventDefault()
    event.stopImmediatePropagation()
    blocked.push(form.action)
    console.warn('[guard] blocked form →', form.action)
  }

  // Chromium: cancel cross-origin top-level navigations before they commit.
  const navigation = w.navigation as
    | (EventTarget & { addEventListener(type: 'navigate', cb: (e: Event) => void): void })
    | undefined
  const onNavigate = (event: Event) => {
    const destination = (event as Event & { destination?: { url?: string } }).destination
    const url = destination?.url
    if (!url || sameHost(url)) return
    event.preventDefault()
    blocked.push(url)
    console.warn('[guard] blocked navigation →', url)
  }

  document.addEventListener('click', onClick, true)
  document.addEventListener('submit', onSubmit, true)
  navigation?.addEventListener('navigate', onNavigate)

  return () => {
    window.open = nativeOpen
    document.removeEventListener('click', onClick, true)
    document.removeEventListener('submit', onSubmit, true)
    navigation?.removeEventListener?.('navigate', onNavigate)
    void blocked
  }
}
