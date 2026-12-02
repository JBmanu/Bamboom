<script setup lang="ts">
import { toRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatWaitingTime } from '../forms/formatWaitingTime.ts'
import { useCountdownTo } from '../forms/useCountdownTo.ts'

const props = defineProps<{
    /** The moment the person may try again, in milliseconds since 1970. */
    retryAllowedAt: number
}>()

const { t } = useI18n()
const { secondsLeft, isDeadlineReached } = useCountdownTo(toRef(() => props.retryAllowedAt))
</script>

<template>
    <p class="mt-2 text-center text-sm">
        {{
            isDeadlineReached
                ? t('playerIdentity.retryCountdown.retryNow')
                : t('playerIdentity.retryCountdown.retryIn', { time: formatWaitingTime(secondsLeft) })
        }}
    </p>
    <p class="sr-only" role="status">{{ isDeadlineReached ? t('playerIdentity.retryCountdown.retryNow') : '' }}</p>
</template>
