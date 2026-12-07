# Lógica: "Sobre" em blocos e textos dos serviços

## Por que existe

`institution.about` é uma única string no JSON e no esquema (Pydantic e TypeScript), e o `site-sha256` cobre esse valor. Para exibir "frase de abertura + dois parágrafos" **sem campo novo**, o texto usa linha em branco (`\n\n`) como separador de blocos. Servidor (`seo.py`) e React precisam dividir **do mesmo jeito**.

## Regra (idêntica nos dois lados)

```text
about_blocks(about: string) -> string[]:
    blocks = about dividido por qualquer sequência de 2+ quebras de linha (\n{2,})
    cada bloco: trim (e \r\n tratado como \n antes de dividir)
    descarta blocos vazios
    return blocks
```

Renderização:

- `blocks.length >= 2`: o **primeiro** vira `<p class="about-kicker">`; cada um dos demais vira `<p class="lead">`, na ordem.
- `blocks.length <= 1`: um único `<p class="lead">` com o texto (comportamento atual; vale para a fixture da 001, para textos de teste e para o fallback "Estamos preparando…").
- O `pending-label` ("Texto institucional aguardando validação.") continua só quando `about` está vazio.

Assinaturas:

```ts
// frontend/src/features/landing/aboutBlocks.ts
export function aboutBlocks(about: string): string[];
```

```python
# backend/app/seo.py
def about_blocks(about: str) -> list[str]: ...
```

O espelho é verificado em `test_seo.py`: o `shell_html` com o `about` real do preview contém os três blocos como `<p>` separados, e o texto do React vem de `aboutBlocks` (teste unitário com a mesma entrada e a mesma lista de saída).

## Texto aprovado do "Sobre" (valor de `institution.about`, nos dois JSONs)

```text
Cuidado especializado, acolhimento humanizado.

Acreditamos que cada idoso possui uma história, necessidades e particularidades que devem ser respeitadas. Por isso, oferecemos assistência individualizada, com uma equipe multidisciplinar capacitada, preparada para promover saúde, autonomia, segurança e bem-estar.

Unimos conhecimento profissional, atenção e carinho para proporcionar qualidade de vida aos nossos residentes e tranquilidade aos seus familiares.
```

No JSON, a string usa `\n\n` entre os blocos. Os mesmos três blocos estão fixados em `ABOUT_BLOCKS` no contrato 005.

## Serviços: forma e normalização

Forma, igual em `ServicesSection.tsx` e em `seo.SERVICES`:

```ts
{ id: string; title: string; intro: string; items: string[]; closing: string[] }
```

Marcação do `.service-body` (a classe nova é só gancho de CSS):

```html
<div class="service-body">
  <p class="service-intro">{intro}</p>
  <p class="service-label">O que oferecemos:</p>   <!-- texto fixo no código -->
  <ul>{items}</ul>
  <p class="service-closing">{closing[0]}</p>      <!-- um <p> por item de closing -->
</div>
```

Textos exatos: são os de `SERVICES` no contrato 005 (fonte da verdade para o executor). Normalização já decidida na entrevista:

- Itens terminam em `;`, o último em `.`, todos com maiúscula inicial.
- Moradia temporária: sem o item solto "administração de medicamentos"; fica só "Cuidados pessoais e administração de medicamentos;".
- Day Use: "Administração de medicamentos;" como segundo item.
- Nome do serviço: "Moradia temporária" (id `moradia-temporaria`).
- Day Use: `id="day-use"` do item **não** é necessário (o `details` não carrega id hoje); não criar.

## Comparação servidor × React

`test_seo.py` já compara `title`, resumo e itens contra o fonte React sem espaços. Estender para `intro` e cada `closing`, e o rótulo "O que oferecemos:" (constante `SERVICES_LABEL` em `seo.py`). Contagem esperada na casca: 3 `details`, 1 `open`, 3 `name="servicos"`.
