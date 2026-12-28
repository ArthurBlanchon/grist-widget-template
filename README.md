# grist-widget-template

A Grist custom widget, built with `grist-widget-sdk`.

<!-- install-url:start -->
**Install URL**, to paste into a Grist custom widget's URL field: <https://arthurblanchon.github.io/grist-widget-template/latest/>
<!-- install-url:end -->

`src/main.tsx` is one call, `mountGristWidget(entry, { dev })` from `grist-widget-sdk/app` ([reference](https://gristwidgets.com/docs/sdk/api/app)), with `entry` the module `src/app/App.tsx`. Inside Grist it renders the widget in `GristWidgetProvider` and `GristBoundary`, under the SDK's alerts, in Grist's light/dark theme. `src/components/theme-provider.tsx` re-exports its `useTheme()`, for shadcn components that need the theme in JavaScript.

Opened outside a Grist iframe, the page is never a live preview of the widget itself, since nothing there proves anything about real Grist behavior. Local `pnpm dev` shows a local-dev page pointing at the real loops: **`/demo/index.html`** on the dev server opens the widget in real Grist, running in the browser from the demo page in `public/demo/` (see below), on the dev server's own build, so edits reload in place with no Docker; and the `dev` branch's `/dev/` in a real Grist document. Any built or deployed URL (root, `/latest/`, `/dev/`, `/v<version>/`, all carrying the same build, see Deployment below) shows a release page instead: which build this is, links to every other version and channel (hover one to see when it shipped), and the URL to paste into Grist's custom widget field. Both come from the SDK and follow this widget's shadcn colors; to use your own, export `LocalDevPage` or `ReleasePage` from `src/app/App.tsx`.

When actually embedded, the widget shows connection state only when something is wrong: until Grist is connected, or if the connection is lost or fails, `GristBoundary` replaces the widget with a connecting / unavailable / error screen (the error one with a retry button); once the widget is showing, the SDK's alerts report what needs attention (column mapping, access level, a failed write…) above it. Nothing is drawn over the widget while all is well. Export your own `Alerts` component from `src/app/App.tsx` to render them differently, or `export const Alerts = null` for none. Every customisation is an export of `src/app/App.tsx`, never an edit of `src/main.tsx`: `upgrade` refuses to run over a changed `src/main.tsx`.

The widget lives in `src/app/`: `App.tsx`, and any components, hooks, helpers or assets it needs. `src/components/` (the Grist components and shadcn's) and `src/index.css` (the theme) are yours too. `src/main.tsx`, the workflows and the Vite and Oxlint config are the template's (`AGENTS.md` lists them): leave them as they are: `pnpm exec create-grist-widget upgrade`, run on `dev`, rewrites them when `create-grist-widget` is updated ([Upgrading a widget](https://gristwidgets.com/docs/cli/upgrading)).

`src/app/App.tsx` declares the widget with `defineGristWidget()` (the access it asks for, its title and description), lists its settings, and draws it: one `<WidgetFrame>`, the page every widget has, around its heart. The frame does the header, the settings, a form whose fields are chosen and ordered in the settings, saving and its refusals, a colleague's change, a document open read-only, both themes, English and French. The heart is the part you write, and here it is a list of the rows, which works on any table. What a heart is given is written under the imports of `src/components/grist/frame.tsx`; a board and a chart are in [the docs](https://gristwidgets.com/docs/cli#the-heart-of-a-widget).

- **Oxlint** (`pnpm lint`) blocks direct `grist` global usage in `src/` — use the SDK only.
- The start declares no column: it reads the ones its section shows. A widget for other people's documents adds `columns` to its declaration: until every required one is mapped, `GristBoundary` shows a "Map your columns" screen instead of the widget, and the rows then hold them under your names, each as the value its type promises.
- The components in `src/components/grist/`, `src/components/ui/` and `src/lib/grist/` are the catalog's, copied when the widget was made. `pnpm exec shadcn add https://gristwidgets.com/r/grist.json --overwrite` writes the current ones over them ([The catalog's components](https://gristwidgets.com/docs/cli#the-catalogs-components)).

Run `pnpm test`. `src/app/App.smoke.test.tsx` is the smoke test, one `smokeTestWidget(entry, { document })` call that checks the widget renders inside an emulated Grist, and that CI runs on every pull request; see `src/app/App.test.tsx` for the pattern: `renderWithGrist()` from `grist-widget-sdk/emulator/testing` runs the widget on the tables of `src/app/document.ts`, no browser or real Grist doc needed. Full guide: [Testing](https://gristwidgets.com/docs/emulator/testing).

To see the widget in a real Grist on your machine, run `pnpm demo` (it needs Docker). It starts the dev server and a Grist from a pinned Docker image, creates a document from the widget's demo data (`src/app/demo.ts`, a `GristWidgetDemo`: your tables and rows), every declared column mapped, the access the widget asks for, and prints the URL that opens it: no account, nothing leaves your machine, and edits reload in place. Ctrl-C stops both, and each run starts from a fresh document. It is real Grist, not an emulation, so it shows what `pnpm test` can't; the `dev` branch's `/dev/` preview remains the check in your own documents. `pnpm demo --port 9090` moves Grist off port 8484.

The template ships `public/demo/`, a demo page for its own widget; `pnpm demo --save` rewrites it for yours (do it once your tables differ): the same document as `pnpm demo`, opened by Grist running in the browser from static files. Commit it, and every deployed channel serves it next to the widget (`…/latest/demo/`): a link anyone can open, with no server and nothing saved. To change its data, open `public/demo/demo.grist` in any Grist, edit it, and download it back over the file.

## Deployment

A bundled GitHub Actions workflow (`.github/workflows/deploy.yml`, which runs
the `grist-widget-deploy` command of the `create-grist-widget` devDependency)
publishes this widget to **your own** GitHub Pages. Fixes to the deploy logic
arrive as updates of that devDependency. Next to the widget, every channel
serves `grist-widget.json`, its Grist manifest: name, description, access
level and columns, from the widget's declaration, in the format a
self-hosted Grist's widget list uses.

### The workflow: always develop on `dev`, release by merging to `main`

1. Commit and push to the `dev` branch (created for you at scaffold time).
   Every push auto-deploys a live preview at `/dev/` that self-reloads
   inside an open Grist document a few seconds later — paste that URL into
   a Grist doc once, then just keep pushing while you iterate.
2. Ready to publish a release? At `origin/dev`, run **`pnpm release minor`**
   (or `patch`, or `major`): it bumps `package.json`'s `version`, writes the
   `CHANGELOG.md` entry from what `dev` has that `main` doesn't, commits on
   `release/v<version>` and opens that branch's PR into `dev` (with the `gh`
   CLI; without it, it prints the link). Merge it, then open a PR from `dev`
   into `main` (the command prints its link).
3. **Merge the PR.** This is the step that actually publishes — merging to
   `main` builds immutable `/v<version>/` and updates mutable `/latest/`.

> ⚠️ **Merging without bumping the version publishes nothing.** The release
> build is idempotent — it skips whenever `package.json`'s version already
> has a matching `v<version>/` directory published, which is always true if
> you forgot to bump it (it'll match whatever's already live). The PR merges
> cleanly and CI runs "successfully," but `/latest/` silently stays exactly
> as it was. Bump the version *before* merging, not after.

After merging, keep committing to the same `dev` branch for your next round
of changes — it's the permanent working/preview branch for this widget, not
a one-off feature branch to delete and recreate. Deleting it retires `/dev/`
automatically.

> ⚠️ **Used GitHub's "Use this template" button instead of `npm create
> grist-widget`?** That path copies this repo's default branch verbatim —
> it doesn't run any of the CLI's own setup (renaming `package.json`,
> titles, etc.), and whatever version happens to be checked into the
> source repo's `package.json` (which can be well past `0.0.1`) comes along
> with it. **The moment the repo is created, GitHub's own initial push to
> `main` fires this workflow and publishes a clean `v0.0.1`** — your first
> release always resolves to `v0.0.1` regardless of what `package.json`
> says, so `/`, `/latest/`, and `/v0.0.1/` all go live right away (once
> you've done the one-time Pages setup below). You don't reset the version
> by hand: on that first release the pipeline also **rewrites
> `package.json`'s version back to `0.0.1` in the repo itself** (a commit it
> pushes to `main`/`dev`), so your *next* release naturally bumps to
> `0.0.2` instead of jumping to whatever inherited number you started with.
> If you also checked **"Include all branches"** (to get `gh-pages`/Pages
> already set up, no manual Settings step), that first release also clears
> out every leftover bit of inherited content it finds — stray
> `v<version>/` dirs, and a root/`latest/` still pointing at the *source*
> repo's own path — before writing its own. A `v<version>/` only counts as
> a genuine prior release once it carries a `showcase-meta.json` naming
> *this* repo, so on a repo with no genuine releases yet, everything else is
> provably inherited noise and gets safely replaced. On that same first
> release, the branches inherited from the source template (each one
> parentless commit, unrelated to this repo's `main`) are deleted, and `dev`
> moves to `main`'s tip: a fast-forward for a CLI scaffold, a reset only when
> `dev` is still that inherited commit. A branch made from `main` (yours, or
> an agent's), and a `dev` with commits of its own, are kept as they are:
> nothing of the widget's own work is lost. All of this only ever
> applies before your *first* genuine release — once one exists, it's
> permanently a no-op, so it's still safest to never manually re-seed
> `gh-pages` again after that point.

### Keeping it up to date

`.github/dependabot.yml` opens weekly pull requests against `dev` for your
dependencies and the workflows' GitHub Actions, and
`.github/workflows/ci.yml` lints, tests and builds every pull request.
Merge a green one into `dev`, check `/dev/` inside Grist, then release it
like any change (`pnpm release`, then merge `dev` into `main`).

`grist-widget-sdk` and `create-grist-widget` are not Dependabot's: the daily
`.github/workflows/sdk-update.yml` opens an issue when a new release is out,
at least 7 days old, tried on `dev`'s code. Then, at origin/dev, run
`pnpm exec create-grist-widget update`. It moves both packages, runs
`upgrade` for the template's own files (this pipeline, the build config),
and opens one pull request into `dev` (see
[Upgrading a widget](https://gristwidgets.com/docs/cli/upgrading)).

**One-time setup** (the workflow can't do this part for you). The repository
can be named anything but `<owner>.github.io`: that one is your account's own
Pages site, and the deploy refuses it rather than replace its home page.

1. **Settings → Pages** → Source: "Deploy from a branch" → branch `gh-pages`
   → `/ (root)`. The workflow creates the `gh-pages` branch itself the first
   time it runs (if it doesn't exist yet), but Pages needs to be pointed at
   it once.
   > ⚠️ **Not `main`.** If Pages is left on (or accidentally set to) `main`,
   > it serves this repo's raw, unbuilt source — including a script tag
   > pointing at `/src/main.tsx` — instead of the built site. The symptom is
   > a blank/black page with a 404 for `/src/main.tsx` in the browser
   > console, even though the workflow itself reports success (it pushed the
   > right build to `gh-pages`; Pages is just reading from the wrong place).
2. **Settings → Actions → General → Workflow permissions** → "Read and write
   permissions". New repos sometimes default the workflow's token to
   read-only, which would fail the push to `gh-pages` with a 403.
3. If the repo is private, set **Pages visibility to Public** — a widget
   embeds inside a Grist iframe, which needs a publicly reachable URL.
4. **After the first release**, protect the repository, with the
   [GitHub CLI](https://cli.github.com) logged in (`gh auth login`). Not
   before: the first release itself commits to `main` and moves `dev` to it
   (see above).

   ```bash
   pnpm exec create-grist-widget protect --dry-run   # what it would change
   pnpm exec create-grist-widget protect
   ```

   It creates the rulesets in `.github/rulesets/`, which a template copy
   doesn't get, turns private vulnerability reporting on and checks Pages:
   - `main`: a pull request and the `check` and `release` statuses from `ci.yml`, no force
     push, no deletion. A change then reaches `main` only through a green
     pull request (your `dev` → `main` release PR included).
   - `dev`: no force push, no deletion. Not the pull-request rule: the version
     bump before a release is pushed straight to `dev`.
   - `tags`: no tag moved or deleted.

   Each ruleset file can also be imported by hand: Settings → Rules →
   Rulesets → New ruleset → Import a ruleset. Until they're in place, each
   release warns in its run summary, and the first one opens an issue saying
   so (the workflow's token can read rulesets, not create them).

   An AI agent working on this repo acts through your GitHub account, so
   these rules can't tell it from you. They guarantee the outcome (nothing
   red reaches `main`), whoever merges.

To use the widget, paste its `/latest/` or `/v<version>/` URL into Grist's
custom widget URL field. A self-hosted Grist can also list it in its widget
picker from the `grist-widget.json` each channel serves (see Deployment
above).

