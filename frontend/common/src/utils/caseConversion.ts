/** `player-identity` → `playerIdentity`: a name written with dashes, as code names it. */
export const convertKebabToCamelCase = (kebabCase: string) => kebabCase.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase())

/** `playerIdentity` → `player-identity`: a name of the code, as files, URLs and contracts write it. */
export const convertCamelToKebabCase = (camelCase: string) => camelCase.replace(/[A-Z]/g, (capital) => `-${capital.toLowerCase()}`)
