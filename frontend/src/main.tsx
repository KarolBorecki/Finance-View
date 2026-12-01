import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './i18n'
import App from './App'
import './index.css'
import { isNative } from './native'
import './settings'

// iPhone/iPad powiększa stronę przy wejściu w pole z tekstem < 16 px. Zamiast wymuszać 16 px
// (pola nie słuchałyby ustawienia rozmiaru tekstu) blokujemy to automatyczne powiększenie:
// na iOS maximum-scale=1 nie wyłącza powiększania dwoma palcami, tylko auto-zoom przy polach.
// Na Androidzie auto-zoomu nie ma, a maximum-scale blokowałoby gest — dlatego tylko iOS.
const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
if (ios) {
  const vp = document.querySelector('meta[name="viewport"]')
  if (vp && !/maximum-scale/.test(vp.getAttribute('content') ?? '')) vp.setAttribute('content', `${vp.getAttribute('content')}, maximum-scale=1`)
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// praca offline po dodaniu do ekranu początkowego (wymaga HTTPS albo localhost);
// aplikacja natywna (Xcode / Android Studio) ma pliki w sobie i service workera nie potrzebuje
if (import.meta.env.PROD && 'serviceWorker' in navigator && window.isSecureContext && !isNative()) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => undefined)
  })
}
