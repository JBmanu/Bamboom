import { readGatewayConfiguration } from './configuration/readGatewayConfiguration.ts'
import { createGatewayApp } from './createGatewayApp.ts'

/** Composition root: reads the settings, starts the gateway and stops it cleanly. */
const configuration = readGatewayConfiguration(process.env)
if (!configuration.ok) {
    for (const problem of configuration.failure) console.error(problem)
    process.exit(1)
}

const { port, playerIdentityUrl } = configuration.value
const server = createGatewayApp({ playerIdentityUrl }).listen(port, () => {
    console.log(`api-gateway is listening on port ${port}, forwarding /api/identity to ${playerIdentityUrl}`)
})

for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, () => server.close())
