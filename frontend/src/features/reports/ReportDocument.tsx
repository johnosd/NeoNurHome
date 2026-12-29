// Prévia do relatório (019): desenha o documento do servidor, sem calcular nada (D-001). Grades e
// tabelas largas rolam dentro do próprio bloco.

import type { ReportBlock, ReportCell, ReportDoc, ReportUnit } from './types';

const CONTENT = 'Nenhum registro neste período.';

export function ReportDocument({ doc }: { doc: ReportDoc }) {
  if (doc.empty) {
    return (
      <div className="rpt-doc">
        <p className="rpt-empty">{CONTENT}</p>
      </div>
    );
  }
  return (
    <div className="rpt-doc">
      {doc.blocks.map((block) => (
        <Block key={block.key} block={block} />
      ))}
      <div className="rpt-sign">
        <div>Responsável / assinatura</div>
        <div>Data</div>
      </div>
    </div>
  );
}

function Block({ block }: { block: ReportBlock }) {
  const title = `rpt-h-${block.key}`;
  return (
    <section className="rpt-block" aria-labelledby={title}>
      <h3 id={title}>{block.title}</h3>
      {block.note && <p className="rpt-note">{block.note}</p>}
      {block.units.map((unit, index) => (
        // A ordem das unidades é a do documento e não muda depois de desenhada.
        // biome-ignore lint/suspicious/noArrayIndexKey: não há chave própria nem reordenação.
        <Unit key={index} unit={unit} block={block.title} />
      ))}
    </section>
  );
}

function Unit({ unit, block }: { unit: ReportUnit; block: string }) {
  if (unit.type === 'empty') return <p className="rpt-empty">{unit.text}</p>;
  if (unit.type === 'legend') return <p className="rpt-legend">{unit.text}</p>;
  if (unit.type === 'cards') {
    return (
      <ul className="rpt-counts">
        {unit.cards.map((card) => (
          <li key={card.key}>
            <b>{card.title}</b>
            {card.text}
          </li>
        ))}
      </ul>
    );
  }
  const grid = unit.key.endsWith('-grid');
  const label = unit.title ?? block;
  return (
    <>
      {unit.title && <h4>{unit.title}</h4>}
      {unit.note && <p className="rpt-note">{unit.note}</p>}
      {/* Rola de lado em tela estreita: precisa de foco para rolar pelo teclado. */}
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: área rolável (WCAG 2.1.1). */}
      <section className="rpt-scroll" tabIndex={0} aria-label={`Tabela: ${label}`}>
        <table className={`rpt-table is-${unit.key}${grid ? ' is-grid' : ''}`}>
          <thead>
            <tr>
              {unit.columns.map((column, index) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: colunas podem repetir o texto.
                <th key={index} scope="col">
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {unit.rows.map((row, line) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: linhas fixas, sem chave própria.
              <tr key={line}>
                {row.map((cell, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: a posição é a coluna.
                  <Cell key={index} cell={cell} grid={grid} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

function Cell({ cell, grid }: { cell: ReportCell; grid: boolean }) {
  // Na grade a nota não cabe na célula: fica para leitor de tela e dica; o texto inteiro está nos
  // registros descritivos e no detalhamento das exceções.
  return (
    <td className={cell.tone ? `is-${cell.tone}` : undefined} title={grid ? cell.note : undefined}>
      <span className="rpt-text">{cell.text}</span>
      {cell.sub && <span className="rpt-sub">{cell.sub}</span>}
      {cell.note && <span className={grid ? 'visually-hidden' : 'rpt-corr'}>{cell.note}</span>}
    </td>
  );
}
