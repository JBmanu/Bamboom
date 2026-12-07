import { SUPPORTED_LANGUAGES } from '@bamboom/common'
import { describe, expect, it } from 'vitest'
import { identityTranslators } from '../utils/identityTranslators.ts'

describe('identityTranslators', () => {
    it('has a vocabulary for every supported language', () => {
        // With no translators found, the looping tests would pass checking nothing.
        expect(identityTranslators.map(({ language }) => language).sort()).toEqual([...SUPPORTED_LANGUAGES].sort())
    })
})
