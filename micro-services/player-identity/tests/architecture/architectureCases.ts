import { posix } from 'node:path'

const RULE = {
    CIRCULAR: 'no-circular',
    DOMAIN_ALONE: 'domain-depends-only-on-itself',
    APPLICATION_INWARD: 'application-depends-only-on-itself-and-domain',
    ADAPTERS_APART: 'adapters-do-not-know-each-other',
    ROOT_UNTOUCHED: 'nothing-imports-the-composition-root',
    EXPRESS_INBOUND: 'express-only-in-inbound-adapters',
    MONGODB_OUTBOUND: 'mongodb-only-in-outbound-mongodb',
    MAIL_OUTBOUND: 'mail-only-in-outbound-mail',
    CONFIGURATION_AT_ROOT: 'configuration-only-in-composition-root',
    PUBLIC_APART: 'public-app-never-reaches-the-internal-one',
    INTERNAL_APART: 'internal-app-never-serves-public-routes',
} as const

const ACCOUNT = 'src/domain/account/account.ts'
const ACCOUNT_REPOSITORY = 'src/domain/account/accountRepository.ts'
const RESULT = 'src/domain/shared/result.ts'
const CLOCK_PORT = 'src/application/ports/outbound/clock.ts'
const LOG_IN_PORT = 'src/application/ports/inbound/logIn.ts'
const LOG_IN_USE_CASE = 'src/application/use-cases/logIn.ts'
const HTTP_SERVER = 'src/adapters/inbound/http/server.ts'
const HTTP_ROUTES = 'src/adapters/inbound/http/routes.ts'
const PUBLIC_APP = 'src/adapters/inbound/http/createIdentityApp.ts'
const PUBLIC_ACCOUNT_ROUTES = 'src/adapters/inbound/http/routes/accountRoutes.ts'
const SHARED_PROBLEMS = 'src/adapters/inbound/http/problems/sendProblem.ts'
const INTERNAL_APP = 'src/adapters/inbound/http/internal/createInternalApp.ts'
const MONGODB_ACCOUNTS = 'src/adapters/outbound/mongodb/mongodbAccountRepository.ts'
const NODEMAILER_MAILER = 'src/adapters/outbound/mail/nodemailerMailer.ts'
const CONFIGURATION = 'src/configuration/readConfiguration.ts'
const COMPOSITION_ROOT = 'src/main.ts'

/** A fixture project: each file lists what it imports (a project file or a package, possibly used only as a type). */
export type Graph = Record<string, Import[]>
type Import = string | { typeOnly: string }
type Accepted = { name: string; graph: Graph }
type Flagged = Accepted & { broken: string[] }

const typeOnly = (target: string): Import => ({ typeOnly: target })
const isProjectFile = (target: string) => /^src\/.+\.ts$/.test(target)
const isNodeBuiltIn = (target: string) => target.startsWith('node:')
const targetOf = (dependency: Import) => (typeof dependency === 'string' ? dependency : dependency.typeOnly)

/** The packages a fixture imports: each gets an installed copy, as in the real service, where the rules see them under node_modules. */
export const packagesImportedBy = (graph: Graph) => [
    ...new Set(
        Object.values(graph)
            .flat()
            .map(targetOf)
            .filter((target) => !isProjectFile(target) && !isNodeBuiltIn(target)),
    ),
]

/** Most cases only say who imports whom: a project file that is imported but not described becomes an empty file. */
function withEmptyFilesForImportedOnes(graph: Graph): Graph {
    const imported = Object.values(graph).flat().map(targetOf).filter(isProjectFile)
    return { ...Object.fromEntries(imported.map((file) => [file, []])), ...graph }
}

const accept = (name: string, graph: Graph): Accepted => ({ name, graph: withEmptyFilesForImportedOnes(graph) })
const flag = (name: string, broken: string[], graph: Graph): Flagged => ({ name, graph: withEmptyFilesForImportedOnes(graph), broken })

/** Writes `target` the way `file` would: relative for project files, as is for packages. */
function specifierFrom(file: string, target: string) {
    if (!isProjectFile(target)) return target
    const path = posix.relative(posix.dirname(file), target)
    return path.startsWith('.') ? path : `./${path}`
}

/** The TypeScript source of one fixture file, written from the list of things it imports. */
export function sourceOf(file: string, imports: Import[]) {
    if (imports.length === 0) return 'export type Value = number\nexport const value = 1'
    return imports
        .map((dependency) =>
            typeof dependency === 'string'
                ? `import '${specifierFrom(file, dependency)}'`
                : `import type { Value } from '${specifierFrom(file, dependency.typeOnly)}'\nexport type Used = Value`,
        )
        .join('\n')
}

export const ACCEPTED: Accepted[] = [
    accept('the domain using its own files', { [ACCOUNT]: [RESULT], [ACCOUNT_REPOSITORY]: [ACCOUNT] }),
    accept('a use case using the domain and its ports', { [LOG_IN_USE_CASE]: [LOG_IN_PORT, CLOCK_PORT, ACCOUNT_REPOSITORY] }),
    accept('an adapter using a port, the domain and a package', { [MONGODB_ACCOUNTS]: [ACCOUNT_REPOSITORY, ACCOUNT, 'mongodb'] }),
    accept('an adapter using its own files', { [HTTP_SERVER]: [HTTP_ROUTES, 'express'] }),
    accept('the composition root wiring adapters and use cases', { [COMPOSITION_ROOT]: [HTTP_SERVER, MONGODB_ACCOUNTS, LOG_IN_USE_CASE] }),
    accept('the mail adapter using the mail library', { [NODEMAILER_MAILER]: ['nodemailer'] }),
    accept('the internal app using the plumbing it shares with the public one', { [INTERNAL_APP]: [SHARED_PROBLEMS, 'express'] }),
    accept('the composition root starting both apps', { [COMPOSITION_ROOT]: [PUBLIC_APP, INTERNAL_APP] }),
    accept('the composition root reading the configuration', { [COMPOSITION_ROOT]: [CONFIGURATION, HTTP_SERVER] }),
]

export const FLAGGED: Flagged[] = [
    flag('the domain using a use case', [RULE.DOMAIN_ALONE], { [ACCOUNT]: [LOG_IN_USE_CASE] }),
    flag('the domain using a package', [RULE.DOMAIN_ALONE], { [ACCOUNT]: ['zod'] }),
    flag('the domain using a Node module', [RULE.DOMAIN_ALONE], { [ACCOUNT]: ['node:crypto'] }),
    flag('the domain using an adapter only as a type', [RULE.DOMAIN_ALONE], { [ACCOUNT]: [typeOnly(MONGODB_ACCOUNTS)] }),
    flag('a use case using an adapter', [RULE.APPLICATION_INWARD], { [LOG_IN_USE_CASE]: [MONGODB_ACCOUNTS] }),
    flag('a use case using a package', [RULE.APPLICATION_INWARD], { [LOG_IN_USE_CASE]: ['zod'] }),
    flag('a use case using a Node module', [RULE.APPLICATION_INWARD], { [LOG_IN_USE_CASE]: ['node:crypto'] }),
    flag('an inbound adapter using an outbound adapter', [RULE.ADAPTERS_APART], { [HTTP_ROUTES]: [MONGODB_ACCOUNTS] }),
    flag('an adapter importing the composition root', [RULE.ROOT_UNTOUCHED], { [HTTP_SERVER]: [COMPOSITION_ROOT] }),
    flag('an outbound adapter using the web framework', [RULE.EXPRESS_INBOUND], { [MONGODB_ACCOUNTS]: ['express'] }),
    flag('an outbound adapter using the web framework only as a type', [RULE.EXPRESS_INBOUND], { [MONGODB_ACCOUNTS]: [typeOnly('express')] }),
    flag('the composition root using the request validator', [RULE.EXPRESS_INBOUND], { [COMPOSITION_ROOT]: ['express-openapi-validator'] }),
    flag('the composition root reading cookies', [RULE.EXPRESS_INBOUND], { [COMPOSITION_ROOT]: ['cookie-parser'] }),
    flag('the composition root limiting requests', [RULE.EXPRESS_INBOUND], { [COMPOSITION_ROOT]: ['express-rate-limit'] }),
    flag('an inbound adapter using the database driver', [RULE.MONGODB_OUTBOUND], { [HTTP_ROUTES]: ['mongodb'] }),
    flag('the composition root using the mail library', [RULE.MAIL_OUTBOUND], { [COMPOSITION_ROOT]: ['nodemailer'] }),
    flag('another outbound adapter using the mail library only as a type', [RULE.MAIL_OUTBOUND], { [MONGODB_ACCOUNTS]: [typeOnly('nodemailer')] }),
    flag('an adapter reading the configuration', [RULE.CONFIGURATION_AT_ROOT], { [HTTP_SERVER]: [CONFIGURATION] }),
    flag('a public route importing the internal app', [RULE.PUBLIC_APART], { [PUBLIC_ACCOUNT_ROUTES]: [INTERNAL_APP] }),
    flag('the public app mounting the internal app', [RULE.PUBLIC_APART], { [PUBLIC_APP]: [INTERNAL_APP] }),
    flag('the internal app mounting a public route', [RULE.INTERNAL_APART], { [INTERNAL_APP]: [PUBLIC_ACCOUNT_ROUTES] }),
    flag('the internal app built on the public one', [RULE.INTERNAL_APART], { [INTERNAL_APP]: [PUBLIC_APP] }),
    flag('two domain files importing each other', [RULE.CIRCULAR], { [ACCOUNT]: [RESULT], [RESULT]: [ACCOUNT] }),
]
