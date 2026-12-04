/** An object written as `{ … }` in JSON: not `null` and not an array. */
export const isPlainObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * The value of one field of a body that has not been checked yet; `undefined` when the body is not an object or lacks the field.
 * Own keys only, never `in`: a field named `constructor` must not find the prototype of the object.
 */
export const readBodyField = (body: unknown, fieldName: string): unknown =>
    isPlainObject(body) && Object.hasOwn(body, fieldName) ? body[fieldName] : undefined
