"""QR do residente (006, US2, T017–T019): conteúdo decodificado, origem, nada pessoal, retorno.

Não há leitor de QR no ambiente (sem zbar/Pillow): o PNG é decodificado aqui só com a
biblioteca padrão e cada módulo é comparado à matriz que o `segno` gera para a URL esperada.
Pixels iguais à matriz da URL = o celular lê exatamente essa URL.
"""

import struct
import uuid
import zlib
from urllib.parse import parse_qs, urlparse

import pytest
import segno
from fastapi.testclient import TestClient

from app.access.returnpath import safe_return_path
from tests.test_residents_routes import PASSWORD, build, create, login

SCALE, BORDER = 10, 4


def _paeth(a: int, b: int, c: int) -> int:
    p = a + b - c
    pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
    if pa <= pb and pa <= pc:
        return a
    return b if pb <= pc else c


def decode_png(data: bytes) -> list[list[bool]]:
    """Devolve a imagem como linhas de pixels escuros (True) — PNG de 8 bits ou menos."""
    assert data[:8] == b"\x89PNG\r\n\x1a\n"
    pos, idat, palette = 8, b"", None
    width = height = depth = color = 0
    while pos < len(data):
        (length,) = struct.unpack(">I", data[pos : pos + 4])
        kind, body = data[pos + 4 : pos + 8], data[pos + 8 : pos + 8 + length]
        pos += 12 + length
        if kind == b"IHDR":
            width, height, depth, color, _, _, interlace = struct.unpack(">IIBBBBB", body)
            assert interlace == 0
        elif kind == b"PLTE":
            palette = [tuple(body[i : i + 3]) for i in range(0, len(body), 3)]
        elif kind == b"IDAT":
            idat += body
    assert color in (0, 3) and depth in (1, 2, 4, 8), (color, depth)
    raw = zlib.decompress(idat)
    stride = (width * depth + 7) // 8
    rows, previous, offset = [], bytearray(stride), 0
    for _ in range(height):
        kind, line = raw[offset], bytearray(raw[offset + 1 : offset + 1 + stride])
        offset += 1 + stride
        for i in range(stride):
            left = line[i - 1] if i else 0
            up, corner = previous[i], previous[i - 1] if i else 0
            predictor = (0, left, up, (left + up) // 2, _paeth(left, up, corner))[kind]
            line[i] = (line[i] + predictor) & 0xFF
        previous = line
        per_byte, mask = 8 // depth, (1 << depth) - 1
        values = [
            (line[x // per_byte] >> (8 - depth * (x % per_byte + 1))) & mask for x in range(width)
        ]
        if color == 3:
            assert palette is not None
            rows.append([sum(palette[v]) < 3 * 128 for v in values])
        else:
            rows.append([v < (mask + 1) / 2 for v in values])
    return rows


def modules(png: bytes) -> list[list[bool]]:
    pixels = decode_png(png)
    size = len(pixels) // SCALE - 2 * BORDER
    center = SCALE // 2
    return [
        [pixels[(BORDER + r) * SCALE + center][(BORDER + c) * SCALE + center] for c in range(size)]
        for r in range(size)
    ]


def expected_modules(url: str) -> list[list[bool]]:
    return [[bool(cell) for cell in row] for row in segno.make(url, error="m").matrix]


def _client(tmp_path, origins, username="gestora"):
    app, _, _ = build(tmp_path, origins=origins)
    client = TestClient(app, headers={"Origin": origins[0]})
    client.__enter__()
    response = client.post("/api/access/login", json={"username": username, "password": PASSWORD})
    assert response.status_code == 200
    return app, client


def test_png_decodificado_tem_a_url_do_perfil_com_a_primeira_origem(tmp_path):
    app, client = _client(tmp_path, ("https://casa.test", "https://outra.test"))
    try:
        resident = create(client, {"name": "Maria da Silva", "cpf": "52998224725", "room": "12"})
        url = f"https://casa.test/app/residentes/{resident['id']}"
        assert resident["qrUrl"] == url
        response = client.get(f"/api/residents/{resident['id']}/qr.png")
        assert response.status_code == 200
        assert response.headers["content-type"] == "image/png"
        assert modules(response.content) == expected_modules(url)
        assert modules(response.content) != expected_modules(
            f"https://outra.test/app/residentes/{resident['id']}"
        )
    finally:
        client.__exit__(None, None, None)


def test_nada_pessoal_no_conteudo_no_nome_do_arquivo_nem_nos_cabecalhos(tmp_path):
    app, client = _client(tmp_path, ("https://casa.test",))
    try:
        resident = create(client, {"name": "Maria da Silva", "cpf": "52998224725", "room": "12"})
        response = client.get(f"/api/residents/{resident['id']}/qr.png")
        disposition = response.headers["content-disposition"]
        assert disposition == 'attachment; filename="qr-residente.png"'
        headers = " ".join(f"{k}: {v}" for k, v in response.headers.items())
        for secret in ("Maria", "Silva", "52998224725", "529.982.247-25"):
            assert secret not in headers
            assert secret.encode() not in response.content
        # O conteúdo é exatamente a URL com o id (nenhum outro dado cabe na mesma matriz).
        url = f"https://casa.test/app/residentes/{resident['id']}"
        assert modules(response.content) == expected_modules(url)
    finally:
        client.__exit__(None, None, None)


def test_barra_final_da_origem_nao_duplica_e_id_e_estavel(tmp_path):
    app, client = _client(tmp_path, ("https://casa.test/",))
    try:
        resident = create(client, {"name": "Ana Lima"})
        assert resident["qrUrl"] == f"https://casa.test/app/residentes/{resident['id']}"
        first = client.get(f"/api/residents/{resident['id']}/qr.png").content
        renamed = client.patch(
            f"/api/residents/{resident['id']}",
            json={
                "requestId": str(uuid.uuid4()),
                "version": resident["version"],
                "data": {"name": "Ana Paula"},
            },
        )
        assert renamed.status_code == 200, renamed.text
        assert client.get(f"/api/residents/{resident['id']}/qr.png").content == first
    finally:
        client.__exit__(None, None, None)


def test_todos_os_perfis_baixam_o_qr_e_inexistente_e_404_sem_dados(tmp_path):
    app, client = _client(tmp_path, ("https://app.test",))
    try:
        resident = create(client, {"name": "Ana Lima"})
        caregiver = login(app, "cuidadora")
        assert caregiver.get(f"/api/residents/{resident['id']}/qr.png").status_code == 200
        for missing in (str(uuid.uuid4()), "nao-existe"):
            response = caregiver.get(f"/api/residents/{missing}/qr.png")
            assert response.status_code == 404
            assert response.json() == {"error": "not-found"}
        anonymous = TestClient(app, headers={"Origin": "https://app.test"})
        assert anonymous.get(f"/api/residents/{resident['id']}/qr.png").status_code == 401
    finally:
        client.__exit__(None, None, None)


@pytest.mark.parametrize("suffix", ["", "/qr", "/editar"])
def test_retorno_para_o_residente_e_aceito_e_sobrevive_ao_login(tmp_path, suffix):
    path = f"/app/residentes/{uuid.uuid4()}{suffix}"
    assert safe_return_path(path) == path
    app, _, _ = build(tmp_path)
    (tmp_path / "dist" / "index.html").write_text("<html><head></head><body></body></html>")
    with TestClient(app, follow_redirects=False) as anonymous:
        response = anonymous.get(path)
    assert response.status_code == 302
    location = urlparse(response.headers["location"])
    assert location.path == "/entrar"
    assert parse_qs(location.query) == {"retorno": [path]}
