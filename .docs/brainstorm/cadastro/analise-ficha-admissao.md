# Análise da "Ficha de Admissão Idoso" (Histórico de Enfermagem – Admissão)

Data: 2026-12-07. Fonte: `FICHA DE ADMISSÃO IDOSO.docx`, enviado pelo cliente (formulário em papel da casa). Comparada com a spec [006-residentes-cadastro-qr](../../../.sdd/specs/006-residentes-cadastro-qr/spec.md).

A ficha tem duas partes de natureza diferente:

1. **Histórico de admissão** (seções 1 a 4: identificação, histórico de saúde, antecedentes, hábitos): dados que se registram uma vez e mudam pouco. **Cabem no cadastro do residente.**
2. **Exame físico admissional** (sinais vitais, sistemas, pele, locomotor, grau de dependência para atividades diárias, assinatura do enfermeiro com COREN): uma **avaliação clínica datada e assinada**, feita pelo enfermeiro. Não é cadastro: precisa de autoria profissional, data, histórico de avaliações e campos estruturados por sistema. **Vai para o backlog** como feature própria.

## Já coberto pela 006

| Ficha | Cadastro 006 |
| --- | --- |
| Nome | Nome completo |
| Idade | Data de nascimento (a idade passa a aparecer calculada no perfil) |
| Sexo, Estado civil, Profissão/Ocupação | Mesmos campos |
| Data de entrada | Data de entrada |
| Alergias | Alergias (situação + detalhes) |
| Grau de dependência (geral) | Grau de dependência (Grau I/II/III) |
| Responsável (rodapé) | Responsáveis |

## Entra agora na 006 (campos simples, sem regra nova)

Campos de texto ou de escolha, no mesmo padrão dos atuais, todos opcionais e com visibilidade configurável:

- **Dados pessoais:** Naturalidade.
- **Admissão e contrato:** Procedência (Residência, sozinho · Residência com a família · Instituição de saúde · Outros, com "Qual?"); Como chegou (Deambulando · Muleta · Maca · Cadeira de rodas); Responsável pelas informações (Residente · Acompanhante, com o nome); Motivo da hospedagem.
- **Saúde:** Diagnóstico médico; Tratamentos anteriores; Antecedentes clínicos (marcar: DM, Neuropatia, Quedas, Nefropatias, HAS, TBC, Câncer, Hepatopatia, Cardiopatias, Doenças pulmonares, com campo de detalhes e outros); Cirurgias anteriores; Uso de prótese(s).
- **Saúde → Hábitos:** Tabagismo, etilismo e drogas; Sono e repouso; Hábitos alimentares; Dificuldade na deglutição (Sim · Não); Atividade física; Práticas religiosas.
- **Perfil:** idade calculada a partir da data de nascimento.

Esses campos não estão no wireframe: entram como divergência D12, pedida pelo usuário.

## Fica para o backlog

| Item | Por que não agora | Onde encaixa |
| --- | --- | --- |
| **Avaliação de enfermagem na admissão** (exame físico: peso, altura, sinais vitais, estado nutricional, consciência, comunicação, cabeça e pescoço, pele, úlcera por pressão e curativos, cardiovascular, respiratório, gastrointestinal, dieta, evacuações, geniturinário, locomotor) | Registro clínico datado e assinado, com dezenas de campos estruturados; precisa de autoria do enfermeiro, histórico de avaliações e modelo aprovado pela casa | Feature nova (proposta), depois da ficha de cuidados |
| **Grau de dependência para atividades diárias** (escala 0–3 para comer/beber, banho, vestir-se, subir escadas, deambular, mobilidade na cama) | Faz parte da avaliação acima e pode ser reavaliado no tempo | Junto da avaliação de admissão |
| **COREN do enfermeiro** e assinatura da avaliação | A conta da equipe (004) não tem COREN; exige mudar o cadastro de contas | Junto da avaliação de admissão |
| **Medicações em uso** (nome, horário, frequência, dose, observações) | Sobrepõe a checagem de medicação contratada; precisa ser decidido junto dela para não haver duas listas | Feature de medicação |
| Fraldas, dieta (via) e evacuações como condição do residente | Já são campos da ficha de cuidados por plantão | Feature da ficha de cuidados |

## Conferir com a casa

- Se a ficha em papel continua sendo preenchida na admissão ou se o sistema a substitui.
- Se "Procedência" e "Como chegou" precisam de mais opções.
- Quem pode ver diagnóstico e antecedentes (hoje todos os perfis veem; o gestor pode ocultar).
