/** A camelCase name in kebab-case, worked out by the compiler too: `CamelToKebabCase<'tooManyAttempts'>` is `'too-many-attempts'`. */
export type CamelToKebabCase<Name extends string> = Name extends `${infer First}${infer Rest}`
    ? `${First extends Lowercase<First> ? First : `-${Lowercase<First>}`}${CamelToKebabCase<Rest>}`
    : Name

/** `tooManyAttempts` → `too-many-attempts`, keeping the literal type, so the result can still be checked against a contract. */
export function convertCamelToKebabCase<Name extends string>(camelCaseName: Name): CamelToKebabCase<Name> {
    return camelCaseName.replace(/[A-Z]/g, (capital) => `-${capital.toLowerCase()}`) as CamelToKebabCase<Name>
}

/** `{ name: { code: 'name-in-kebab-case' } }` for each name: every code is written once, as the name that holds it. */
export type CodesNamed<Names extends string> = { readonly [Name in Names]: Readonly<{ code: CamelToKebabCase<Name> }> }

/** Builds a catalog of failures from their names alone. */
export function codesNamed<const Names extends readonly string[]>(...names: Names): CodesNamed<Names[number]> {
    return Object.fromEntries(names.map((name) => [name, { code: convertCamelToKebabCase(name) }])) as CodesNamed<Names[number]>
}

/** `{ name: 'name-in-kebab-case' }` for each name: for values that are a code alone, such as the field rules. */
export type KebabCaseNamed<Names extends string> = { readonly [Name in Names]: CamelToKebabCase<Name> }

/** Builds a catalog of codes from their names alone. */
export function kebabCaseNamed<const Names extends readonly string[]>(...names: Names): KebabCaseNamed<Names[number]> {
    return Object.fromEntries(names.map((name) => [name, convertCamelToKebabCase(name)])) as KebabCaseNamed<Names[number]>
}
