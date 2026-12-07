"""Serviço de CEP FALSO, no formato do ViaCEP, para o E2E (007). Dados fictícios.

Uso: python scripts/dev/fake-cep.py --port 8769
     CEP_BASE_URL=http://127.0.0.1:8769/ws no servidor do app.

CEPs especiais: 99999999 inexistente; 88888888 erro 500; 77777000 demora 2 s;
35500000 CEP único de cidade (sem rua nem bairro). Qualquer outro é encontrado.
Escuta só em 127.0.0.1 e não registra nada.
"""

import argparse
import json
import re
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PATH = re.compile(r"^/ws/([0-9]{8})/json/$")


def answer(cep: str) -> tuple[int, dict]:
    if cep == "88888888":
        return 500, {}
    if cep == "99999999":
        return 200, {"erro": "true"}
    if cep == "35500000":
        return 200, {
            "logradouro": "",
            "bairro": "",
            "localidade": "Cidade Única",
            "uf": "MG",
        }
    if cep == "77777000":
        time.sleep(2)
    return 200, {
        "logradouro": f"Rua Fictícia {cep}",
        "bairro": "Bairro Exemplo",
        "localidade": "Cidade Teste",
        "uf": "SP",
    }


class Handler(BaseHTTPRequestHandler):
    def do_GET(self) -> None:
        if self.path == "/healthz":
            self.reply(200, {"status": "ok"})
        elif found := PATH.match(self.path):
            self.reply(*answer(found[1]))
        else:
            self.reply(400, {})

    def reply(self, status: int, body: dict) -> None:
        raw = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def log_message(self, *args) -> None:
        pass


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--port", type=int, default=8769)
    options = parser.parse_args()
    ThreadingHTTPServer(("127.0.0.1", options.port), Handler).serve_forever()


if __name__ == "__main__":
    main()
