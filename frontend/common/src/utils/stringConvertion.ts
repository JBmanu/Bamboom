export const toCamelCase = (kebabCase: string) => kebabCase.replace(/-(\w)/g, (_, letter: string) => letter.toUpperCase())
export const toKebabCase = (camelCase: string) => camelCase.replace(/[A-Z]/g, (capital) => `-${capital.toLowerCase()}`)
