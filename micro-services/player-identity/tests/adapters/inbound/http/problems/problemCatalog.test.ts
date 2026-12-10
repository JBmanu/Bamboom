import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { type ProblemCode, problemCatalog } from '../../../../../src/adapters/inbound/http/problems/problemCatalog.ts'
import { type ContractNode, contractDocument as contract, PROBLEM_CONTENT_TYPE } from '../../../../support/contractValues.ts'
import { expectedProblem } from '../../../../support/expectedProblems.ts'
import { createTestIdentityApp, PROBE_PATH } from '../createTestIdentityApp.ts'

const catalogCodes = Object.keys(problemCatalog) as ProblemCode[]

/** Follows a `$ref` such as `#/components/responses/ServerFailure` inside the contract. */
function resolveReference(reference: string): unknown {
    return reference
        .slice(2)
        .split('/')
        .reduce<unknown>((node, key) => (node as ContractNode)[key], contract)
}

/** The codes a `code` property allows: its `const` or its `enum`. A reference to the whole ErrorCode list allows none in particular. */
function codesAllowedBy(codeProperty: unknown): string[] {
    if (typeof codeProperty !== 'object' || codeProperty === null) return []
    const { const: onlyCode, enum: someCodes } = codeProperty as ContractNode
    return [onlyCode ?? someCodes ?? []].flat().filter((code): code is string => typeof code === 'string')
}

/** Every `code` a response can carry, following the references to shared responses and schemas. */
function codesAnsweredBy(node: unknown): string[] {
    if (Array.isArray(node)) return node.flatMap(codesAnsweredBy)
    if (typeof node !== 'object' || node === null) return []
    const { $ref, code, ...otherMembers } = node as ContractNode
    const referencedCodes = typeof $ref === 'string' ? codesAnsweredBy(resolveReference($ref)) : []
    return [...codesAllowedBy(code), ...referencedCodes, ...codesAnsweredBy(Object.values(otherMembers))]
}

/** For each code, the statuses that the operations of the contract answer it with. */
function statusesOfEachCode() {
    const statusesByCode = new Map<string, Set<number>>()
    const operations = Object.values(contract.paths as ContractNode).flatMap((path) => Object.values(path as ContractNode))
    for (const operation of operations as ContractNode[]) {
        for (const [status, response] of Object.entries(operation.responses as ContractNode)) {
            for (const code of codesAnsweredBy(response)) statusesByCode.set(code, new Set([...(statusesByCode.get(code) ?? []), Number(status)]))
        }
    }
    return statusesByCode
}

describe('the problem catalog against the contract', () => {
    const statusesByCode = statusesOfEachCode()

    it('given the operations of the contract, when their codes are listed, then the catalog has each of them', () => {
        expect([...statusesByCode.keys()].sort()).toEqual([...catalogCodes].sort())
    })

    it.each(catalogCodes)('given %s, when the contract answers it, then it always uses the status of the catalog', (code) => {
        expect([...(statusesByCode.get(code) ?? [])]).toEqual([problemCatalog[code].status])
    })
})

describe('sendProblem', () => {
    const { app } = createTestIdentityApp()

    it.each(catalogCodes)('given %s, when it is sent, then the answer is a complete Problem with its status and no detail', async (code) => {
        const { status } = problemCatalog[code]
        const response = await request(app).get(`${PROBE_PATH}/problems/${code}`)

        expect(response.status).toBe(status)
        expect(response.headers['content-type']).toBe(PROBLEM_CONTENT_TYPE)
        expect(response.body).toEqual(expectedProblem(code))
    })
})
