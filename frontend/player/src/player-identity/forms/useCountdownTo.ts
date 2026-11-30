import { useIntervalFn } from '@vueuse/core'
import { computed, type Ref, ref, watch } from 'vue'

const TICK_MS = 1000

/**
 * Counts down to a deadline, such as the moment a new code may be requested or a blocked log-in is allowed again.
 * It compares with the stored deadline instead of decrementing a counter: a timer that runs late (a background tab) cannot make it drift.
 */
export function useCountdownTo(deadline: Readonly<Ref<number>>) {
    const currentTime = ref(Date.now())
    const updateCurrentTime = () => (currentTime.value = Date.now())

    useIntervalFn(updateCurrentTime, TICK_MS)
    watch(deadline, updateCurrentTime)

    const secondsLeft = computed(() => Math.max(0, Math.ceil((deadline.value - currentTime.value) / TICK_MS)))
    const isDeadlineReached = computed(() => secondsLeft.value === 0)

    return { secondsLeft, isDeadlineReached }
}
