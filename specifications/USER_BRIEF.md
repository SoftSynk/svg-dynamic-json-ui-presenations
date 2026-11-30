# Master Prompt: SVG-Based Dynamic Visual Presentation System — Architecture, Design & Implementation Blueprint

## 1. Role & Objective

Act as a Senior Principal Engineer, Systems Architect, Design Systems Architect, and Creative Technologist with deep expertise in frontend engineering, SVG rendering, data-driven visualization, and presentation design.

Create a comprehensive, production-grade technical and design specification package for building a **JSON-driven, SVG-based dynamic visual presentation system** that closely matches the visual quality, design language, aesthetic, feel, and experience of the provided references.

The package must be sufficiently detailed, structured, and implementation-ready to be handed directly to OpenAI Codex, enabling it to autonomously build the complete application end-to-end with minimal human intervention.

## 2. Core Scope

The system must focus exclusively on visual presentation, design, and dynamic rendering using structured JSON input.

- No LLM integration.
- No AI generation pipelines.
- No model inference or prompt engineering.
- No dependency on AI services.
- Deterministic, reusable, and extensible rendering architecture.
- Public, open-source packages, libraries, and frameworks may be used where appropriate.

The core objective is to transform structured JSON data into visually sophisticated, responsive, and consistent SVG-based presentations.

## 3. System Architecture

Define the complete technical architecture, including:

- High-level and low-level system architecture.
- Frontend architecture and recommended technology stack.
- SVG rendering engine.
- JSON-to-visual transformation pipeline.
- Component and template registry.
- Dynamic layout and composition engine.
- Design token management.
- Responsive rendering and scaling mechanisms.
- Data validation and schema management.
- State management.
- Rendering lifecycle.
- Extensibility and plugin architecture.
- Error handling and fallback strategies.
- Performance optimization and caching.
- Accessibility and browser compatibility.
- Testing, build, deployment, and maintenance strategies.

Include architecture diagrams, data flow diagrams, technical decisions, implementation patterns, and clear separation of responsibilities.

## 4. Complete Design System

Develop a comprehensive visual design system that establishes a consistent, premium-quality presentation experience.

Include:

- Visual design principles and creative direction.
- Typography system and hierarchy.
- Color palettes and semantic colors.
- Spacing and sizing systems.
- Grid and alignment systems.
- Borders, radii, shadows, gradients, and visual effects.
- Iconography and illustration guidelines.
- Design tokens in machine-readable JSON.
- Component anatomy and composition rules.
- Visual hierarchy and information density.
- Responsive design behavior.
- Light and dark theme support.
- Data visualization guidelines.
- Animation and transition guidelines.
- Content overflow, wrapping, and truncation rules.
- Visual quality standards and anti-patterns.

Analyze the provided visual references and translate their design language into explicit, reusable design rules rather than relying on subjective descriptions.

## 5. JSON Schema & Rendering Contracts

Design a robust, versioned JSON specification that serves as the primary input contract for the presentation engine.

Include:

- Complete JSON schemas.
- Presentation-level, slide-level, layout-level, and component-level contracts.
- Component properties and configuration options.
- Styling and theme overrides.
- Layout constraints and positioning.
- Data binding mechanisms.
- Default values and inheritance rules.
- Schema validation and normalization.
- Error and fallback behavior.
- Schema versioning and backward compatibility.
- Comprehensive valid and invalid JSON examples.

Clearly document how every supported JSON property maps to the corresponding visual output.

## 6. Template & Component Library

Create an extensive library of reusable SVG-based visual components, layouts, and presentation templates.

Cover common presentation patterns, including:

- Titles, headings, and text compositions.
- Cards and information panels.
- KPI and metric visualizations.
- Charts and graphs.
- Comparison layouts.
- Tables and structured data.
- Timelines and roadmaps.
- Process flows and diagrams.
- Hierarchies and relationship diagrams.
- Dashboards and analytical layouts.
- Feature showcases.
- Editorial and storytelling layouts.
- Hero compositions.
- Multi-column and grid-based layouts.
- Summary and executive overview slides.

For each template and component, provide:

- Purpose and recommended use cases.
- Visual anatomy.
- Reference SVG.
- JSON input example.
- Supported properties.
- Layout and styling rules.
- Responsive behavior.
- Composition constraints.
- Expected rendering output.
- Edge cases and acceptance criteria.

## 7. Reference SVGs & Example Presentations

Provide a substantial collection of actual, valid, browser-renderable SVG reference files demonstrating the intended visual quality and rendering capabilities.

Include multiple complete example presentations with:

- Source JSON files.
- Corresponding expected SVG outputs.
- Layout specifications.
- Component configurations.
- Design token usage.
- Rendering explanations.
- Visual acceptance criteria.

Ensure the examples demonstrate different content types, complexity levels, layouts, and presentation styles.

The reference SVGs must serve as concrete implementation targets and visual regression testing fixtures.

## 8. Browser-Based Interactive Playground

Specify a fully functional browser-based playground that allows developers and designers to test the rendering system interactively.

The playground should support:

- Live JSON editing with syntax highlighting.
- Real-time SVG rendering and preview.
- JSON schema validation and error reporting.
- Built-in example presentations.
- Template and component browsing.
- Theme and design token customization.
- Viewport and aspect ratio controls.
- Responsive preview.
- SVG source inspection.
- SVG and PNG export.
- JSON import and export.
- Side-by-side reference and rendered output comparison.
- Debugging and layout inspection tools.
- Reset and restore functionality.

Prioritize a clean, intuitive, developer-friendly interface with a high-quality visual experience.

## 9. Development & Implementation Plan

Provide a complete, sequential implementation roadmap that Codex can execute autonomously.

Include:

- Project initialization and repository setup.
- Recommended dependencies and technology choices with rationale.
- Folder and module architecture.
- Coding conventions and engineering standards.
- Implementation phases and milestones.
- Granular, actionable development tasks.
- Task dependencies and execution order.
- Component implementation specifications.
- Integration instructions.
- Unit, integration, end-to-end, and visual regression testing.
- Performance benchmarks.
- Definition of done for every major module.
- Acceptance criteria.
- Build and deployment instructions.
- Final system verification checklist.

Identify architectural risks, technical constraints, edge cases, and recommended mitigation strategies.

Avoid leaving critical technical or design decisions unresolved.

## 10. Codex Autonomous Implementation Instructions

Include a dedicated `AGENTS.md` and implementation guidance specifically optimized for autonomous coding agents.

Define:

- Project objectives and non-negotiable requirements.
- Architectural boundaries.
- Source-of-truth hierarchy.
- Implementation priorities.
- Mandatory coding and design standards.
- File organization conventions.
- Dependency management policies.
- Testing and verification requirements.
- Rules for resolving ambiguity and specification conflicts.
- Self-review and quality assurance procedures.
- Completion criteria.

Ensure Codex can systematically implement, test, debug, and validate the application without needing to infer essential requirements.

Do not rely on vague instructions such as “make it beautiful” or “make it production-ready.” Translate every major requirement into concrete specifications and verifiable acceptance criteria.

## 11. Deliverable Structure

Package all documentation, specifications, schemas, reference assets, examples, and implementation instructions into a single downloadable ZIP archive.

Use a professional, logically organized folder structure similar to:

```text
visual-presentation-system/
├── README.md
├── AGENTS.md
├── MASTER_SPECIFICATION.md
├── architecture/
├── design-system/
│   ├── guidelines/
│   ├── tokens/
│   └── themes/
├── specifications/
├── schemas/
├── rendering-engine/
├── frontend/
├── layout-engine/
├── components/
├── templates/
├── reference-assets/
│   ├── svg/
│   ├── icons/
│   └── illustrations/
├── examples/
│   ├── json/
│   ├── svg/
│   └── presentations/
├── playground/
├── development/
│   ├── roadmap/
│   ├── implementation-tasks/
│   └── engineering-standards/
├── testing/
├── deployment/
├── quality-assurance/
└── checklists/
```

Expand or refine this structure wherever necessary to improve maintainability, discoverability, and implementation clarity.

All documentation should be provided as well-structured Markdown files. Machine-readable specifications should use appropriate formats such as JSON, JSON Schema, and SVG.

## 12. Quality Requirements

The proposed system must be:

- Production-grade.
- Visually sophisticated.
- Deterministic and predictable.
- Modular and maintainable.
- Highly extensible.
- Type-safe and schema-driven.
- Responsive and performant.
- Accessible.
- Browser-compatible.
- Thoroughly documented.
- Independently testable.
- Free from unnecessary architectural complexity and vendor lock-in.

Favor proven open-source technologies, clear architectural boundaries, composable primitives, and long-term maintainability over unnecessary custom engineering.

## 13. Final Expected Outcome

The final deliverable is not merely a conceptual architecture document. It is a **complete, self-contained engineering and design blueprint, implementation specification, reference asset library, and autonomous development handover package.**

After providing the ZIP archive to Codex, the expected result of implementing its contents is a complete, working application that can:

1. Accept structured JSON presentation input.
2. Validate and normalize the input.
3. Dynamically compose visual elements and layouts.
4. Render high-quality SVG-based presentations.
5. Support reusable templates, components, themes, and design tokens.
6. Run locally in a browser.
7. Provide an interactive playground with multiple working example presentations.
8. Export rendered visual assets.
9. Be extended with new components and templates without modifying the core rendering engine.

Before packaging the deliverables, perform a comprehensive cross-document consistency review, schema validation, SVG validity check, architecture review, and implementation-readiness assessment.

Ensure there are no missing files, broken references, contradictory specifications, undefined critical behaviors, or unnecessary placeholders.

**Deliver the complete, organized, implementation-ready ZIP archive—not merely a description of its contents.**

The ultimate goal is to create a robust foundation for a world-class, JSON-driven visual presentation engine that Codex can build autonomously from specification to functional application.
