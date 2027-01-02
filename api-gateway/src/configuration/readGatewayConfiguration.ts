export type GatewayConfiguration = Readonly<{ port: number; playerIdentityUrl: string }>

/** Every wrong setting at once, so one start tells all that must change. */
export type ConfigurationReading = Readonly<{ ok: true; value: GatewayConfiguration }> | Readonly<{ ok: false; failure: readonly string[] }>

/** What `npm run dev` uses on one computer; compose gives the addresses inside its network. */
const DEFAULT_PORT = '8000'
const DEFAULT_PLAYER_IDENTITY_URL = 'http://localhost:3000'

function readPort(rawPort = DEFAULT_PORT): number | undefined {
    const port = Number(rawPort)
    return Number.isInteger(port) && port > 0 && port < 65_536 ? port : undefined
}

/** Only `http` or `https`: the address of a service inside the network, never a path or a bare name. */
function readServiceUrl(rawUrl: string): string | undefined {
    if (!URL.canParse(rawUrl)) return undefined
    const { protocol } = new URL(rawUrl)
    return protocol === 'http:' || protocol === 'https:' ? rawUrl : undefined
}

/** The defaults are those of `npm run dev` on one computer; compose gives the names of the containers. */
export function readGatewayConfiguration(environment: Readonly<Record<string, string | undefined>>): ConfigurationReading {
    const port = readPort(environment.PORT)
    const playerIdentityUrl = readServiceUrl(environment.PLAYER_IDENTITY_URL ?? DEFAULT_PLAYER_IDENTITY_URL)
    if (port !== undefined && playerIdentityUrl !== undefined) return { ok: true, value: { port, playerIdentityUrl } }
    const failure = [
        port === undefined ? 'PORT must be a port number' : undefined,
        playerIdentityUrl === undefined ? 'PLAYER_IDENTITY_URL must be an http or https address' : undefined,
    ].filter((message) => message !== undefined)
    return { ok: false, failure }
}
