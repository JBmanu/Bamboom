/**
 * Composition root: the only file that connects the adapters to the ports.
 * The HTTP and MongoDB adapters arrive in feature 18; until then the service only starts.
 */
function startService(): void {
    console.log('player-identity service started')
}

startService()
