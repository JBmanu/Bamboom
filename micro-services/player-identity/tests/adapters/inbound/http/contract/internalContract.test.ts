import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { type ProblemCode, problemCatalog } from '../../../../../src/adapters/inbound/http/problems/problemCatalog.ts'
import type { ContractNode } from '../../../../support/contractValues.ts'

const internalContract = parse(readFileSync(new URL('../../../../../contract/internal-openapi.yaml', import.meta.url), 'utf8')) as ContractNode

/** Follows a `$ref` such as `#/components/responses/SessionExpired` inside the internal contract. */
const resolveReference = (reference: string) =>
    reference
        .slice(2)
        .split('/')
        .reduce<unknown>((node, key) => (node as ContractNode)[key], internalContract) as ContractNode

/** The one code of a Problem response: the `const` its schema adds to the shared Problem. */
function codeOf(response: ContractNode): string {
    const { content } = typeof response.$ref === 'string' ? resolveReference(response.$ref) : response
    const { schema } = (content as ContractNode)['application/problem+json'] as ContractNode
    const { allOf } = schema as ContractNode
    const ownMembers = ((allOf as ContractNode[])[1] as ContractNode).properties as ContractNode
    return (ownMembers.code as ContractNode).const as string
}

const operation = ((internalContract.paths as ContractNode)['/current-player'] as ContractNode).get as ContractNode
const problemResponses = Object.entries(operation.responses as ContractNode).filter(([status]) => Number(status) >= 400)

describe('the internal contract against the catalog of the service', () => {
    it.each(problemResponses)('given the %s answer, when its code is looked up in the catalog, then the catalog gives it the same status', (status, response) => {
        const code = codeOf(response as ContractNode)

        expect(problemCatalog[code as ProblemCode]?.status).toBe(Number(status))
    })

    it('given the codes the internal contract lists, when they are compared with its answers, then each one is answered', () => {
        const listedCodes = ((internalContract.components as ContractNode).schemas as ContractNode).ErrorCode as ContractNode

        expect([...(listedCodes.enum as string[])].sort()).toEqual(problemResponses.map(([, response]) => codeOf(response as ContractNode)).sort())
    })
})
