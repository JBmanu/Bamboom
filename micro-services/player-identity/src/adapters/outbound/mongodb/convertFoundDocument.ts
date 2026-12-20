/** `findOne` answers `null` when nothing is found; the domain says it with `undefined` (standard, «Stile»). */
export function convertFoundDocument<Document, Value>(document: Document | null, convertDocument: (document: Document) => Value): Value | undefined {
    return document === null ? undefined : convertDocument(document)
}
