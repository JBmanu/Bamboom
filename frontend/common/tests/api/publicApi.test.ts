import { describe, expect, it } from 'vitest'
import * as common from '../../src'

describe('the public API', () => {
    it.each([
        'VIcon',
        'VModal',
        'VLayer',
        'VBanner',
        'VButton',
        'VSpinner',
        'VPicture',
        'VTextField',
        'ThemeToggle',
        'VPasswordField',
        'VStrengthMeter',
        'VStepTransition',
        'VExplosionBurst',
        'LanguageSwitcher',
        'VCollapseTransition',
        'convertKebabToCamelCase',
        'convertCamelToKebabCase',
        'AccountIcon',
        'EmailFieldIcon',
        'GoogleLogoIcon',
        'LoginHintArrowIcon',
        'PasswordFieldIcon',
        'ResetCodeFieldIcon',
        'SaveNewPasswordIcon',
        'SendCodeIcon',
        'SubmitIcon'
    ])('exports %s', (name) => {
        expect(common).toHaveProperty(name)
    })
})
