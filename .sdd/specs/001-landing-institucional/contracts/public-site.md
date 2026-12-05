# HTTP contract — landing pública

Superfície planejada, ainda não implementada. Mesma origem no contêiner final; proxy de desenvolvimento `/api` já configurado para `127.0.0.1:8000`.

| Método/caminho | Resultado |
|---|---|
| `GET /api/public/site` | 200 JSON estritamente conforme `PublicSiteConfiguration`; sem autenticação e sem `approval`, segredos ou dados assistenciais |
| `GET /` | 200 HTML compilado, título/descrição institucionais escapados; em preview, identificação correspondente |
| `GET /assets/...`, `/brand/...`, `/media/...`, `/fonts/...` | Somente assets públicos do build; inexistentes retornam 404 |
| `GET /healthz` | 200 com estado técnico mínimo quando o processo estiver pronto; sem conteúdo institucional interno |
| Rota de API desconhecida ou `/login` nesta feature | 404; não responder com index.html como fallback geral |

Sem POST, formulário de contato, cookies de login ou persistência de mensagens. WhatsApp é link `https://wa.me/<dígitos>`; o clique não comprova envio.

## Configuração e falhas

- `APP_STAGE` admite `preview` e `production`; ausência local equivale a preview. Em produção inválida, falhar o startup antes de servir conteúdo, com diagnóstico sanitizado.
- `PUBLIC_SITE_CONFIG` é caminho controlado pelo operador; não é parâmetro HTTP. Carregar uma vez, validar e manter snapshot imutável durante a execução da instância.
- `STATIC_DIR` aponta ao build. Sem build no desenvolvimento, API pode funcionar; `GET /` retorna 503 compreensível. Produção não inicia com build ausente.
- `GET /api/public/site` usa projeção explícita e `Cache-Control: no-store` inicialmente, evitando mistura de configuração/estágio. Assets com hash podem receber cache imutável; não aplicar isso à configuração ou ao HTML mutável.
- Erro HTTP usa mensagem pública curta e código estável, sem arquivo completo, caminhos locais, referência de aprovação ou stack trace.
- Metadados de `/` usam substituições delimitadas e `html.escape` nos contextos de texto/atributo. Não concatenar JSON interno em `<script>` nem aceitar HTML do perfil.

## Evidências previstas

Testes de integração com configuração sintética: projeção, modo derivado, recusa de produção incompleta, falhas de mídia/caminho e escape de metadados. Execução da imagem comprova servir HTML, API e assets juntos; testes de DOM não comprovam esse contrato HTTP.
