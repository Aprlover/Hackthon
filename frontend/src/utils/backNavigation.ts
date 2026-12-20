/**
 * Unified LIFO Back-Navigation Controller for Android APK (Capacitor MainActivity OnBackPressedCallback)
 * and Mobile Web Browsers (History popstate sentinel).
 *
 * Guarantees that swiping back on mobile steps backward one UI layer at a time:
 * Topmost Modal / Full-Screen Cutscene -> Battle Arena -> Level 2 Continent Map -> Tab 1 Atlas ->
 * Root double-swipe confirmation ("再滑一次退出应用") instead of abruptly exiting the app.
 */

import { Capacitor } from '@capacitor/core'
import { useEffect, useRef } from 'react'

export type BackDispatchResult = 'handled' | 'exit'

type BackEntry = {
  id: number
  handler: () => boolean | void
}

type RootHintListener = (message: string) => void

let nextEntryId = 1
const backStack: BackEntry[] = []
const rootHintListeners = new Set<RootHintListener>()
let lastRootBackAt = 0
let bridgeInstalled = false
let webGuardPushed = false

declare global {
  interface Window {
    __axiomHandleBack?: () => BackDispatchResult
  }
}

function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
  } catch {
    return false
  }
}

function ensureWebHistoryGuard(): void {
  if (typeof window === 'undefined' || isNativeAndroid()) return
  if (webGuardPushed) return
  try {
    window.history.pushState({ __axiomBackGuard: true }, '')
    webGuardPushed = true
  } catch {
    // ignore restricted history environments
  }
}

export function dispatchBackAction(): BackDispatchResult {
  // Walk LIFO from topmost registered screen/overlay downward
  for (let i = backStack.length - 1; i >= 0; i -= 1) {
    const entry = backStack[i]
    if (!entry) continue
    try {
      const handled = entry.handler()
      if (handled !== false) {
        lastRootBackAt = 0
        return 'handled'
      }
    } catch {
      // ignore handler failure and continue unwinding
    }
  }

  // At root screen: require double swipe within 2.2s to exit so accidental swipes never kick user out
  const now = Date.now()
  if (now - lastRootBackAt < 2200) {
    lastRootBackAt = 0
    return 'exit'
  }
  lastRootBackAt = now
  rootHintListeners.forEach((fn) => fn('再滑一次退出应用'))
  return 'handled'
}

export function installBackNavigationBridge(): void {
  if (typeof window === 'undefined' || bridgeInstalled) return
  bridgeInstalled = true
  window.__axiomHandleBack = () => dispatchBackAction()

  if (!isNativeAndroid() && typeof window.addEventListener === 'function') {
    window.addEventListener('popstate', () => {
      webGuardPushed = false
      if (backStack.length > 0) {
        const res = dispatchBackAction()
        if (res === 'handled') {
          ensureWebHistoryGuard()
        }
      }
    })
  }
}

export function registerBackHandler(handler: () => boolean | void): () => void {
  installBackNavigationBridge()
  const id = nextEntryId++
  backStack.push({ id, handler })
  if (!isNativeAndroid()) {
    ensureWebHistoryGuard()
  }
  return () => {
    const idx = backStack.findIndex((e) => e.id === id)
    if (idx !== -1) backStack.splice(idx, 1)
  }
}

export function subscribeRootBackHint(listener: RootHintListener): () => void {
  rootHintListeners.add(listener)
  return () => {
    rootHintListeners.delete(listener)
  }
}

export function getBackStackDepth(): number {
  return backStack.length
}

/**
 * React hook to register an active screen/modal/overlay into the global LIFO back stack.
 * Uses a ref for `handler` so re-renders never reorder stack priority.
 */
export function useBackHandler(active: boolean, handler: () => boolean | void): void {
  const handlerRef = useRef(handler)
  handlerRef.current = handler

  useEffect(() => {
    if (!active) return
    return registerBackHandler(() => handlerRef.current())
  }, [active])
}
