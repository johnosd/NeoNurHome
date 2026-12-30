# ADR-010: Autenticação própria por usuário e senha com cadastro prévio

## Status

Aceita (texto aprovado pelo usuário em 2026-12-06). Supera, para o acesso da equipe, as emendas de ADR-001 "Identidade individual e gestão de acesso", "Sessões, backup de arquivos e operação" (parágrafo de autenticação) e "Landing primeiro e login Google". Complementa ADR-002, ADR-004, ADR-007 e ADR-009 por notas inline.

## Data

2026-12-06

## Contexto

As emendas de ADR-001 adotaram Firebase Authentication, primeiro com e-mail e senha e depois com login Google, supondo que cada profissional tivesse uma conta Google individual. Ao especificar o acesso da equipe (feature 004), o usuário informou que nem todo colaborador terá conta Google, que em muitos casos será preciso usuário e senha, e que o acesso deve ser cadastrado previamente, para que ninguém de fora entre no app interno.

Os requisitos da spec 004 são: usuário sem e-mail, senha temporária definida pelo gestor com troca obrigatória, bloqueio temporário após falhas, expiração por inatividade e por limite de plantão, revogação com efeito na próxima ação e registro de acessos. O Firebase Authentication exige e-mail por conta, tem limitação de tentativas própria e não configurável e não revoga sessão de forma síncrona. O PostgreSQL já é necessário (perfis, registro de acessos) e a identidade interna já é um UUID próprio (ADR-004).

## Decisão

1. **Autenticação própria no FastAPI, com contas, sessões e registro no PostgreSQL.** Firebase Authentication e login Google deixam de ser usados para a equipe. O Firebase Hosting continua apenas como encaminhador do domínio (ADR-009).
2. **Contas só por cadastro prévio.** Não há cadastro público. O gestor cria a conta com nome de usuário (3 a 32 caracteres: letras minúsculas sem acento, números, ponto, hífen e sublinhado), perfil e senha temporária. O primeiro gestor é criado pelo desenvolvedor por comando local (`python -m app.access.bootstrap`). O perfil vem do cadastro, nunca da tela de login.
3. **Senha:** mínimo de 6 caracteres, sem outras regras (decisão do usuário), máximo de 128. Hash `scrypt` da biblioteca padrão com N=2^15, r=8, p=3 (combinação equivalente da OWASP), NFKC, parâmetros gravados no hash, comparação em tempo constante e execução fora do laço de eventos. A senha temporária obriga a troca no primeiro acesso e após cada redefinição.

   **Atualização (2026-12-30, feature 021, aprovada pelo usuário):** a senha passa a ter mínimo de **8 caracteres**, com recusa de senhas comuns, sequências, repetições e do próprio nome de usuário. Não há exigência de tipos de caractere nem troca periódica. Quem entrar com senha antiga fora da regra precisa trocá-la. O bloqueio após 5 erros não muda. A NIST pede 15 caracteres para senha como única proteção; 8 é um risco aceito. Ver a [spec 021](../specs/021-preparacao-dados-reais/spec.md).
4. **Sessão opaca no servidor:** token aleatório de 256 bits, só o SHA-256 vai ao banco. Cookie `__session` (único repassado pelo Firebase Hosting, ADR-009), `HttpOnly`, `SameSite=Lax`, `Secure` por configuração, sem `Max-Age`. Expira após 30 minutos sem uso e 12 horas no total. Desativar a conta, redefinir a senha ou trocar o perfil tem efeito na próxima ação. Trocar a própria senha encerra as demais sessões da conta (decisão do plano, L2 do Analyze).
5. **CSRF por `Origin`** em lista de permissão (`ACCESS_ALLOWED_ORIGINS`) em todo `POST`, nunca por `Host`, que o Hosting reescreve.
6. **Falha única e bloqueio:** toda falha de entrada responde igual (`401 invalid-credentials`) e gasta um scrypt, inclusive para usuário inexistente. Cinco falhas seguidas bloqueiam a conta por 15 minutos; o gestor pode desbloquear.
7. **Registro de acessos** só de anexar (gatilho no banco), gravado na mesma transação da mudança, sem senha, hash, token nem texto digitado. O último gestor ativo não pode ser desativado nem rebaixado, garantido no store.

   **Atualização (2026-12-30, feature 021, aprovada pelo usuário):** o registro de acessos é guardado por inteiro, com revisão do prazo junto da casa até **2027-12-30**. Encerra a pendência de retenção (R-009 da feature 004).
8. **Identidade interna** é um UUID próprio, sem identificador de fornecedor (ADR-004).
9. **Prévia e produção.** A prévia por link (ADR-007) pode oferecer a tela de entrada, mas só com contas fictícias. Dado real ou interno exige produção com mínimo de 1 instância (ADR-001 §5) e banco gerenciado. Nesta feature nada de nuvem é criado: Cloud SQL (edição Enterprise explícita), mínimo 1 instância, domínio e contas reais são um passo posterior autorizado pelo usuário, com backup e ensaio de restauração antes de qualquer dado real (ADR-001).
10. **Acesso opcional na partida.** Sem `DATABASE_URL` a landing funciona como hoje e `/api/access/*` responde `503 access-unavailable`.

Fontes: [OWASP Password Storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) (parâmetros do scrypt), [Firebase Hosting: cache e cookies](https://firebase.google.com/docs/hosting/manage-cache) (cookie `__session`), [versões do Cloud SQL](https://docs.cloud.google.com/sql/docs/postgres/db-versions) (edição Enterprise). Detalhes: [research da 004](../specs/004-acesso-equipe/research.md) R1 a R3 e R6.

## Alternativas Consideradas

- **Login Google (Firebase), ADR-001:** rejeitada pelo usuário; não cobre quem não tem conta Google.
- **Firebase Authentication com e-mail e senha:** exige e-mail por colaborador, que o usuário não quer impor; limitação de tentativas e revogação fora do nosso controle.
- **Firebase Authentication com e-mail sintético (usuário@dominio-falso):** mais peças e ainda sem bloqueio e revogação configuráveis; ganho pequeno.
- **JWT sem estado:** revogação imediata e expiração por inatividade exatas não são possíveis sem lista no servidor, o que anula o ganho.
- **`SameSite=Strict`:** quebraria o retorno de links externos e QR para `/app`.
- **Argon2id (`argon2-cffi`):** preferido pela OWASP, mas exige dependência binária; scrypt atende e o formato do hash permite migrar no login.
- **bcrypt:** limite de 72 bytes na senha.
- **Alembic/SQLAlchemy:** camada grande para poucas tabelas; migrações por SQL e executor próprio, nunca no startup (evita autoridades concorrentes do esquema, ADR-001).

## Consequências

### Positivas

- Qualquer colaborador entra, com ou sem Google ou e-mail; ninguém de fora entra sem cadastro.
- Bloqueio, expiração e revogação sob nossa regra, testáveis sem provedor real.
- Menos uma dependência de fornecedor para identidade (ADR-004).

### Negativas

- Passamos a guardar credenciais: o risco de hash, sessão e bloqueio é nosso. Mitigado por scrypt, token só em hash, resposta única e revisão de segurança (T041).
- Sem recuperação automática: senha esquecida exige o gestor. Se o único gestor esquecer, só o comando local do desenvolvedor resolve.
- Senha mínima de 6 caracteres é decisão do usuário, mais fraca que o usual. Revisar antes de dados reais (R-001).
- Exige PostgreSQL e instância mínima 1 em produção, com custo a aprovar (teto de R$ 150/mês).
- Retenção do registro de acessos ainda não decidida (R-009).

### Caminho de Migração / Evolução Futura

- Migrar para Argon2id no login, se a dependência for aceita.
- Revisar senha mínima e política de retenção do registro antes de cadastrar contas reais.
- Segundo fator ou login federado (Google/SSO) podem ser acrescentados por nova ADR, mantendo o UUID interno.
- Revisar o `Origin` em lista e o cookie `__session` se o domínio ou o encaminhamento mudarem.
