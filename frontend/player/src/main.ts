import './main.css'
import { createPlayerApp } from './app/createPlayerApp'
import { createDemoAuthService, createHttpAuthService } from './player-identity'

/**
 * `identity` mode talks to the real player-identity service through the proxy of Vite; development and the e2e
 * build use the demo account; a release keeps the default of the app until the gateway is wired (F23).
 */
function chooseAuthService() {
    if (import.meta.env.MODE === 'identity') return createHttpAuthService()
    if (import.meta.env.DEV || import.meta.env.MODE === 'e2e') return createDemoAuthService()
    return undefined
}

const app = await createPlayerApp({ authService: chooseAuthService() })

app.mount('#app')
