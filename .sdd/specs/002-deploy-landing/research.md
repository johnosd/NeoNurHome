# Research: 002-deploy-landing

Fatos verificados em 05/12/2026: o Context7 confirmou a documentação do Cloud Run, do gcloud, da Federação de Identidade de Carga de Trabalho, do Artifact Registry e do Billing. As consultas ao projeto foram somente leitura.

## Fatos do ambiente

- `app-casa-repouso` está `ACTIVE`, com faturamento habilitado e sem organização-pai (nenhuma org policy listada). Sem restrição de domínio, `allUsers` pode receber `roles/run.invoker`.
- As APIs `run`, `artifactregistry`, `iam`, `iamcredentials`, `sts` e `billingbudgets` **não estão habilitadas**. `monitoring` está.
- A conta gcloud ativa **não tem permissão** na conta de faturamento do projeto. A criação do orçamento depende de quem administra o faturamento.
- O repositório `johnosd/NeoNurHome` é **público**, com branch padrão `main` e owner id numérico `22200130`.
- O projeto ativo do gcloud local é outro (`cv2000-0`). Sempre passar `--project` e `--region`.

## R1. Como a configuração de produção chega ao serviço

- **Decisão:** versionar `content/belotti.production.json` e o registro mínimo de aceite (`content/approvals/*.md`) no repositório e copiá-los para a imagem. O serviço de produção seleciona o perfil por `APP_STAGE=production` e `PUBLIC_SITE_CONFIG=/app/content/belotti.production.json`.
- **Justificativa:** preserva "construir uma vez e promover a mesma imagem" (ADR-002). O conteúdo do site é público por natureza, e o gate pode rodar dentro da própria imagem. Mídias reais já entram no build por `frontend/public/media`.
- **Alternativas:**
  - Secret Manager montado como arquivo: rejeitado, porque cada segredo exige um diretório próprio, enquanto o aceite precisa ficar na mesma pasta do perfil. Também acrescenta serviço e custo sem proteger nada, já que o conteúdo é público.
  - Variável de ambiente com o JSON: rejeitada pelo tamanho e por perder o vínculo com o registro de aceite.
- **Consequência:** com o repositório público, o registro de aceite **não pode conter dados pessoais**. Ele traz data, papel do conferente, hash vinculado e uma referência ao comprovante privado.

## R2. Onde roda o gate de promoção

- **Decisão:** módulo `app.release_gate`, empacotado na imagem e executado com `docker run IMAGE python -m app.release_gate ...` sobre a imagem candidata. A inicialização em produção (`main.py`) chama a mesma função.
- **Justificativa:** existe uma única fonte de regras. A imagem valida o próprio conteúdo e os arquivos do build, sem reconstruir nada.
- **Alternativas:** script externo que reconstrói o frontend para validar arquivos (rejeitado, porque divergiria do artefato) e confiar só na falha de inicialização da revisão (rejeitado, porque a recusa deve acontecer antes de tocar o Cloud Run, conforme FR-006).

## R3. Vínculo entre o aceite e o conteúdo

- **Decisão:** o arquivo de aceite deve conter a linha `site-sha256: <64 hex>`, com o SHA-256 do objeto `site` do perfil em JSON canônico. Regra em [logic/release-flow.md](logic/release-flow.md).
- **Justificativa:** cobre o edge case "aceite registrado para outra versão do conteúdo". O hash não depende da formatação do arquivo.
- **Alternativas:** hash do arquivo inteiro (rejeitado por circularidade, já que o perfil referencia o aceite, e por ser sensível à formatação) e data de modificação (rejeitada por não ser verificável).

## R4. Primeira criação do serviço de produção

- **Fato:** `gcloud run deploy --no-traffic` só vale para serviço existente. Na criação, a primeira revisão recebe 100% do tráfego.
- **Decisão:** se o serviço não existir, a promoção o cria e verifica a URL. Não há revisão anterior a proteger. Se a verificação falhar, o fluxo remove o acesso público (`remove-iam-policy-binding allUsers`) e reporta. O gate na imagem roda antes, então a criação só acontece com conteúdo apto.

## R5. Ensaio de promoção e retorno sem conteúdo real

- **Decisão:** o mesmo workflow de release aceita o alvo `rehearsal`, que cria um serviço temporário `neonurhome-rehearsal` em `APP_STAGE=preview`. Nele são feitas duas promoções de digests distintos já servidos na prévia, depois um retorno, e então o serviço é apagado. A recusa do gate em produção é ensaiada contra o alvo real `production`, que falha antes de qualquer mudança porque não existe perfil de produção.
- **Justificativa:** prova os mecanismos (sem tráfego, tag, troca, retorno, digest) com a imagem real, sem publicar conteúdo provisório como oficial, conforme a spec.

## R6. Retenção sem apagar imagens em uso

- **Decisão:** política de limpeza do Artifact Registry com `Keep` para tags de prefixo `preview`, `prod` e `previous`, `Keep` para `mostRecentVersions.keepCount=10` e `Delete` para as demais. O pipeline move as tags `preview`, `prod` e `prod-previous` a cada publicação.
- **Justificativa:** o Artifact Registry não sabe o que o Cloud Run usa. As tags tornam o "em uso" explícito. Validar primeiro com `--dry-run`.

## R7. Orçamento

- **Decisão:** orçamento de 150 na moeda da conta de faturamento, filtrado a `projects/app-casa-repouso`, com `threshold-rule` em 0.1, 0.5 e 1.0 (R$ 15, R$ 75 e R$ 150). Os destinatários padrão são os administradores e usuários do faturamento.
- **Pendências:** a moeda da conta não pôde ser lida. Se não for BRL, apresentar a conversão ao usuário antes de criar, sem escolher sozinho. A criação exige permissão de faturamento que a conta ativa não tem: o script gera o comando e, se faltar permissão, o usuário cria pelo console (Faturamento → Orçamentos e alertas), e a configuração é registrada como evidência.
