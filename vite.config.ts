// The build every widget shares: React and Tailwind, the `@` alias, Vitest
// (jsdom), a Content Security Policy written into the built page, Grist's
// plugin API shipped next to it, and the licences of what the build ships.
// It arrives with create-grist-widget, so a fix is a dependency update.
// What the policy lets the widget reach is declared in SPEC.md (`csp:`).
import { widgetViteConfig } from "create-grist-widget/vite"

export default widgetViteConfig(import.meta.dirname)
