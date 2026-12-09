# Lógica — ciclo de vida da associação e telas (011)

## 1. Serviço (`backend/app/care/assignment_service.py`)

Ordem em toda escrita: **permissão** (gestor/enfermeiro, antes de ler o corpo) → módulo de residentes ligado → corpo JSON → `requestId` (UUID; senão `requestId`/`invalid`) → reenvio (`CareStore.find_request`: se já aplicado, devolve o estado atual com `200`) → residente existe (`404`) e não arquivado (`409 resident-archived`) → associação existe (`404`) → validação (logic/schedule.md §2) → regras da ação → `store.save(expected_version=…)` com o evento na mesma transação.

| Ação | Regra | Evento |
| --- | --- | --- |
| criar | modelo existe (`404`) e está ativo (`409 template-unavailable`); `template_version` = versão atual; par único (`409 already-assigned`) | `assignment_created` |
| editar (`PUT`) | substitui vigência, observações e agendamentos; preserva pausa, encerramento e versão do modelo | `assignment_updated` |
| pausar | `paused_on = today`, `resume_on` opcional (> today) | `assignment_paused` |
| retomar | limpa `paused_on` e `resume_on` | `assignment_resumed` |
| encerrar | `ended_at = now` | `assignment_ended` |
| reabrir | `ended_at = null`; a situação volta a seguir schedule.md §4 (com `ends_on` no passado, continua encerrada até editar o fim) | `assignment_reopened` |
| atualizar versão | `template_version` = versão atual do modelo; agendamentos intactos | `assignment_version_updated` |
| excluir | exclusão lógica | `assignment_deleted` |

Uma ação que não muda nada (retomar o que não está pausado, atualizar quem já está na versão atual) devolve `200` com o estado atual, sem gravar nem gerar evento.

Os eventos levam `template_name` (nome atual do modelo), `version` = `template_version` da associação, `resident_id`, `actor_id`/`actor_name` e `request_id`.

## 2. Visão (`Assignment` em contracts/assignments-api.md)

`template.latestVersion` e `template.active` vêm do `CareStore`; `status`, `summary` e `next` da função pura com o `now` do relógio. `permissions.canEdit` = gestor ou enfermeiro.

## 3. Catálogo

- `CareService` recebe a contagem de uso (`AssignmentStore.usage()`) e põe `usedBy` em cada modelo.
- `PostgresCareStore`: `used` = existe associação não excluída; `delete_template` recusa (`TemplateInUse`).
- Desativar um modelo com `usedBy > 0`: a tela confirma informando quantos residentes o usam e que continuam com ele (FR-024).
- `CatalogPage` deixa de ter `CareTabs` (o arquivo pode ser removido); "usado por N residentes" aparece na linha aberta.

## 4. Telas

- **Perfil do residente** (`ResidentProfilePage`): seção "Cuidados" (só com os módulos ligados), lista de cuidados com nome, situação, resumo, vigência e versão; aviso de versão nova; estado vazio; "Associar cuidado" para quem pode. Cuidador vê tudo, sem ações.
- **Editor** (`/app/residentes/<id>/cuidados/novo` e `/app/residentes/<id>/cuidados/<aid>`): escolher modelo (só na criação, com busca e o resumo dos campos), vigência, observações, agendamentos (`ScheduleEditor`: tipo, dias, horários como etiquetas com "Adicionar horário"), resumo em frase e próximos 5 ao vivo, aviso de sobreposição. Barra de salvar fixa (em `rem`), aviso ao sair, erro com foco no controle (FR-026), como no editor da 010.
- **Ações** (no detalhe do cuidado): Pausar (com retomada opcional), Retomar, Encerrar, Reabrir, Atualizar versão (com o resumo do que mudou, vindo do histórico do modelo), Excluir (com `confirm`).
- Celular: sem barra inferior no editor; uma versão no DOM por largura; controles grandes para dias (chips de seg a dom) e horários.
- `AccessApp` roteia os caminhos novos; `menu.ts:showBottomBar` some no editor; `routes.ts:titleFor` ganha "Cuidados do residente" e "Associar cuidado".
- Logs: `logText.ts` traduz `assignment_*` ("associou o cuidado X a Y", "alterou os horários…", "pausou…", "retomou…", "encerrou…", "reabriu…", "atualizou para a versão N…", "excluiu…"), com o link do residente.
