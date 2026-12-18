import { describe, expect, it } from 'vitest'
import { readConfiguration } from '../../src/configuration/readConfiguration.ts'
import { fail, succeed } from '../../src/domain/shared/errors/result.ts'
import { DATABASE_PASSWORD } from '../support/testIdentities.ts'

const DATABASE_URI_WITH_PASSWORD = `mongodb+srv://identity:${DATABASE_PASSWORD}@cluster.example.net`
const WRONG_PORT = 'PORT must be a port number'
const WRONG_ORIGIN = 'PUBLIC_ORIGIN must be an origin, such as https://localhost:5173'
const WRONG_DATABASE_URI = 'MONGODB_URI must be a mongodb:// or mongodb+srv:// address'
const REQUIRED_VARIABLES = { PUBLIC_ORIGIN: 'https://localhost:5173', MONGODB_URI: DATABASE_URI_WITH_PASSWORD }

describe('readConfiguration', () => {
    it('given only the required variables, when they are read, then the others take their defaults', () => {
        expect(readConfiguration(REQUIRED_VARIABLES)).toEqual(
            succeed({
                port: 3000,
                publicOrigin: 'https://localhost:5173',
                database: { uri: DATABASE_URI_WITH_PASSWORD, name: 'player-identity' },
                logLevel: 'info',
            }),
        )
    })

    it('given every variable, when they are read, then each one is used', () => {
        const environment = { ...REQUIRED_VARIABLES, PORT: '3100', MONGODB_DATABASE: 'another-database', LOG_LEVEL: 'silent' }

        expect(readConfiguration(environment)).toEqual(
            succeed({
                port: 3100,
                publicOrigin: 'https://localhost:5173',
                database: { uri: DATABASE_URI_WITH_PASSWORD, name: 'another-database' },
                logLevel: 'silent',
            }),
        )
    })

    it.each([
        ['PORT', 'not-a-number', WRONG_PORT],
        ['PORT', '70000', WRONG_PORT],
        ['PORT', '0', WRONG_PORT],
        ['PORT', '30.5', WRONG_PORT],
        ['PUBLIC_ORIGIN', undefined, WRONG_ORIGIN],
        ['PUBLIC_ORIGIN', 'localhost:5173', WRONG_ORIGIN],
        ['PUBLIC_ORIGIN', 'https://localhost:5173/', WRONG_ORIGIN],
        ['MONGODB_URI', undefined, WRONG_DATABASE_URI],
        ['MONGODB_URI', 'postgres://localhost', WRONG_DATABASE_URI],
        ['MONGODB_URI', 'mongodb://', WRONG_DATABASE_URI],
        ['LOG_LEVEL', 'verbose', 'LOG_LEVEL must be one of fatal, error, warn, info, debug, trace, silent'],
    ])('given %s set to %s, when it is read, then the service is told what is wrong', (variable, value, message) => {
        expect(readConfiguration({ ...REQUIRED_VARIABLES, [variable]: value })).toEqual(fail([message]))
    })

    it('given several wrong variables, when they are read, then all of them are reported at once', () => {
        const result = readConfiguration({ PORT: 'x', LOG_LEVEL: 'verbose' })

        expect(result.ok ? [] : result.failure).toHaveLength(4)
    })

    it('given a wrong database address with a password, when it is reported, then the password is not repeated', () => {
        const result = readConfiguration({ ...REQUIRED_VARIABLES, MONGODB_URI: `mysql://root:${DATABASE_PASSWORD}@db` })

        expect(JSON.stringify(result)).not.toContain(DATABASE_PASSWORD)
    })
})
