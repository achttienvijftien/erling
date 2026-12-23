const React = require('react');

const h = React.createElement;
// Taken at load like an ESM import would, so the build has to wrap the runtime before this file is read.
const { jsx } = require('react/jsx-runtime');

// Plain components: their markup does not depend on what is put in their props.

exports.Button = ({ tone = 'plain', children, ...rest }) => h('button', { className: `ui-button ui-button--${tone}`, ...rest }, children);

exports.Label = ({ children }) => h('span', { className: 'ui-label' }, children);

exports.List = ({ children }) => h('ul', { className: 'ui-list' }, children);

exports.Item = ({ children }) => h('li', { className: 'ui-item' }, children);

exports.Tagged = (props) => h('span', { 'aria-label': props['aria-label'] }, 'x');

// These print one prop in two places.

exports.Field = ({ id, children }) => h('div', null, h('label', { htmlFor: id }, children), h('input', { id }));

exports.Twice = ({ children }) => h('div', null, h('p', null, children), h('p', null, children));

// Prints one prop as an address and as text, and another behind a fixed start.
exports.Contact = ({ href, phone }) => h('p', null, h('a', { href, title: href }, href), h('a', { href: `tel:${phone}` }, 'call'));

// Leaves out its wrapper when there is nothing to put in it.
exports.Card = ({ title, body }) => h('section', null, title && h('h2', null, title), body && h('div', { className: 'ui-card' }, body, h('hr'), body));

// These make their own ids, the way form fields do.

exports.AutoField = ({ children }) => {
    const id = React.useId().replace(/:/g, '');
    return h('div', null, h('label', { htmlFor: id }, children), h('input', { id, 'aria-describedby': `${id}-hint` }), h('p', { id: `${id}-hint` }));
};

exports.ShoutedId = ({ children }) => h('p', { id: React.useId().toUpperCase() }, children);

// Islands: each holds client state, in its own body, in a child component or in a custom hook.

exports.Toggle = ({ children }) => {
    const [open, setOpen] = React.useState(false);
    return h('div', { className: open ? 'ui-toggle ui-toggle--open' : 'ui-toggle', onClick: () => setOpen(!open) }, children);
};

const Inner = () => {
    const [on] = React.useState(false);
    return h('i', null, on ? 'on' : 'off');
};

exports.Wrapper = () => h('div', { className: 'ui-wrapper' }, h(Inner));

function useFlag() {
    return React.useState(false);
}

exports.Flagged = () => {
    const [flag] = useFlag();
    return h('div', { className: 'ui-flagged' }, flag ? 'yes' : 'no');
};

exports.Signup = ({ children }) => {
    const id = React.useId();
    const [changes, setChanges] = React.useState(0);
    return h('p', { className: 'ui-signup' }, h('input', { id, type: 'checkbox', onChange: () => setChanges(changes + 1) }), h('label', { htmlFor: id }, children, ' changed ', changes));
};

// Makes its ids with a random UUID, and keeps the content of every panel on the page.
exports.Panels = ({ tabs }) => {
    const [ids] = React.useState(() => tabs.map(() => crypto.randomUUID()));
    const [current, setCurrent] = React.useState(0);
    return h('div', { className: 'ui-panels' },
        tabs.map((tab, index) => h('button', { key: index, 'aria-controls': ids[index], onClick: () => setCurrent(index) }, tab.label)),
        tabs.map((tab, index) => h('div', { key: index, id: ids[index], hidden: index !== current }, tab.body))
    );
};

// Prints its content and link only while it is open.
exports.Disclosure = ({ label, href, children }) => {
    const [open, setOpen] = React.useState(false);
    return h('div', { className: 'ui-disclosure' }, h('button', { onClick: () => setOpen(!open) }, label), open ? h('div', null, children, h('a', { href }, 'more')) : null);
};

// Islands without state: each only puts an event handler on a DOM element, through createElement or the automatic JSX runtime.

exports.Printer = ({ children }) => h('button', { onClick: () => window.print() }, children);

exports.JsxPrinter = ({ children }) => jsx('button', { onClick: () => window.print(), children });

// Components the build must refuse, because their markup depends on a runtime value or cannot live in a PHP file.

exports.Shout = ({ title }) => h('span', null, title.toUpperCase());

exports.Trimmed = ({ title }) => h('span', null, title.trim());

exports.Heading = ({ title }) => h('div', null, title && h('h2', null, title));

exports.Linked = ({ href }) => (href.startsWith('http') ? h('a', { href }, 'go') : h('span', { title: href }, 'go'));

exports.Wrapped = ({ children }) => h('ul', null, React.Children.map(children, (child) => h('li', null, child)));

exports.Php = () => h('div', { dangerouslySetInnerHTML: { __html: '<?php echo 1; ?>' } });
