# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.0] - 2026-12-23

After updating, compile the parts again and rebuild the script of your interactive components. Deploy both together
with this version: a part that was compiled with 0.1 can have a name that 0.2 doesn't look for, and is then missing
from the page.

### Added

- `Component::optional()`, which leaves out a prop when its value is empty.
- Runtime values and content from the server in interactive components: closures, `Component::html()`,
  `Component::raw()` and `Component::slot()`.
- The `--engine` flag, for a class that reads another template language than PHP and Blade.

### Changed

- The same props give the same part, whatever order they are written in, which changes the names of parts.
- A runtime value is escaped with `esc_url()` where it is the address in an attribute such as `href` or `src`, which
  empties an address with a protocol WordPress doesn't allow.
- An interactive component takes over the markup from the server instead of replacing it, so what a visitor already
  did in it is kept.
- The build stops at a `Component` call in a Blade template that it can't read, such as one in `{{ }}`, instead of
  skipping it.

### Fixed

- The stylesheet of a package that is only used inside another component is loaded.
- Both stylesheets are loaded when a theme and a plugin ship different versions of a package.
- The css file that a package names in its `package.json` is found.
- An id that a component makes itself, with `useId()` or as a random UUID, is unique in every rendered copy.
- A runtime value is the same in every place where a component prints it.
- `@use` imports in Blade templates are read.
- A part with a decimal number is found, whatever `serialize_precision` PHP is set to.
- The script of interactive components finds Erling's runtime where Composer installed it.
- The directory of the `--entry` file is created when it doesn't exist yet.

## [0.1.0] - 2026-12-18

### Added

- `Component::render()`, which prints a React component as a part that the build compiled, without Node on the server.
- `Component::html()`, `raw()` and `slot()` for runtime values that aren't plain text, and `enum()` and `when()` for
  props that change the markup.
- `Component::style()` and `Component::icon()`, for the stylesheets and icons of a design system in your own markup.
- Interactive components, which a script starts in the browser when they come near the viewport.
- The `compile`, `icons` and `extract` commands, which read PHP and Blade templates.

[unreleased]: https://github.com/achttienvijftien/erling/compare/v0.2.0...HEAD
[0.2.0]: https://github.com/achttienvijftien/erling/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/achttienvijftien/erling/releases/tag/v0.1.0
