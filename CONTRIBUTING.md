# Contributing

To report a rendering problem, include the smallest presentation JSON that shows it, the slide, preview width, theme, browser, and what you expected. Use sample data in public issues. For a feature request, describe the presentation you want to make and where the existing components fall short.

## Work on the project

Use Node.js 22.12 or newer. From the repository root run:

```sh
npm run check
npm ci --prefix frontend
npm --prefix frontend run dev
```

The renderer lives in `rendering-engine/`, the editor in `frontend/`, and the Claude Code integration in `claude-code/`. For a component change, start with [the registry](components/registry.json), update rendering and transcript behavior, then regenerate the contract and fixtures. Include a minimal example or regression check and inspect the result at narrow and desktop widths.

Describe how you verified a pull request. Include a before-and-after image for a visible change. The [testing guide](testing/README.md) lists the commands for browser, accessibility, and export checks. The [engineering audit](docs/reports/audit-codebase.md) records the candidate findings and verification. The [refactoring plan](docs/plans/refactor.md) maps them to acceptance criteria.
