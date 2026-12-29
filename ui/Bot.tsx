// The sparkle that marks the assistant's work: one colour (follows the text), so it sits quietly
// in a blue button or a menu link. Hidden from screen readers: the words around it already say
// "assistant". Used sparingly: the menu link, the Suggest button and the suggestions heading.
export function Bot() {
  return (
    <svg
      aria-hidden
      data-icon="assistant"
      viewBox="0 0 24 24"
      width="1.1em"
      height="1.1em"
      fill="currentColor"
      style={{ marginRight: 6, verticalAlign: '-0.15em', flexShrink: 0 }}
    >
      <path d="M10 4c.7 5 4 8.3 9 9-5 .7-8.3 4-9 9-.7-5-4-8.3-9-9 5-.7 8.3-4 9-9z" />
      <path d="M19 1c.3 1.8 1.2 2.7 3 3-1.8.3-2.7 1.2-3 3-.3-1.8-1.2-2.7-3-3 1.8-.3 2.7-1.2 3-3z" />
    </svg>
  )
}

// A line-drawn robot for the assistant itself (the menu link); the sparkle marks what it suggests.
export function Robot() {
  return (
    <svg
      aria-hidden
      data-icon="robot"
      viewBox="0 0 24 24"
      width="1.15em"
      height="1.15em"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ marginRight: 6, verticalAlign: '-0.18em', flexShrink: 0 }}
    >
      <path d="M12 2.5v3" />
      <circle cx="12" cy="2.5" r="0.6" fill="currentColor" />
      <rect x="4" y="5.5" width="16" height="13" rx="4" />
      <path d="M2 10.5v4M22 10.5v4M9.5 15.5h5" />
      <circle cx="9" cy="11" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="15" cy="11" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  )
}
