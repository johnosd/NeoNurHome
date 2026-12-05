export function ArrowIcon({
  direction = 'right',
}: {
  direction?: 'right' | 'down' | 'diagonal';
}) {
  const paths = {
    right: 'M3 8h10M8 3l5 5-5 5',
    down: 'M8 3v10M3 8l5 5 5-5',
    diagonal: 'M4 12l8-8M4 4h8v8',
  };
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={paths[direction]} />
    </svg>
  );
}
