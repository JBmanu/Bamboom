import type { MailLanguage } from '../../../application/ports/outbound/mailer.ts'
import { RESET_CODE_LIFETIME } from '../../../domain/password-reset/passwordReset.ts'
import type { ResetCode } from '../../../domain/password-reset/resetCode.ts'
import { MILLISECONDS_IN_A_SECOND } from '../../../domain/shared/time.ts'

export type MailText = Readonly<{ subject: string; text: string }>

/** Taken from the domain, so the mail never promises a time the code does not last. */
const CODE_LIFETIME_IN_MINUTES = RESET_CODE_LIFETIME / (60 * MILLISECONDS_IN_A_SECOND)

/**
 * The mail of the reset code in each language: a `Record` makes the compiler ask for a text as soon as a language is added.
 * Plain text only: nothing to render, nothing to click, so no link can be faked inside it.
 */
export const resetCodeMailTexts: Record<MailLanguage, (code: ResetCode) => MailText> = {
    en: (code) => ({
        subject: `${code} is your Bamboom reset code`,
        text: [
            `Your code to choose a new Bamboom password is ${code}.`,
            `It works for ${CODE_LIFETIME_IN_MINUTES} minutes.`,
            'If you did not ask for it, ignore this mail: your password stays the same.',
        ].join('\n\n'),
    }),
    it: (code) => ({
        subject: `${code} è il tuo codice di recupero di Bamboom`,
        text: [
            `Il tuo codice per scegliere una nuova password di Bamboom è ${code}.`,
            `Vale ${CODE_LIFETIME_IN_MINUTES} minuti.`,
            'Se non l’hai chiesto tu, ignora questa mail: la tua password non cambia.',
        ].join('\n\n'),
    }),
}
