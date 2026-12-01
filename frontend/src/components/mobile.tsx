import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'

const isPhone = () => {
  try {
    return window.matchMedia('(max-width: 759px)').matches
  } catch {
    return false
  }
}
/** Otwarte okno blokuje przewijanie strony — wtedy gesty strony nie działają. */
const modalOpen = () => document.documentElement.classList.contains('scroll-locked')

/** Dolny pasek chowa się przy przewijaniu w dół i wraca przy przewijaniu w górę (albo na górze strony). */
export function useAutoHideNav(enabled: boolean): boolean {
  // pasek schowany tylko na stronie, na której przewinięto (po zmianie zakładki wraca)
  const [hiddenAt, setHiddenAt] = useState<string | null>(null)
  const { pathname } = useLocation()
  const path = useRef(pathname)
  useEffect(() => {
    path.current = pathname
  })
  useEffect(() => {
    if (!enabled) return
    const setHidden = (h: boolean) => setHiddenAt(h ? path.current : null)
    let last = window.scrollY
    let acc = 0
    const onScroll = () => {
      const y = window.scrollY
      const dy = y - last
      last = y
      if (y < 60) {
        acc = 0
        setHidden(false)
        return
      }
      // próg, żeby drobne drgnięcia palca nie migały paskiem
      acc = Math.sign(dy) === Math.sign(acc) ? acc + dy : dy
      if (acc > 24) setHidden(true)
      else if (acc < -16) setHidden(false)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [enabled])
  return enabled && hiddenAt === pathname
}

export type PullState = 'idle' | 'pull' | 'ready' | 'busy'

/** „Pociągnij, żeby odświeżyć” na górze strony (aplikacja z ekranu początkowego nie ma tego gestu w przeglądarce). */
export function usePullToRefresh(onRefresh: () => Promise<unknown> | void): { y: number; state: PullState } {
  const [y, setY] = useState(0)
  const [state, setState] = useState<PullState>('idle')
  const cb = useRef(onRefresh)
  useEffect(() => {
    cb.current = onRefresh
  })
  useEffect(() => {
    const THRESHOLD = 72
    let startY = 0
    let startX = 0
    let tracking = false
    let pulling = false
    let dist = 0
    let busy = false
    const scrolledInside = (el: HTMLElement | null) => {
      for (let n = el; n && n !== document.body; n = n.parentElement) {
        if (n.scrollTop > 0 && n.scrollHeight > n.clientHeight) return true
      }
      return false
    }
    const onStart = (e: TouchEvent) => {
      tracking = false
      if (busy || !isPhone() || modalOpen() || e.touches.length !== 1 || window.scrollY > 0) return
      const target = e.target as HTMLElement
      if (target.closest('input, textarea, select, [data-noswipe], .modal, .review-overlay') || scrolledInside(target)) return
      startY = e.touches[0].clientY
      startX = e.touches[0].clientX
      dist = 0
      pulling = false
      tracking = true
    }
    const onMove = (e: TouchEvent) => {
      if (!tracking) return
      const dy = e.touches[0].clientY - startY
      const dx = e.touches[0].clientX - startX
      if (!pulling) {
        if (Math.abs(dy) < 8 && Math.abs(dx) < 8) return
        if (dy <= 0 || Math.abs(dx) > Math.abs(dy) || window.scrollY > 0) {
          tracking = false
          return
        }
        pulling = true
      }
      // opór: im dalej, tym wolniej
      dist = Math.min(130, dy * 0.5)
      if (e.cancelable) e.preventDefault()
      setY(dist)
      setState(dist >= THRESHOLD ? 'ready' : 'pull')
    }
    const onEnd = async () => {
      if (!tracking) return
      tracking = false
      if (!pulling) return
      pulling = false
      if (dist < THRESHOLD) {
        setY(0)
        setState('idle')
        return
      }
      busy = true
      setState('busy')
      setY(56)
      try {
        await Promise.all([cb.current(), new Promise((r) => setTimeout(r, 500))])
      } finally {
        busy = false
        setY(0)
        setState('idle')
      }
    }
    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchmove', onMove, { passive: false })
    window.addEventListener('touchend', onEnd)
    window.addEventListener('touchcancel', onEnd)
    return () => {
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', onEnd)
    }
  }, [])
  return { y, state }
}

const FADE_SELECTOR = '.chips, .settings-nav'

function updateFade(el: Element) {
  const e = el as HTMLElement
  const can = e.scrollWidth > e.clientWidth + 2
  e.classList.toggle('can-scroll', can)
  e.classList.toggle('at-end', !can || e.scrollLeft + e.clientWidth >= e.scrollWidth - 4)
}

/** Poziomo przewijane rzędy (chipy, sekcje ustawień): wygaszona krawędź, dopóki jest coś dalej;
 * aktywny chip przewijany do widoku. */
export function useScrollFades() {
  const location = useLocation()
  useEffect(() => {
    let raf = 0
    const all = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        document.querySelectorAll(FADE_SELECTOR).forEach((el) => {
          updateFade(el)
          const active = el.querySelector<HTMLElement>('.active')
          if (active && el.classList.contains('can-scroll') && !(el as HTMLElement).dataset.fadeInit) {
            ;(el as HTMLElement).dataset.fadeInit = '1'
            const box = el as HTMLElement
            const left = active.offsetLeft - box.clientWidth / 2 + active.clientWidth / 2
            box.scrollLeft = Math.max(0, left)
          }
        })
      })
    }
    const onScroll = (e: Event) => {
      const t = e.target
      if (t instanceof Element && t.matches(FADE_SELECTOR)) updateFade(t)
    }
    all()
    const mo = new MutationObserver(all)
    mo.observe(document.body, { childList: true, subtree: true })
    window.addEventListener('resize', all)
    document.addEventListener('scroll', onScroll, true)
    return () => {
      cancelAnimationFrame(raf)
      mo.disconnect()
      window.removeEventListener('resize', all)
      document.removeEventListener('scroll', onScroll, true)
    }
  }, [location.pathname, location.search])
}

/** Przycisk „do góry” po przewinięciu kilku ekranów. */
export function useShowToTop(): boolean {
  const [show, setShow] = useState(false)
  useEffect(() => {
    const on = () => setShow(window.scrollY > window.innerHeight * 1.5)
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [])
  return show
}

const PRIVATE = '.amount, .kpi-value, .big-num, .acc-balance-value, .num, .bl-val, .goal-balance'

/** Ukryte kwoty: dotknięcie kwoty pokazuje ją na 3 sekundy. */
export function usePrivacyReveal(active: boolean) {
  useEffect(() => {
    if (!active) return
    const timers = new Map<Element, number>()
    const on = (e: PointerEvent) => {
      const el = (e.target as HTMLElement | null)?.closest?.(PRIVATE)
      if (!el) return
      el.classList.add('revealed')
      window.clearTimeout(timers.get(el))
      timers.set(
        el,
        window.setTimeout(() => {
          el.classList.remove('revealed')
          timers.delete(el)
        }, 3000),
      )
    }
    document.addEventListener('pointerdown', on, true)
    return () => {
      document.removeEventListener('pointerdown', on, true)
      timers.forEach((id, el) => {
        window.clearTimeout(id)
        el.classList.remove('revealed')
      })
    }
  }, [active])
}

/** Dotknięcie aktywnej zakładki dolnego paska przewija do góry (jak w aplikacjach iOS). */
export function scrollTopIfActive(isActive: boolean) {
  if (isActive && window.scrollY > 0) window.scrollTo({ top: 0, behavior: 'smooth' })
}
