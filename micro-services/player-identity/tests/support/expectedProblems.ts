import { type ProblemCode, problemCatalog } from '../../src/adapters/inbound/http/problems/problemCatalog.ts'

/** The body a test expects for `code`. The statuses of the catalog are checked against the contract in their own test. */
export function expectedProblem(code: ProblemCode) {
    const { status, title } = problemCatalog[code]
    return { type: `/problems/${code}`, title, status, code }
}
