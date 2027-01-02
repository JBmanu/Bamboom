import './main.css'
import { createPlayerApp } from './app/createPlayerApp'
import { createDemoAuthService, createHttpAuthService } from './player-identity'

/**
 * `npm run dev` and the e2e build use the demo account, so they need no service running.
 * A release and `identity` mode talk to player-identity through `/api`: nginx, or the proxy of Vite, forwards it to the gateway.
 * `identity` is checked first because the dev server of Vite counts as `DEV` in every mode.
 */
const usesDemoAccount = import.meta.env.MODE !== 'identity' && (import.meta.env.DEV || import.meta.env.MODE === 'e2e')

const app = await createPlayerApp({ authService: usesDemoAccount ? createDemoAuthService() : createHttpAuthService() })

app.mount('#app')
