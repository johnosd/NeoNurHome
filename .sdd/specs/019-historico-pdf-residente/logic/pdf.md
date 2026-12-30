# PDF (019)

`pdf.render(document, *, logo: bytes | None) -> bytes` com fpdf2 2.9.0. Recebe **só** o documento
de `contracts/api.md`; não lê store nem relógio. Consultar o Context7 (`/websites/py-pdf_github_io_fpdf2`)
antes de usar a API.

- A4 **retrato** em todas as páginas (o protótipo aprovado não usa paisagem); margens ~12 mm.
- Fonte DejaVu Sans (Regular, Bold, Oblique) em `app/reports/fonts/`, com a licença ao lado: as
  fontes padrão do PDF não têm `▲ ▼ …`. Carregar pelo caminho do módulo, nunca do cwd.
- Primeira página: logo (se houver) e nome da instituição, título "Relatório do residente",
  caixas Residente (prontuário nº, "ARQUIVADO"), Período, Gerado em/por (registro profissional),
  Blocos incluídos. Demais páginas: cabeçalho curto (instituição, residente, prontuário, período).
- Rodapé em todas: "Página x de {nb}" como **um** texto, confidencialidade ("contém dados de
  saúde") e nota de autoria (texto do protótipo).
- Tabelas com `pdf.table()`: cabeçalho repetido em cada página, quebra de texto dentro da célula,
  nunca cortar. Título de seção não pode ficar sozinho no pé da página.
- `tone` vira negrito/preenchimento cinza, mas a informação está sempre no texto (FR-025).
- Uma linha de tabela não passa de 150 mm: texto mais alto continua na linha seguinte, medido pela
  largura da coluna (Phase 7).
- Nas grades a célula leva só `text` e `sub`; as notas de correção saem inteiras abaixo da grade,
  com dia e item (Phase 7).
- Célula = `text`, depois `sub` e `note` em linhas menores. O texto de cada célula sai inteiro
  e contíguo (o contrato extrai o PDF com pypdf e procura cada `cell.text`).
- Fim: legenda de autores e as linhas "Responsável / assinatura" e "Data".
- Sem `documento` em disco: `bytes(pdf.output())`.
- Renderizar é CPU: chamar com `await asyncio.to_thread(render, …)` para não parar o laço.
