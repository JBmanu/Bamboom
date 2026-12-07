import './main.css'
import { createPlayerApp } from './app/createPlayerApp'
import { createDemoAuthService } from './player-identity'

/** Demo account in development and in the e2e build, never in a release. */
const usesDemoAccount = import.meta.env.DEV || import.meta.env.MODE === 'e2e'
const app = await createPlayerApp(usesDemoAccount ? { authService: createDemoAuthService() } : {})

app.mount('#app')
