const React = require('react');

exports.Button = ({ tone = 'plain', children, ...rest }) =>
    React.createElement('button', { className: `ui-button ui-button--${tone}`, ...rest }, children);

exports.Label = ({ children }) => React.createElement('span', { className: 'ui-label' }, children);

exports.Toggle = ({ children }) => {
    const [open, setOpen] = React.useState(false);
    return React.createElement('div', { className: open ? 'ui-toggle ui-toggle--open' : 'ui-toggle', onClick: () => setOpen(!open) }, children);
};
