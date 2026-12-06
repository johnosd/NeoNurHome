// Regras em .sdd/specs/003-landing-seo-conversao/logic/links.md.

/** `https://wa.me/<digits>` + `?text=<mensagem codificada>` quando houver mensagem. */
export function whatsappUrl(digits: string, message?: string | null): string {
  const base = `https://wa.me/${digits}`;
  const text = message?.trim();
  // encodeURIComponent, não URLSearchParams: o "+" como espaço não vale em todo cliente do wa.me.
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

/** `tel:+<E.164>` derivado do rótulo exibido, ou null quando não for telefone brasileiro válido. */
export function telHref(phoneLabel: string | null): string | null {
  const digits = (phoneLabel ?? '').replace(/\D/g, '');
  if (/^[1-9][0-9]{9,10}$/.test(digits)) return `tel:+55${digits}`;
  if (/^55[1-9][0-9]{9,10}$/.test(digits)) return `tel:+${digits}`;
  return null;
}
