"""Cópia diária e restauração dos arquivos dos residentes (021, ADR-011 §7).

Roda fora do servidor web (`python -m app.backup`), com identidade própria: o app nunca recebe
acesso ao cofre (FR-004). Regras em .sdd/specs/021-preparacao-dados-reais/logic/backup.md.
"""
