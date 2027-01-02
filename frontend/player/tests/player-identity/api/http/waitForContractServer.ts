/** The first start of the contract server downloads `mongod` (about 100 MB): two minutes before giving up. */
const LONGEST_WAIT_MS = 120_000
const PAUSE_MS = 500

/** Global setup of the contract suite: waits until the contract server answers, instead of failing every case at once. */
export default async function waitForContractServer() {
    const healthUrl = `${process.env.IDENTITY_CONTRACT_SERVER_URL ?? 'http://127.0.0.1:3200'}/health`
    const giveUpAt = Date.now() + LONGEST_WAIT_MS
    while (Date.now() < giveUpAt) {
        const isUp = await fetch(healthUrl).then(
            (answer) => answer.ok,
            () => false
        )
        if (isUp) return
        await new Promise((resolve) => setTimeout(resolve, PAUSE_MS))
    }
    throw new Error(`no contract server at ${healthUrl}: start it with \`npm run contract-server\` in micro-services/player-identity`)
}
