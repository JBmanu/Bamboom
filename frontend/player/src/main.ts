import './main.css'
import { createPlayerApp } from './app/createPlayerApp'
import { createDemoAuthService } from './player-identity'

// The demo account exists in development and in the build made for the end-to-end tests, never in a release.
const usesDemoAccount = import.meta.env.DEV || import.meta.env.MODE === 'e2e'
const app = await createPlayerApp(usesDemoAccount ? { authService: createDemoAuthService() } : {})

app.mount('#app')
