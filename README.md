# Erling

Erling renders React design-system components in WordPress without running Node on the server.
A build step compiles every `Component::render()` call in your PHP into a static PHP part, and at
runtime the part only fills in the values that change.

## How it works

1. Your PHP or Blade templates call components with `Component::render('<package>/<Component>', [props])`.
2. `erling compile` finds those calls, renders each component once with React, and writes
   `parts/<name>.php` with holes for the runtime values, plus one stylesheet per package.
3. At runtime, `Component::render()` echoes the part that belongs to the call and enqueues its
   stylesheet. The server needs neither Node nor React.
4. A component that holds state or handles events becomes an island: the part renders its markup,
   and a small script has the real component take over that markup in the browser when it nears the viewport.

## Requirements

- PHP 8.3 or newer, in WordPress: the parts use WordPress's escaping and enqueue functions.
- For the build: Node 20.6 or newer, with React 18 or newer and the component packages installed
  in your project.

## Installation

```sh
composer require achttienvijftien/erling
```

The build runs from the Composer package; it needs no npm install of its own.

## Usage

```php
use AchttienVijftien\Erling\Component;

Component::render('@nl-design-system-candidate/paragraph-react/Paragraph', [
    'className' => 'owc-zaken-empty',
    'children' => fn() => $message,
]);
```

What a prop value becomes:

| Prop value | In the part |
| --- | --- |
| A literal: string, number, boolean or array | Compiled into the markup. |
| `fn() => $value` | A hole, escaped with `esc_html()`, or with `esc_url()` where it is the address in an attribute such as `href` or `src`. |
| `Component::html(fn() => $html)` | A hole, filtered with `wp_kses_post()`. |
| `Component::raw(fn() => $markup)` | A hole echoed as it is, only for markup the build generated, such as `Component::icon()`. |
| `Component::slot(function () { … })` | A hole where the closure echoes its own markup, usually more `Component::render()` calls. |
| `Component::optional(fn() => $value)` | A hole, also around `html` or `raw`, and one part without the prop for when the value is empty. |
| `Component::enum(['a', 'b'], $value)` | One part per value; the current one is picked at runtime. |
| `...Component::when($condition, [props], [props])` | One part per group of props; the current one is picked at runtime. |
| `['<package>/<Component>', [props], ...children]` | A nested element, compiled into the same part. |

`esc_url()` empties an address with a protocol WordPress doesn't allow, such as `javascript:` or `data:`, and puts
`http://` before one that has no protocol and doesn't start with `/`, `#` or `?`.

The build reads calls without running them, so:

- the component name and the props array are written out in the call;
- in a Blade template, the call goes in a `@php` block or a `@php(...)` statement, not in `{{ }}`,
  `{!! !!}` or the arguments of another directive;
- `html`, `raw` and `slot` take a closure or arrow function written in the call;
- `enum` takes a list of literal values;
- a hole's value can't change the markup around it: use `optional` for a value that can be
  empty, and `enum` or `when` for other props that change the structure. The build checks
  this with sample values;
- an island gets its runtime values as text. Content from `html`, `raw` and `slot` sits in an `<erling-slot>`
  element there, which React leaves alone. An address the component doesn't show at first is only
  escaped as a URL when its prop has a name such as `href` or `src`.

The build stops with an error naming the call when one of these doesn't hold.

## Build

```sh
node vendor/achttienvijftien/erling/bin/cli.mjs compile --root src --parts parts
```

| Flag | Default | Meaning |
| --- | --- | --- |
| `--root <dir>` | current directory | Where to find calls, in `.php` files including Blade templates. |
| `--parts <dir>` | `<root>/parts` | Where to write the parts and stylesheets. |
| `--exclude <dir>` | | A directory under the root to skip; repeatable. |
| `--engine <class>` | | A PHP class that reads another template language; repeatable. |
| `--modules <dir>` | current directory | Where the component packages and React are installed. |
| `--entry <file>` | | Where to write the browser entry for islands. |
| `--handle <name>` | `erling-islands` | The script handle that parts with islands enqueue. |

A compile removes the parts an earlier run wrote that no call uses any more. Commit the parts with
your code, or run the build when you deploy.

A new minor version of Erling, such as 0.2 after 0.1, can name the parts differently, so compile again
after updating to one. A patch release never does.

The other commands:

- `icons --source <module.js> --out <file.php>` renders the icon components a module exports into a
  PHP map for `Component::icon()`.
- `extract --root <dir>` prints the calls it finds as JSON, which helps when a call isn't picked up.

### Other template languages

The build reads PHP and Blade. For another language, write a class that implements
`AchttienVijftien\Erling\Extract\Templating\Engine`, make sure Composer can load it, and pass its name
as `--engine 'App\Latte'`:

- `supports($file)` tells whether a file is a template in that language, usually by its extension;
- `toPhp($template)` returns PHP source that makes the same `Component` calls, each on its own line in
  the template so that errors name the right one, and throws a `Rejected` for a call it can't read.

Your engine goes before the built-in ones, so it can also take over their files.

## WordPress

- Parts are looked up in `parts/` of the active theme and its parent theme. A plugin adds its own
  parts directory with the `erling/locations` filter:

  ```php
  add_filter('erling/locations', fn(array $locations) => [...$locations, __DIR__ . '/parts']);
  ```

- `Component::render()` enqueues the stylesheet of each package it renders. The handle is the
  package name with an `erling-` prefix, without the `@` and with `-` for `/`, such as
  `erling-gemeente-denhaag-tab`. When a theme and a plugin ship different versions of a package, both
  stylesheets load, the second with its version after the handle. Rules they share still affect each
  other, so keep the versions on one site the same where you can.
- An id that a component makes with React's `useId()` or as a random UUID becomes a new one from `wp_unique_id()` each time the
  part is rendered, so it stays unique on the page.
- `Component::style('<package>')` enqueues a package's stylesheet for markup you write yourself.
- For islands, build the `--entry` file with your own bundler and register the result under the
  `--handle` name. Bundle React with it, instead of using the copy WordPress includes:
  `@wordpress/scripts` leaves out `react` and `react-dom` but not `react-dom/client`, and with React 19
  installed that mixes two copies, which breaks the islands. `WP_NO_EXTERNALS` makes it bundle all of
  React:

  ```sh
  WP_NO_EXTERNALS=true wp-scripts build ./resources/islands.js --output-path=build/islands
  ```

  ```php
  add_action('init', fn() => wp_register_script(
      'erling-islands',
      plugins_url('build/islands/islands.js', __FILE__),
      [],
      '1.0.0',
      ['in_footer' => true],
  ));
  ```
- A part that hasn't been built is skipped instead of breaking the page. It is logged once per
  request, and with `WP_DEBUG` on it also triggers a PHP warning.

## Development

```sh
composer install
pnpm install
pnpm test
```

## Licence

Erling is licensed under the [EUPL-1.2](LICENSE).
