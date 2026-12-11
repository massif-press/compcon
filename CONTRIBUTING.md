# Contributing to COMP/CON

Thank you for your interest in contributing to COMP/CON, the official digital toolset for the [LANCER TTRPG](https://massif-press.itch.io/corebook-pdf-free). This document covers everything you need to get started as a contributor.

---

## Table of Contents

- [Code of Conduct](#code-of-conduct)
- [What We're Looking For](#what-were-looking-for)
- [Before You Start](#before-you-start)
- [Setting Up Your Development Environment](#setting-up-your-development-environment)
- [Project Structure](#project-structure)
- [Development Workflow](#development-workflow)
- [Testing](#testing)
  - [Lancer Rules Testing](#lancer-rules-testing)
- [Coding Standards](#coding-standards)
- [Submitting a Pull Request](#submitting-a-pull-request)
- [Reporting Bugs](#reporting-bugs)

---

## Code of Conduct

This project follows the [Contributor Covenant v1.4](CODE_OF_CONDUCT.md).

---

## What We're Looking For

- Bug fixes, especially regressions, data-loss issues, and edge cases in the pilot/mech/NPC/encounter systems
- Feature work tied to open issues or discussed in advance in the [Massif Press discussion board](https://github.com/orgs/massif-press/discussions)
- UI/UX improvements, especially related to accessibility and mobile usability
- Documentation repo wiki contributions

We are **not** currently looking for:

- Rewrites or large refactors not discussed with maintainers
- New dependencies

If you're unsure if something is in scope, create a discussion thread first.

---

## Before You Start

- Search [open issues](https://github.com/massif-press/compcon/issues) before starting.
- For anything beyond a targeted bug fix, create a discussion thread first.

---

## Setting Up Your Development Environment

### Prerequisites

- Node.js @ v.24+
- Yarn @ v.4+
- Git

### Installation

```bash
# Clone the repository
git clone https://github.com/massif-press/compcon.git
cd compcon

# Install dependencies
yarn install
```

### Running the App

```bash
# Start the dev server
yarn dev
```

The app will be available at `http://localhost:5173` by default.

Service workers are disabled in dev mode. To test PWA behavior, run `yarn build && yarn preview` instead.

---

## Project Structure

See [ARCHITECTURE.md](ARCHITECTURE.md)

---

## Development Workflow

### Branching

Branch from `dev`:

```bash
git checkout dev
git pull origin dev
git checkout -b my-feature-name
```

**please do not make PRs against `master`, this short-circuts the release process**

### Testing Your Changes

Before submitting a PR you are expected to verify:

- `yarn test` passes (see [Testing](#testing))
- The specific behavior you changed or added works as intended
- Adjacent functionality is still intact
- No new typescript errors (`yarn typecheck`)
- No new lint errors (`yarn lint:check`)
- The build succeeds (`yarn build`)

If your change touches the UI, please include screenshots in your PR.

---

## Testing

`yarn test` (watch) or `yarn test:run` (once).

### Adding a test for a domain class

1. Create `Foo.spec.ts` next to `Foo.ts`.
2. Build inputs with a factory from `src/__tests__/factories`.
3. If the class has `Serialize`/`Deserialize`, add a round-trip from `src/__tests__/roundtrip.ts` first.
4. A bug fix requires one test that fails without the fix. This is mandatory and bugfix PRs without these tests will not be accepted.

### Adding a test for a component

Component specs belong in the `component` project, which loads Vuetify, i18n, and the global component registry for you. Mount the component and query it the way a user or a screen reader would: `w.get('[role="checkbox"]')`, not via a CSS class. If the behavior is in a composable, test the composable directly.

There are two Vitest projects: `domain` (Pinia setup only) and `component` (Vuetify, i18n, global component registry). Domain tests **must not** import UI.

## Coding Standards

- All new code must be typescript. Try to avoid `any`. The linter is set at warn, and in the future will be updated to an error.
- **New components use the Composition API** (`<script setup lang="ts">`). Do not introduce new Options API components.
- Existing Options API components may be migrated to Composition API as part of related feature work, but not as standalone PRs.
- **Do not add new `dependencies` or `devDependencies` without first discussing it**

### Formatting

Configured in `.prettierrc` and `eslint.config.mjs`

Run `yarn format && yarn lint` before committing.

---

## Submitting a Pull Request

- Push your branch to your fork.
- Open a PR against `dev`.
- Fill out the PR template.
- Link the relevant issue using `Closes #<number>`.
- Add screenshots for UI changes.
- If this PR fixes a bug, it must include a test that fails against the `dev` branch.

## Reporting Bugs

Use the [Bug Report](https://github.com/massif-press/compcon/issues/new?template=bug_report.yml) issue template.

Include:

- COMP/CON version
- Browser and version
- Affected area (Pilot, Compendium, Encounter, NPC Builder, Active Mode, Content Packs, Cloud Sync)
- Steps to reproduce
- Expected vs actual behavior
- Screenshots or console errors if relevant

> **Data loss bugs are high priority.** If you've found a way to corrupt or lose pilot/encounter data, report it immediately and mention it in the title.

## Help

[Massif Press Discussion Board](https://github.com/orgs/massif-press/discussions)
[LANCER Discord](https://discord.gg/rwcpzsU)

---

_COMP/CON is released under the [GNU General Public License v3](LICENSE)._
