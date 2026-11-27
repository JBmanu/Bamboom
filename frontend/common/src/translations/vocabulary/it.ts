// `satisfies`, not a typed constant: the Vite i18n plugin only accepts an object literal as default export.
import type en from './en'

export default {
    theme: {
        label: 'Tema',
        system: 'Sistema',
        light: 'Chiaro',
        dark: 'Scuro',
        switch: 'Tema: {current}. Passa a {next}'
    },
    language: {
        label: 'Lingua',
        current: 'Lingua: {name}, {code}',
        names: { en: 'English', it: 'Italiano' }
    },
    spinner: { loading: 'Caricamento…' },
    password: { show: 'Mostra password' },
    modal: { close: 'Chiudi' }
} satisfies typeof en
