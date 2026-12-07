# Research — 007-busca-cep

## R1. Quem fala com o serviço de CEP

**Decisão:** o servidor (FastAPI). A tela chama `POST /api/residents/cep-lookup`; o servidor consulta o fornecedor.

**Justificativa:** a permissão é conferida no servidor (FR-012, Constitution I); só o CEP sai do sistema, sem o IP nem o endereço da página de quem usa (FR-013); um serviço pago futuro exige chave secreta, que não pode ir ao navegador (FR-014); a CSP (`connect-src 'self'`) não muda.

**Alternativas:** navegador chamar o fornecedor direto — rejeitada: abriria a CSP, exporia a equipe ao fornecedor e não permitiria reserva paga com segredo.

## R2. Serviço gratuito

**Decisão:** ViaCEP, `GET https://viacep.com.br/ws/{8 dígitos}/json/`.

**Conferido em 2026-12-07** na página e numa consulta de exemplo (`01001000`):

- Campos: `cep`, `logradouro`, `complemento`, `unidade`, `bairro`, `localidade`, `uf`, `estado`, `regiao`, `ibge`, `gia`, `ddd`, `siafi`.
- CEP bem formado e inexistente: o corpo traz `erro` igual a "true" (a página não diz se é booleano ou texto: **aceitar os dois**).
- Formato inválido: HTTP 400 (não deve acontecer; o servidor valida antes).
- Gratuito, sem cadastro. Sem limite numérico publicado; "uso massivo para validação de bases de dados locais poderá automaticamente bloquear seu acesso".

**Mapa:** `logradouro`→`street`, `bairro`→`neighborhood`, `localidade`→`city`, `uf`→`state`. O `complemento` do ViaCEP (ex.: "lado ímpar") **não** é usado: descreve a faixa do CEP, não a casa.

**Alternativas:** BrasilAPI (agrega vários provedores; mais uma camada entre nós e o dado); Correios (exige contrato e é paga: candidata à reserva futura).

## R3. Cliente HTTP

**Decisão:** `urllib.request` da biblioteca padrão, em `asyncio.to_thread`, com `timeout` do próprio socket.

**Justificativa:** `httpx` é só dependência de desenvolvimento e `requests` só existe por dependência indireta do Cloud Storage; uma consulta GET não justifica dependência nova. `User-Agent` genérico (`neonur-cep`), sem contato nem identificação. Ler no máximo 16 KB.

## R4. POST com o CEP no corpo, e não GET

**Decisão:** `POST` com JSON.

**Justificativa:** o caminho de um GET vai para o log de acesso do servidor e do Cloud Run; o CEP é parte do endereço de residente ou responsável (Constitution I). POST também passa pela conferência de `Origin` do `access_guard`.

## R5. Prazos

**Decisão:** 3 s por provedor no servidor; 8 s na tela (cobre principal + reserva e rede ruim). Sem cache e sem nova tentativa automática.

## R6. E2E sem depender do fornecedor

**Decisão:** `CEP_BASE_URL` (padrão o ViaCEP) e um servidor falso em `scripts/dev/fake-cep.py`, iniciado pelo Playwright. Valor com `http://` só é aceito para `127.0.0.1`/`localhost`.

**Alternativa:** interceptar no navegador — rejeitada como único recurso: não exercitaria o servidor, e qualquer outro teste que digitasse um CEP chamaria o serviço real.

## R7. Custo de saída (ADR-004)

Trocar ou somar fornecedor = uma classe que implementa `CepProvider` e a ordem em `runtime.py`. Nenhum dado guardado depende do fornecedor: o endereço é texto comum do cadastro.
