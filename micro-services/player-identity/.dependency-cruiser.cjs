/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
    forbidden: [
        {
            name: 'no-circular',
            severity: 'error',
            from: {},
            to: { circular: true },
        },
        {
            name: 'domain-depends-only-on-itself',
            comment: 'The domain is the centre of the hexagon: no use case, adapter, package or Node module.',
            severity: 'error',
            from: { path: '^src/domain/' },
            to: { pathNot: '^src/domain/' },
        },
        {
            name: 'application-depends-only-on-itself-and-domain',
            comment: 'Use cases speak to the outside only through their ports, never through an adapter or a package.',
            severity: 'error',
            from: { path: '^src/application/' },
            to: { pathNot: '^src/(application|domain)/' },
        },
        {
            name: 'adapters-do-not-know-each-other',
            comment: 'Only the composition root connects two adapters.',
            severity: 'error',
            from: { path: '^src/adapters/(inbound|outbound)/([^/]+)/' },
            to: { path: '^src/adapters/', pathNot: '^src/adapters/$1/$2/' },
        },
        {
            name: 'nothing-imports-the-composition-root',
            severity: 'error',
            from: {},
            to: { path: '^src/main\\.ts$' },
        },
    ],
    options: {
        tsPreCompilationDeps: true,
        doNotFollow: { path: 'node_modules' },
        exclude: { path: '(^|/)(coverage|dist|node_modules)/' },
    },
}
