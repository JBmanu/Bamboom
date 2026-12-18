/** Characters as the contract counts them (JSON Schema): an emoji is one, not the two UTF-16 units of `length`. */
export function countCodePoints(text: string): number {
    return [...text].length
}
