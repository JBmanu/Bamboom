<script setup lang="ts">
import { ref, shallowRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { VBanner, VButton, VCollapseTransition } from '@bamboom/common'
import type { Failure } from '../errors/failures.ts'
import { LOGIN_PATH } from '../routePaths.ts'
import { useSessionStore } from '../stores/useSessionStore.ts'
import { useAuthService } from '../useAuthService.ts'

const authService = useAuthService()
const session = useSessionStore()
const router = useRouter()
const { t } = useI18n()

const isSigningOut = ref(false)
const signOutFailure = shallowRef<Failure>()

/** The session ends on this device only once the server has closed it: otherwise the next reload would open it again. */
async function signOut() {
    signOutFailure.value = undefined
    isSigningOut.value = true
    const answer = await authService.logOut()
    isSigningOut.value = false
    if (!answer.ok) {
        signOutFailure.value = answer.failure
        return
    }
    session.endSession()
    await router.replace(LOGIN_PATH)
}
</script>

<template>
    <div class="flex flex-col items-center gap-2">
        <VCollapseTransition v-slot="{ content: shownFailure }" :content="signOutFailure">
            <VBanner variant="error">{{ t(shownFailure.messageKey) }}</VBanner>
        </VCollapseTransition>
        <VButton variant="secondary" :loading="isSigningOut" @click="signOut">{{ t('playerIdentity.signOut') }}</VButton>
    </div>
</template>
