import { describe, expect, expectTypeOf, it } from 'vitest'
import { awaitAsResult, runAsResult } from '../../../../src/domain/shared/errors/exceptionBoundary.ts'
import { fail, type Result, succeed } from '../../../../src/domain/shared/errors/result.ts'

const describeAsText = (cause: unknown) => (cause instanceof Error ? cause.message : 'unknown cause')

/** A describer that remembers every cause it receives, to check what reached it. */
function createRecordingDescriber() {
    const receivedCauses: unknown[] = []
    return {
        receivedCauses,
        describeFailure: (cause: unknown) => {
            receivedCauses.push(cause)
            return 'described'
        },
    }
}

describe('runAsResult', () => {
    it('given an operation that returns, when it runs, then its value is a success', () => {
        expect(runAsResult(() => 42, describeAsText)).toEqual(succeed(42))
    })

    it('given an operation that throws, when it runs, then the failure is the one the caller describes', () => {
        const result = runAsResult(() => {
            throw new Error('database unreachable')
        }, describeAsText)

        expect(result).toEqual(fail('database unreachable'))
    })

    it('given an operation that throws, when it runs, then the describer receives the original cause', () => {
        const cause = new Error('boom')
        const { receivedCauses, describeFailure } = createRecordingDescriber()

        runAsResult(() => {
            throw cause
        }, describeFailure)

        expect(receivedCauses).toEqual([cause])
        expect(receivedCauses[0]).toBe(cause)
    })

    it('given an operation that returns, when it runs, then the describer is never called', () => {
        const { receivedCauses, describeFailure } = createRecordingDescriber()

        runAsResult(() => 'fine', describeFailure)

        expect(receivedCauses).toEqual([])
    })

    it('given a describer, when the result is typed, then its failure is what the describer returns', () => {
        expectTypeOf(
            runAsResult(
                () => 1,
                () => 'unavailable' as const,
            ),
        ).toEqualTypeOf<Result<number, 'unavailable'>>()
    })
})

describe('awaitAsResult', () => {
    it('given a promise that resolves, when it is awaited, then its value is a success', async () => {
        await expect(awaitAsResult(() => Promise.resolve(42), describeAsText)).resolves.toEqual(succeed(42))
    })

    it('given a promise that rejects, when it is awaited, then the result is a failure and nothing rejects', async () => {
        await expect(awaitAsResult(() => Promise.reject(new Error('timed out')), describeAsText)).resolves.toEqual(fail('timed out'))
    })

    it('given an operation that throws before its promise exists, when it is awaited, then the result is a failure', async () => {
        const operation = (): Promise<number> => {
            throw new Error('thrown too early')
        }

        await expect(awaitAsResult(operation, describeAsText)).resolves.toEqual(fail('thrown too early'))
    })

    it('given a promise that rejects, when it is awaited, then the describer receives the original cause', async () => {
        const cause = new Error('boom')
        const { receivedCauses, describeFailure } = createRecordingDescriber()

        await awaitAsResult(() => Promise.reject(cause), describeFailure)

        expect(receivedCauses[0]).toBe(cause)
    })

    it('given a describer, when the result is typed, then its failure is what the describer returns', () => {
        expectTypeOf(
            awaitAsResult(
                () => Promise.resolve(1),
                () => 'unavailable' as const,
            ),
        ).toEqualTypeOf<Promise<Result<number, 'unavailable'>>>()
    })
})
