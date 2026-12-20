import type { Result } from '../../../../domain/shared/errors/result.ts'

/**
 * The validator of the contract has already refused every invalid field, and a guard keeps its rules equal to the
 * domain's: a value refused here is a bug, so it is thrown and answered `server-failure`.
 */
export function acceptedValueOf<Value>(outcome: Result<Value, unknown>, field: string): Value {
    if (!outcome.ok) throw new Error(`the contract accepted a ${field} that the domain refuses: ${String(outcome.failure)}`)
    return outcome.value
}
