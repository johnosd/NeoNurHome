export function WhatsAppFloat({ href }: { href: string }) {
  return (
    <a
      className="whatsapp-float"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      data-cta="floating"
    >
      <svg
        width="28"
        height="28"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        <path d="M12 3.2a8.8 8.8 0 0 0-7.55 13.33L3.2 20.8l4.38-1.15A8.8 8.8 0 1 0 12 3.2Z" />
        <path d="M9.2 8.6c.2-.4.5-.4.8-.4l.5 1.2c-.1.4-.5.7-.5 1 .5 1.1 1.4 2 2.5 2.5.3 0 .6-.4 1-.5l1.2.5c0 .3 0 .6-.4.9-.5.5-1.3.6-2.2.2a8 8 0 0 1-3.6-3.4c-.3-.8-.2-1.5.7-2Z" />
      </svg>
      <span className="visually-hidden">Abrir conversa no WhatsApp</span>
    </a>
  );
}
