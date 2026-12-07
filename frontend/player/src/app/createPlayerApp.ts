import { createTranslations } from '@bamboom/common'
import { createApp } from 'vue'
import App from './App.vue'
import { createPinia } from 'pinia'
import {
    type AuthService,
    authServiceKey,
    createFakeAuthService,
    LOGIN_PATH,
    notifyWhenSessionExpires,
    restoreSession,
    useResetFlowStore,
    useSessionStore
} from '../player-identity'
import { createPlayerRouter } from './router/createPlayerRouter.ts'
import { createWebHistory, type RouterHistory } from 'vue-router'
import { installFocusAfterNavigation } from './router/installFocusAfterNavigation.ts'

type PlayerAppOptions = {
    history?: RouterHistory
    authService?: AuthService
}

/** Builds the player app with its plugins installed, so `main.ts` only has to mount it. */
export async function createPlayerApp({ history = createWebHistory(), authService = createFakeAuthService() }: PlayerAppOptions = {}) {
    // Absolute pattern: a relative one drops the module folder that becomes the namespace.
    const translations = await createTranslations(import.meta.glob('/src/*/vocabulary/*.ts'))
    const pinia = createPinia()
    const session = useSessionStore(pinia)
    const resetFlow = useResetFlowStore(pinia)
    // Started once, here: the guard runs on every navigation and must wait for this same restoration, not start another.
    const sessionRestoration = restoreSession(authService, session)

    const router = createPlayerRouter({
        history,
        session,
        resetFlow,
        whenSessionRestored: () => sessionRestoration
    })

    const watchedAuthService = notifyWhenSessionExpires(authService, () => {
        session.endSession()
        router.replace(LOGIN_PATH)
    })

    installFocusAfterNavigation(router) // before the router starts, so the first navigation is the one it skips

    return createApp(App).use(pinia).use(translations).use(router).provide(authServiceKey, watchedAuthService)
}
