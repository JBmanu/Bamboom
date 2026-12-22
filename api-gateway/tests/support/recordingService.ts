import { createServer, type IncomingHttpHeaders, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'

export type RecordedRequest = Readonly<{ method: string; url: string; headers: IncomingHttpHeaders; body: string }>
type Answer = (request: IncomingMessage, response: ServerResponse) => void

const answerOk: Answer = (_request, response) => {
    response.writeHead(200, { 'content-type': 'application/json' }).end('{"answered":true}')
}

/**
 * A real HTTP server on a free port that keeps every request it receives: the target of the gateway in the tests,
 * so what crosses the proxy is seen as the service would see it.
 */
export async function startRecordingService(answer: Answer = answerOk) {
    const requests: RecordedRequest[] = []
    const server = createServer((request, response) => {
        const chunks: Buffer[] = []
        request.on('data', (chunk: Buffer) => chunks.push(chunk))
        request.on('end', () => {
            requests.push({ method: request.method ?? '', url: request.url ?? '', headers: request.headers, body: Buffer.concat(chunks).toString() })
            answer(request, response)
        })
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as AddressInfo
    return {
        url: `http://127.0.0.1:${port}`,
        requests,
        stop: () =>
            new Promise<void>((resolve) => {
                server.close(() => resolve())
                // A request left without an answer on purpose would otherwise keep the server open.
                server.closeAllConnections()
            }),
    }
}

/** An address where nothing listens: a service that is down. */
export async function addressOfAStoppedService() {
    const service = await startRecordingService()
    await service.stop()
    return service.url
}
