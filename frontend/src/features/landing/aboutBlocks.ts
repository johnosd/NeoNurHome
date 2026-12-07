// Divide `institution.about` em blocos separados por linha em branco. A mesma regra vive em
// backend/app/seo.py (about_blocks): `test_seo.py` compara os dois lados.
export function aboutBlocks(about: string): string[] {
  return about
    .split(/(?:\r?\n){2,}/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);
}
