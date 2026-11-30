// @ts-check

/** @param {import('react').ComponentPropsWithoutRef<'button'> & { variant?: 'primary'|'plain' }} props */
export function Button({ children, className = '', variant = 'plain', ...props }) {
  return (
    <button type="button" {...props} className={`studio-button ${className}`} data-variant={variant}>
      {children}
    </button>
  );
}

/** @param {import('react').ComponentPropsWithoutRef<'details'> & { label: string }} props */
export function Disclosure({ children, label, className = '', ...props }) {
  return (
    <details className={`disclosure ${className}`} {...props}>
      <summary>{label}</summary>
      <div className="disclosure-content">{children}</div>
    </details>
  );
}
