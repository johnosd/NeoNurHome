"""Pré-configura variáveis e modelos de cuidado pela API do app, como o gestor faria na tela.

Não muda código, migração nem seed: só chama `/api/care/*` (features 010 e 015). Idempotente:
cria só as variáveis e os modelos que faltam e só versiona "Eliminações" se os campos novos ainda
não estiverem lá. Rodar de novo não muda nada.

Uso:
    python scripts/dev/preconfigure_care_fields.py --url http://127.0.0.1:8000 --user gestor
    python scripts/dev/preconfigure_care_fields.py --url ... --user ... --dry-run

A senha vem de NEONUR_PASSWORD ou é pedida sem eco; nunca é impressa. Só aceita 127.0.0.1 ou
localhost, a menos que receba --allow-remote (prévia/produção exigem autorização do usuário).

O código de uma variável nasce do NOME (`code_of` no servidor), e a API não aceita um código
escolhido. Para ter os códigos estáveis pedidos, a variável é criada com um nome provisório que
gera o código (ex.: "Diurese volume" -> `diurese_volume`) e depois renomeada pelo PUT; o código
nunca muda depois de criado.
"""

import argparse
import getpass
import hashlib
import http.cookiejar
import json
import os
import sys
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import uuid
from typing import Any

LOCAL_HOSTS = {"127.0.0.1", "localhost"}

# código -> (nome final, tipo, unidade)
VARIABLES: dict[str, tuple[str, str, str]] = {
    "peso": ("Peso", "decimal", "kg"),
    "diurese_volume": ("Volume de diurese", "integer", "mL"),
    "svd_calibre": ("Calibre da SVD", "integer", "Fr"),
    "sva_vezes": ("Sondagem de alívio (SVA), vezes", "integer", "vezes"),
    "constipacao_dias": ("Dias sem evacuar", "integer", "dias"),
    "diarreia_episodios": ("Episódios de diarreia", "integer", "vezes"),
    "melena_episodios": ("Episódios de melena", "integer", "vezes"),
}

NOTES = "Observações"

# modelo novo -> campos: ("var", código, grupo) ou ("notes", rótulo, None)
NEW_TEMPLATES: dict[str, dict[str, Any]] = {
    "Peso": {
        "description": "Pesagem do residente.",
        "fields": [("var", "peso", None), ("notes", NOTES, None)],
    },
    "Controle de diurese": {
        "description": "Cada esvaziamento da bolsa coletora é um registro.",
        "fields": [
            ("var", "diurese_volume", None),
            ("var", "urina_caracteristicas", None),
            ("notes", NOTES, None),
        ],
    },
}

ELIMINATIONS = "Eliminações"
ELIMINATIONS_ADD: list[tuple[str, str]] = [
    ("svd_calibre", "Sondagem urinária"),
    ("sva_vezes", "Sondagem urinária"),
    ("constipacao_dias", "Evacuação"),
    ("diarreia_episodios", "Evacuação"),
    ("melena_episodios", "Evacuação"),
]


class ApiFailure(RuntimeError):
    pass


def name_key(name: str) -> str:
    """Mesma regra do servidor (`definitions.name_key`)."""
    bare = "".join(
        c for c in unicodedata.normalize("NFKD", name) if not unicodedata.combining(c)
    )
    return " ".join(bare.casefold().split())


def field_key(template: str, part: str) -> str:
    """Chave estável no formato da tela: `f-` + 8 hex."""
    digest = hashlib.sha256(f"neonur-preconfig:{name_key(template)}:{part}".encode())
    return "f-" + digest.hexdigest()[:8]


def provisional_name(code: str) -> str:
    """Nome cujo código derivado no servidor é exatamente `code`."""
    return code.replace("_", " ").capitalize()


class Client:
    def __init__(self, base: str) -> None:
        self.base = base.rstrip("/")
        self.origin = self.base
        jar = http.cookiejar.CookieJar()
        self.opener = urllib.request.build_opener(
            urllib.request.HTTPCookieProcessor(jar)
        )

    def call(self, method: str, path: str, body: Any = None) -> tuple[int, Any]:
        data = None if body is None else json.dumps(body).encode()
        request = urllib.request.Request(self.base + path, data=data, method=method)
        request.add_header("Origin", self.origin)
        request.add_header("Accept", "application/json")
        if data is not None:
            request.add_header("Content-Type", "application/json")
        try:
            with self.opener.open(request, timeout=30) as response:
                raw = response.read()
                status = response.status
        except urllib.error.HTTPError as error:
            raw = error.read()
            status = error.code
        try:
            parsed = json.loads(raw) if raw else None
        except ValueError:
            parsed = None
        return status, parsed

    def ok(self, method: str, path: str, body: Any = None) -> Any:
        status, parsed = self.call(method, path, body)
        if status >= 400:
            raise ApiFailure(f"{method} {path} -> {status} {parsed}")
        return parsed


def login(client: Client, user: str, password: str) -> None:
    status, body = client.call(
        "POST", "/api/access/login", {"username": user, "password": password}
    )
    if status != 200:
        raise ApiFailure(f"login recusado ({status}): {body}")
    if body.get("mustChangePassword"):
        raise ApiFailure(
            "a conta precisa trocar a senha pela tela antes de usar o script"
        )
    if body.get("role") != "gestor":
        raise ApiFailure("a conta precisa ter o perfil gestor")


def ensure_variables(client: Client, dry: bool, log: list[str]) -> dict[str, dict]:
    found = {v["code"]: v for v in client.ok("GET", "/api/care/variables")["variables"]}
    by_name = {name_key(v["name"]): v for v in found.values()}
    for code, (name, kind, unit) in VARIABLES.items():
        content = {"name": name, "type": kind, "unit": unit, "min": None, "max": None}
        current = found.get(code)
        if current is not None:
            if (current["type"], current["unit"]) != (kind, unit):
                raise ApiFailure(
                    f"variável {code} já existe com tipo/unidade diferentes: "
                    f"{current['type']}/{current['unit']}"
                )
            if current["name"] != name:
                other = by_name.get(name_key(name))
                if other is not None and other["code"] != code:
                    log.append(
                        f"aviso: nome '{name}' já usado por {other['code']}; {code} mantém o nome atual"
                    )
                    continue
                log.append(f"variável {code}: renomear '{current['name']}' -> '{name}'")
                if not dry:
                    saved = client.ok(
                        "PUT",
                        f"/api/care/variables/{code}",
                        {
                            "requestId": str(uuid.uuid4()),
                            "version": current["version"],
                            "variable": {**content, "options": []},
                        },
                    )
                    found[code] = saved["variable"]
            continue
        clash = by_name.get(name_key(name))
        if clash is not None:
            raise ApiFailure(
                f"o nome '{name}' já pertence à variável {clash['code']}; ajuste o nome"
            )
        temp = provisional_name(code)
        log.append(f"variável {code}: criar ('{name}', {kind}, {unit})")
        if dry:
            continue
        created = client.ok(
            "POST",
            "/api/care/variables",
            {"requestId": str(uuid.uuid4()), "variable": {**content, "name": temp}},
        )["variable"]
        if created["code"] != code:
            raise ApiFailure(
                f"o servidor gerou o código {created['code']} em vez de {code}"
            )
        if temp != name:
            created = client.ok(
                "PUT",
                f"/api/care/variables/{code}",
                {
                    "requestId": str(uuid.uuid4()),
                    "version": created["version"],
                    "variable": {**content, "options": []},
                },
            )["variable"]
        found[code] = created
    return found


def _new_field(template: str, spec: tuple[str, str, str | None]) -> dict[str, Any]:
    kind, value, group = spec
    if kind == "var":
        return {
            "key": field_key(template, value),
            "variable": value,
            "label": value,
            "type": "text",
            "group": group,
            "required": False,
        }
    return {
        "key": field_key(template, "observacoes"),
        "label": value,
        "type": "textarea",
        "group": group,
        "required": False,
    }


def _as_sent(field: dict[str, Any]) -> dict[str, Any]:
    """Campo como a tela o devolve ao salvar (sem o que é só de leitura)."""
    return {k: v for k, v in field.items() if k != "linkedFrom"}


def ensure_templates(client: Client, dry: bool, log: list[str]) -> None:
    templates = client.ok("GET", "/api/care/templates")["templates"]
    by_name = {name_key(t["name"]): t for t in templates}
    for name, spec in NEW_TEMPLATES.items():
        if name_key(name) in by_name:
            continue
        fields = [_new_field(name, item) for item in spec["fields"]]
        log.append(
            f"modelo '{name}': criar com "
            + ", ".join(f"{f['key']}={f.get('variable') or f['label']}" for f in fields)
        )
        if not dry:
            client.ok(
                "POST",
                "/api/care/templates",
                {
                    "requestId": str(uuid.uuid4()),
                    "definition": {
                        "name": name,
                        "description": spec["description"],
                        "fields": fields,
                    },
                },
            )
    current = by_name.get(name_key(ELIMINATIONS))
    if current is None:
        raise ApiFailure(f"modelo '{ELIMINATIONS}' não encontrado")
    detail = client.ok("GET", f"/api/care/templates/{current['id']}")["template"]
    present = {f.get("variable") for f in detail["fields"]}
    keys = {f["key"] for f in detail["fields"]}
    missing = [
        _new_field(ELIMINATIONS, ("var", code, group))
        for code, group in ELIMINATIONS_ADD
        if code not in present
    ]
    clashing = [f["key"] for f in missing if f["key"] in keys]
    if clashing:
        raise ApiFailure(
            f"chave já usada em '{ELIMINATIONS}' por outro campo: {clashing}"
        )
    if not missing:
        return
    if len(detail["fields"]) + len(missing) > 40:  # MAX_FIELDS de definitions.py
        raise ApiFailure(f"'{ELIMINATIONS}' passaria de 40 campos")
    log.append(
        f"modelo '{ELIMINATIONS}' v{detail['version']}: acrescentar "
        + ", ".join(f"{f['key']}={f['variable']}" for f in missing)
    )
    if dry:
        return
    result = client.ok(
        "PUT",
        f"/api/care/templates/{detail['id']}",
        {
            "requestId": str(uuid.uuid4()),
            "version": detail["version"],
            "definition": {
                "name": detail["name"],
                "description": detail["description"],
                "fields": [_as_sent(f) for f in detail["fields"]] + missing,
            },
        },
    )
    log.append(
        f"modelo '{ELIMINATIONS}': agora na versão {result['template']['version']}"
    )


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--url", required=True, help="URL base do app, ex.: http://127.0.0.1:8000"
    )
    parser.add_argument("--user", required=True, help="usuário com perfil gestor")
    parser.add_argument("--dry-run", action="store_true", help="só lista o que faria")
    parser.add_argument(
        "--allow-remote", action="store_true", help="aceita host não local"
    )
    args = parser.parse_args()
    parts = urllib.parse.urlsplit(args.url)
    if parts.scheme not in {"http", "https"} or not parts.hostname:
        print("URL inválida.")
        return 2
    if parts.hostname not in LOCAL_HOSTS and not args.allow_remote:
        print("Recusado: host não local. Use --allow-remote só com autorização.")
        return 2
    password = os.environ.get("NEONUR_PASSWORD") or getpass.getpass("Senha: ")
    client = Client(f"{parts.scheme}://{parts.netloc}")
    log: list[str] = []
    try:
        login(client, args.user, password)
        ensure_variables(client, args.dry_run, log)
        ensure_templates(client, args.dry_run, log)
    except ApiFailure as error:
        for line in log:
            print(line)
        print(f"Falhou: {error}")
        return 1
    finally:
        client.call("POST", "/api/access/logout")
    if not log:
        print("Nada a fazer: a pré-configuração já está aplicada.")
    for line in log:
        print(("[dry-run] " if args.dry_run else "") + line)
    return 0


if __name__ == "__main__":
    sys.exit(main())
