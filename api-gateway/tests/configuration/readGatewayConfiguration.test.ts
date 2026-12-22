import { describe, expect, it } from 'vitest'
import { readGatewayConfiguration } from '../../src/configuration/readGatewayConfiguration.ts'

describe('readGatewayConfiguration', () => {
    it('given no variable, when the settings are read, then the defaults of one computer are used', () => {
        expect(readGatewayConfiguration({})).toEqual({ ok: true, value: { port: 8000, playerIdentityUrl: 'http://localhost:3000' } })
    })

    it('given the variables of compose, when the settings are read, then they are used', () => {
        expect(readGatewayConfiguration({ PORT: '8080', PLAYER_IDENTITY_URL: 'http://player-identity:3000' })).toEqual({
            ok: true,
            value: { port: 8080, playerIdentityUrl: 'http://player-identity:3000' },
        })
    })

    it.each([
        ['PORT', 'eight thousand', 'PORT must be a port number'],
        ['PORT', '70000', 'PORT must be a port number'],
        ['PLAYER_IDENTITY_URL', 'player-identity:3000', 'PLAYER_IDENTITY_URL must be an http or https address'],
        ['PLAYER_IDENTITY_URL', 'ftp://player-identity', 'PLAYER_IDENTITY_URL must be an http or https address'],
    ])('given %s set to %s, when the settings are read, then the start is refused with a message', (name, value, message) => {
        expect(readGatewayConfiguration({ [name]: value })).toEqual({ ok: false, failure: [message] })
    })

    it('given two wrong variables, when the settings are read, then both are told at once', () => {
        const reading = readGatewayConfiguration({ PORT: 'x', PLAYER_IDENTITY_URL: 'nowhere' })

        expect(reading.ok ? [] : reading.failure).toHaveLength(2)
    })
})
