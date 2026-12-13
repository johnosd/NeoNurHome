# Medicação: pesquisa de mercado, regulação e base no código (2026-12-12)

Insumo para a entrega 3 do backlog ("Medicação", proposta 015 → número definido no `sdd-specify`). Nada aqui é decisão: as decisões saem da entrevista e da spec. Rótulos: **[LEI]** exigência conferida; **[BP]** boa prática; **[?]** não confirmado.

## 0. Decisões da entrevista (2026-12-12)

- **Pedido do cliente:** aba "Medicamentos" na tela do residente (ao lado de Cadastro | Cuidados) com foto da prescrição, medicamentos e horários.
- **Rotina:** medicamento **com** horário agendado gera tarefas na Rotina do plantão; **sem** horário fica só no cadastro do residente (não aparece na Rotina).
- **Agendamento ativável:** um medicamento com horários tem a chave "Agendamento na Rotina". Desativada, os horários ficam só para consulta na aba (etiqueta "Fora da Rotina"): não geram doses na Rotina, não contam no "Hoje" nem entram na grade. Ativar/desativar vale a partir do próximo horário e fica no histórico (quem e quando).
- **Protótipo aprovado (2026-12-12):** `.docs/prototipos/medicacao/` (aba Medicamentos, cadastro, troca de dose, receita, dose na Rotina, SOS, grade do mês, agendamento desativado). Pontos assumidos no protótipo e aceitos: observação obrigatória no "Não"; SOS registrado só pela aba; filtro "Tipo" na Rotina; menu "Medicação" segue desabilitado; "Sem receita anexada" só para gestor/enfermeiro; PDF na entrega 4.
- **Receita:** documento (foto/PDF) com vários medicamentos ligados a ela. **Opcional:** pode-se cadastrar medicamento com ou sem receita e ligar depois. Sugestão: marca "sem receita anexada" visível ao gestor/RT (RDC 502 art. 40 veda *estoque* sem prescrição).
- **Quem cadastra/altera:** gestor e enfermeiro; cuidador vê e checa.
- **Quem administra:** o cuidador também administra.
- **Mudança de dose:** encerra o medicamento antigo ("substituído em DD/MM") e cria um novo ligado a ele; nunca edita por cima.
- **Registro da dose:** "Administrou? Sim / Não" + campo livre de observação (sem motivos padronizados, quantidade ou sinal vital nesta fase).
- **Via × perfil:** configurável por casa; padrão: cuidador checa vias oral e tópica, demais vias só enfermagem/gestor.
- **Extras (decidido):**
  - *SOS:* entra na versão Belotti na forma simples (medicamento sem horário, etiqueta "Se necessário", botão "Registrar dose" com observação livre, "última dose há X"; intervalo cadastrado como texto). Intervalo calculado, dose máxima e reavaliação ficam no produto.
  - *Estoque:* fora agora; cada "Sim" grava a dose cadastrada (snapshot), sem pedir nada ao cuidador, para o saldo poder ser calculado no futuro.
  - *Validade da receita:* campo "válida até" agora + etiqueta "vencida / vence em N dias" na tela (não é notificação; confirmar com Alexandre). Alerta/notificação fica no produto.
  - *Catálogo CMED/código de barras:* fora agora; nome, concentração, forma e via em campos separados para permitir ligar ao catálogo depois. Roadmap do white-label.
- **White-label:** decidido na ADR-012 (aceita em 2026-12-12) e na constitution 1.3.0: uma implantação isolada por casa, na nuvem da própria casa; tabelas da medicação **sem** `institution_id`; nome/marca/fuso no PDF e nas telas vêm da configuração institucional, nunca fixos.

## 1. O que já temos

- **Contrato (termo v1.1 §3 e contrato v2.2 §3/§5):** checagem simples por residente: cadastro de medicamento, dose/quantidade informada e horários pelo responsável autorizado; administrações previstas; administrado/não administrado com observação; autoria e instante; consulta por período; correção com histórico. **Excluídos:** prescrição eletrônica, receitas, cálculo de insulina, protocolos clínicos, alertas automáticos, estoque, integração com farmácias. Pendentes no termo (linhas 132/135): quem cadastra; campos/horários; forma de registrar não administração; origem das orientações de insulina. PDF individual inclui "checagens de medicação" (§4).
- **Wireframe V9:** tela "Medicação" do residente (administrações previstas por data; tabela Horário | Medicamento | Situação | Registro; histórico), diálogo "Registrar checagem" (Administrado/Não administrado + observação; "Corrigir" quando já existe), `#medication-plan-form` (nome, dose/quantidade, orientações, lista de horários), seção 2 do PDF, atalho "Checar medicação" no perfil, resumo por período na ficha (manhã/tarde/noite, insulina condicional).
- **Hoje na casa:** controle por planilha/WhatsApp (entrevista 2026-12-12); o papel descrito em `plano-produto.md` é uma grade mensal residente × medicamento × dia. **O cuidador também administra.**
- **Reaproveitável:** `schedule.py` (recorrência, início/fim, pausa, fuso), Rotina (`routine.py`/`task_service.py`: atraso 30 min, reserva 15 min, janela até o fim do dia seguinte, não realizado com motivo, correção append-only, Logs), `record.py` (validação), variáveis 015 (`care_observations`, view `care_observation_series`: glicemia, PA), `summary.py` (painel 014), anexos da 006 (foto da receita). `TaskStore` congelado pela 012: extensão segue o caminho da 013.
- **White-label:** nenhuma tabela tem `institution_id`; ADR-003 pede um identificador estável da instituição antes da segunda casa. Marca ainda acoplada em `seo.py`, `LoginPage.tsx`, `consent.ts`, PDF do V9, fuso fixo em `schedule.py`.

## 2. Mercado internacional (eMAR)

- Líderes nos EUA (PointClickCare, MatrixCare, ECP, ALIS, Caremerge) dependem de **farmácia integrada** que envia a prescrição; no Reino Unido (Log my Care, Birdie, PCS/ATLAS, Access, Care Vision) do catálogo **NHS dm+d**. Nenhum dos dois existe numa ILPI brasileira.
- Recursos comuns: passagem agrupada pela janela de horário com foto; motivos de não administração (configuráveis na Nourish; fixos no ECP, reclamado); PRN com dose máxima, intervalo, doses das últimas 24 h e **reavaliação de eficácia** (PCC: cartão vermelho após 1 h sem resposta); **sinais vitais obrigatórios antes** de certos medicamentos (PCC, ECP); código de barras (PCS, MatrixCare, Caremerge); contagem de controlados (MatrixCare SureCount, ALIS, ECP); estoque por residente com previsão e divergência (Log my Care, Care Vision); MAR mensal em PDF; IA para duplicidade e PRN excessivo (ECP), Chart Advisor (PCC), governança ISO 42001 (Access Evo).
- Reclamações: lentidão e tela poluída, registro por engano que não se desfaz, motivos fixos, pouco funcionamento sem internet.
- Modelo de referência **FHIR R5**: `MedicationRequest` (prescrição/transcrição: dose, via, `timing`, `asNeeded`, limite por período), `MedicationAdministration` (cada dose: `status` incl. `not-done`/`entered-in-error`, `statusReason`, `isSubPotent`, `dosage`, `performer` com função, `occurrence`), `MedicationStatement` (uso relatado: admissão/família), `MedicationDispense` (entrada de estoque). No Brasil a RNDS usa FHIR com CATMAT/EAN/registro Anvisa e a Ontologia Brasileira de Medicamentos (Portaria GM/MS 6.093/2024).

Fontes principais: pointclickcare.com (eMAR solution sheet), ecp123.com/emar, logmycare.co.uk/features/emar, personcentredsoftware.com/products/atlas-emar, theaccessgroup.com (eMAR), cqc.org.uk (electronic MAR), hl7.org/fhir/R5/medicationadministration.html, allnurses.com, capterra.

## 3. Mercado brasileiro

| Produto | Medicação | Preço público |
|---|---|---|
| SILPI | prescrição, checagem diária, estoque por idoso com previsão, ICP-Brasil | R$ 269,90/mês |
| SIDOSO | agenda, confirmação, estoque com alerta de limite e validade, assistente IA | R$ 499–699/mês |
| Senari (vitacareapp) | prescrição, app cuidador, portal família e médico | medicação só a partir de R$ 249 |
| Os Idosos | dose/horário, estoque, alarme; **presume a administração** | R$ 59,99–199 |
| Fragasoft, Scaelife, ILPI360 | pouco detalhe público | R$ 120–289 / licença |

Não aparece em nenhum (pode só não estar no marketing **[?]**): leitura de código de barras, restrição por via × perfil, aprazamento separado da prescrição, validade de receita ligada à reposição, livro de controlados, conciliação na admissão/retorno hospitalar, "não triturar", alerta de MPI.

## 4. Regulação

- **RDC 502/2021 art. 40 [LEI]:** RT responde pelos medicamentos; **vedado estoque sem prescrição médica**. RT de nível superior em qualquer área (arts. 10–11): a casa pode não ter enfermeiro. Erro de medicação não é evento sentinela (arts. 55–56). Guarda/registro remetidos a normas locais.
- **Controlados (Portaria 344/98) [LEI]:** escrituração obriga quem dispensa (farmácia), não a ILPI **[?]**; armário chaveado e contagem costumam ser cobrados pela Visa local **[?]** → boa prática configurável. RDC 1.000/2025: receita de controlado digital (gov.br/ICP), SNCR, transição até 03/03/2027.
- **Quem administra:** profissão de cuidador vetada (Veto 25/2019), só CBO 5162-10. NT MS 40/2025 (domicílio): cuidador capacitado pode VO; injetáveis, sondas e invasivos são de alçada profissional. Técnico/auxiliar sob supervisão de enfermeiro (Lei 7.498/86). Pareceres COREN variam por estado **[?]**.
- **Aprazamento:** COFEN 211/2025 (enfermeiro ou técnico supervisionado); sem enfermeiro na casa, o RT/gestor faz na prática **[?]**.
- **Prescrição digital:** CFM 2.299/2021 (ICP-Brasil); guardar o PDF da receita como anexo, nunca emitir.
- **Prontuário:** Lei 13.787/2018, guarda mínima de 20 anos. **LGPD:** dado sensível; ADR antes de IA externa.
- **Boas práticas [BP]:** 9 certos (COREN-SP 005/2022); Consenso Brasileiro de MPI 2016 (SBGG) só para enfermagem/RT; conciliação na volta do hospital (ISMP boletim 30); marca "não triturar"; dados abertos Anvisa (registros válidos) e tabela CMED (EAN, registro, substância, apresentação, ATC) para catálogo; EAN identifica a apresentação, DataMatrix por unidade não é obrigação geral hoje **[?]**.

## 5. Oportunidades para superar o mercado

1. Dose como tarefa da **Rotina** que já existe (uma lista só no plantão), sem presumir nada.
2. **Restrição por via × perfil**, configurável por casa (cuidador: VO/tópico).
3. Transcrição separada da prescrição: quem transcreveu, quem conferiu, origem (médico, CRM, data, anexo da receita).
4. Mudança de dose como **nova versão ligada à anterior** (nunca sobrescrever); dose fracionada (½, ¼) e quantidade de fato administrada (insulina).
5. "Se necessário" completo: motivo, doses nas 24 h, próximo horário permitido, reavaliação de eficácia na Rotina.
6. Sinais vitais antes (variáveis 015) como pré-condição configurável.
7. Desfazer registro por engano com motivo (`entered-in-error`).
8. Motivos de não administração com **código estável** (análise de recusa).
9. Estoque por residente com origem (família, Farmácia Popular, compra) e valor, ligado à prescrição (art. 40) e aos insumos.
10. Controlados: contagem por turno, testemunha, descarte (opcional).
11. Catálogo pela CMED/Anvisa com leitura de EAN pela câmera.
12. Grade mensal (MAR) em PDF de um clique; CSV.
13. Resumo do plantão por IA, com ADR de LGPD antes.
14. Registro tolerante a conexão ruim.

Itens 5 (parte de alerta), 6, 9, 10, 13 e 14 estão fora do contrato da Belotti (alertas, estoque, offline): entram como recursos do produto, desligados por padrão.
