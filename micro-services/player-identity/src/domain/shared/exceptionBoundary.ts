import { fail, type Result, succeed } from './result.ts'

type Operation<Value> = () => Value
type FailureDescriber<Reason> = (cause: unknown) => Reason

/** Runs `operation`: its value as a success, or the described failure if it throws. Library exceptions stop here. */
export function runAsResult<Value, Reason>(operation: Operation<Value>, describeFailure: FailureDescriber<Reason>): Result<Value, Reason> {
    try {
        return succeed(operation())
    } catch (cause: unknown) {
        return fail(describeFailure(cause))
    }
}

/** Same as `runAsResult` for an asynchronous operation: the returned promise never rejects. */
export async function awaitAsResult<Value, Reason>(operation: Operation<Promise<Value>>, describeFailure: FailureDescriber<Reason>): Promise<Result<Value, Reason>> {
    return Promise.try(operation)
        .then(succeed)
        .catch((cause: unknown) => fail(describeFailure(cause)))
}
