"""Montagem do documento do relatório (019): puro, sem banco, sem relógio próprio.

A tela desenha este documento e o PDF renderiza o mesmo (D-001): toda regra, total e formatação
fica aqui. Regras em .sdd/specs/019-historico-pdf-residente/logic/report.md; formato em
contracts/api.md; textos do protótipo `.docs/prototipos/relatorio-residente/`.
"""

from collections.abc import Collection, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import date, datetime, time
from decimal import ROUND_HALF_UP, Decimal
from itertools import pairwise
from typing import Any

from app.care.models import Definition, FieldDef
from app.care.routine import house_instant, window_open
from app.care.schedule import local_now
from app.care.task_models import Correction, TaskRecord
from app.care.variable_models import Observation, VariableRecord
from app.medication import rules as medication_rules
from app.medication.doses import occurrences
from app.medication.models import AdministrationRecord, MedRecord
from app.reports.period import Period, br_date
from app.residents import assessment_schema
from app.residents.assessments import AssessmentRecord, AssessmentVersion
from app.supplies.models import UseRecord
from app.supplies.rules import name_key

CONTENT_BLOCKS = ("measures", "care", "medication", "supplies")
ALL_BLOCKS = ("highlights", *CONTENT_BLOCKS)
TITLES = {
    "highlights": "Destaques do período",
    "measures": "Medições",
    "care": "Cuidados",
    "medication": "Medicamentos",
    "supplies": "Materiais",
    "authors": "Autores dos registros",
}
BLOCK_LABELS = {**TITLES, "highlights": "Destaques"}
NOTES = {
    "highlights": "Exceções primeiro: o que pede atenção, em ordem de dia e hora. Itens "
    '"em aberto" (ainda no prazo de registro) não entram.',
    "measures": "Variáveis numéricas com ao menos um valor no período. ▲ acima e ▼ abaixo da "
    "faixa que valia na medição. Sem gráficos.",
    "care": "Grade de cada cuidado previsto e, em seguida, os registros descritivos.",
    "medication": "Medicamentos vigentes no último dia do período, a grade de doses e o "
    "detalhamento só das exceções.",
    "supplies": "Quantidades usadas, sem valores. Usos anulados não aparecem.",
    "authors": "Cada registro foi feito com login individual; as iniciais identificam a pessoa "
    "neste documento.",
}
CARE_LEGEND = (
    "R realizado · N não realizado · SR sem registro (prazo encerrado) · … em aberto (ainda no "
    "prazo) · * corrigido, ver nota · RNG Rotina não gerada naquele dia (sem tarefas, então sem "
    "como apontar falta) · célula vazia: nada previsto. Embaixo: iniciais de quem registrou."
)
DOSE_LEGEND = (
    "A administrado · NA não administrado · SR sem registro (prazo encerrado) · … em aberto · "
    "* corrigido · RNG Rotina não gerada · sombreado: fora da vigência daquela dose · na dose "
    'variável, a quantidade aplicada aparece na célula. "Se necessário" e medicamentos fora da '
    "Rotina ficam só nos detalhamentos."
)
# Rótulos das telas (`medication/labels.ts`, `care/routine/messages.ts`), conferidos em teste.
FORM_LABELS = {
    "comprimido": "Comprimido",
    "capsula": "Cápsula",
    "gotas": "Gotas",
    "solucao_oral": "Solução oral",
    "xarope": "Xarope",
    "injetavel": "Injetável",
    "pomada_creme": "Pomada / creme",
    "adesivo": "Adesivo",
    "colirio": "Colírio",
    "inalacao": "Inalação",
    "supositorio": "Supositório",
    "outra": "Outra",
}
ROUTE_LABELS = {
    "oral": "Oral",
    "sublingual": "Sublingual",
    "topica": "Tópica",
    "ocular": "Ocular",
    "nasal": "Nasal",
    "inalatoria": "Inalatória",
    "retal": "Retal",
    "sonda": "Sonda",
    "subcutanea": "Subcutânea",
    "intramuscular": "Intramuscular",
    "endovenosa": "Endovenosa",
}
REASON_LABELS = {
    "refused": "Recusou",
    "away": "Ausente",
    "hospital": "Em hospital",
    "asleep": "Dormindo",
    "held": "Retida por orientação",
    "out_of_stock": "Medicamento em falta",
    "other": "Outro",
}
SKIP_LABELS = {
    "refused": "Recusou",
    "away": "Ausente/fora da casa",
    "hospital": "Hospitalizado",
    "asleep": "Dormindo",
    "other": "Outro",
}
ROLE_LABELS = {"gestor": "Gestor", "enfermeiro": "Enfermeiro", "cuidador": "Cuidador"}
ASSESSMENT_MEASURE_NAMES = {
    "peso": "Peso",
    "altura": "Altura",
    "pressao_sistolica": "Pressão sistólica",
    "pressao_diastolica": "Pressão diastólica",
    "frequencia_cardiaca": "Frequência cardíaca (FC)",
    "pulso": "Pulso",
    "frequencia_respiratoria": "Frequência respiratória (FR)",
    "temperatura": "Temperatura",
}
_WEEKDAYS = ("seg", "ter", "qua", "qui", "sex", "sáb", "dom")
_SYSTOLIC, _DIASTOLIC, _PRESSURE = "pressao_sistolica", "pressao_diastolica", "PA mmHg"
_NEW_CHUNK = (1, 16)
_CHUNK = 16
_BAND = 6  # variáveis por tabela: mais que isso parte os títulos no meio das palavras

Cell = dict[str, Any]
Unit = dict[str, Any]


@dataclass(frozen=True, slots=True)
class Person:
    name: str
    role: str | None
    registration: str | None = None


@dataclass(frozen=True, slots=True)
class Source:
    """Tudo o que o documento lê, já filtrado pelo período e pelos módulos ligados."""

    resident: Mapping[str, Any]  # {id, name, recordNumber, archived}
    institution: Mapping[str, Any]
    period: Period
    now: datetime
    generated_by: Mapping[str, str]
    available: tuple[str, ...]
    tasks: Sequence[TaskRecord] = ()  # sem canceladas
    definitions: Mapping[str, Definition] = field(default_factory=dict)  # por id da tarefa
    corrections: Mapping[str, Sequence[Correction]] = field(default_factory=dict)
    observations: Sequence[Observation] = ()
    variables: Sequence[VariableRecord] = ()  # na ordem do catálogo
    not_generated: Collection[date] = ()
    medications: Sequence[MedRecord] = ()
    administrations: Sequence[AdministrationRecord] = ()  # inclui os substituídos
    uses: Sequence[UseRecord] = ()  # vigentes, sem anulados
    previous_uses: Mapping[str, UseRecord] = field(default_factory=dict)
    assessments: Sequence[AssessmentRecord] = ()  # todas; o builder filtra o período
    # das corrigidas do período, por id: da versão 1 à vigente
    assessment_versions: Mapping[str, Sequence[AssessmentVersion]] = field(default_factory=dict)
    people: Mapping[str, Person] = field(default_factory=dict)  # por id da conta

    def period_assessments(self) -> list[AssessmentRecord]:
        return [a for a in self.assessments if self.period.holds_day(a.current.assessed_on)]

    def empty(self) -> bool:
        return not (self.tasks or self.administrations or self.uses or self.period_assessments())


# Formatação --------------------------------------------------------------------------------------
def cell(
    text: str, *, sub: str | None = None, note: str | None = None, tone: str | None = None
) -> Cell:
    extras = {"sub": sub, "note": note, "tone": tone}
    return {"text": text, **{k: v for k, v in extras.items() if v}}


def table(
    key: str,
    columns: Sequence[str],
    rows: Sequence[Sequence[Cell]],
    *,
    title: str | None = None,
    note: str | None = None,
) -> Unit:
    extras = {"title": title, "note": note}
    return {
        "type": "table",
        "key": key,
        "columns": list(columns),
        "rows": [list(row) for row in rows],
        **{k: v for k, v in extras.items() if v},
    }


def empty_unit(text: str) -> Unit:
    return {"type": "empty", "text": text}


def num(value: Decimal) -> str:
    """Valor como gravado, sem zeros à direita, com vírgula."""
    text = format(value, "f")
    if "." in text:
        text = text.rstrip("0").rstrip(".")
    return text.replace(".", ",")


def _vitals(version: AssessmentVersion) -> dict[str, tuple[Decimal, str]]:
    """Medidas de uma versão da avaliação: código -> (valor, unidade do esquema).

    Das respostas, não de `measures`: o store PostgreSQL não devolve a lista na leitura."""
    data = version.data.get("vitals", {})
    return {
        code: (Decimal(str(data[key])), unit)
        for key, (code, unit, *_limits) in assessment_schema.MEASURES.items()
        if key in data
    }


def _mean(values: Sequence[Decimal]) -> str:
    total = sum(values, Decimal()) / len(values)
    return format(total.quantize(Decimal("0.1"), ROUND_HALF_UP), "f").replace(".", ",")


def _plural(count: int, one: str, many: str) -> str:
    return f"{count} {one if count == 1 else many}"


def _day(day: date) -> str:
    return f"{_WEEKDAYS[day.weekday()]} {day:%d/%m}"


def _hm(at: datetime) -> str:
    return f"{local_now(at):%H:%M}"


def _stamp(at: datetime) -> str:
    return f"{local_now(at):%d/%m} às {local_now(at):%H:%M}"


def _before_time(was: datetime, now: datetime) -> str:
    """Horário anterior numa nota de correção; vazio se o minuto não mudou."""
    was, now = local_now(was), local_now(now)
    if f"{was:%d/%m %H:%M}" == f"{now:%d/%m %H:%M}":
        return ""
    day = f" em {was:%d/%m}" if was.date() != now.date() else ""
    return f"{day} às {was:%H:%M}"


def _mark(alert: str | None, text: str) -> str:
    return {"high": f"▲ {text}", "low": f"▼ {text}"}.get(alert or "", text)


def _range(low: Decimal | None, high: Decimal | None, unit: str | None) -> str:
    suffix = f" {unit}" if unit else ""
    if low is not None and high is not None:
        return f"{num(low)}–{num(high)}{suffix}"
    if high is not None:
        return f"até {num(high)}{suffix}"
    if low is not None:
        return f"a partir de {num(low)}{suffix}"
    return "sem faixa"


def _value(definition_field: FieldDef | None, value: Any) -> str:
    if isinstance(value, bool):
        return "Sim" if value else "Não"
    if isinstance(value, list):
        return ", ".join(str(item) for item in value)
    if definition_field is not None and definition_field.type in ("integer", "decimal"):
        unit = f" {definition_field.unit}" if definition_field.unit else ""
        return str(value).replace(".", ",") + unit
    return str(value)


def chunks(days: Sequence[date]) -> list[list[date]]:
    """Quinzenas: corta antes do dia 1 e do dia 16, e nunca passa de 16 colunas."""
    found: list[list[date]] = []
    for day in days:
        if not found or len(found[-1]) >= _CHUNK or day.day in _NEW_CHUNK:
            found.append([])
        found[-1].append(day)
    return found


def initials(name: str) -> str:
    words = name.split()
    if not words:
        return "?"
    letters = words[0][0] + (words[-1][0] if len(words) > 1 else "")
    return letters.upper()


def _initials_of(people: Mapping[str, str]) -> dict[str, str]:
    """id -> iniciais, sem repetir: ordem por (nome, id) dá AL, AL2…"""
    found: dict[str, str] = {}
    seen: dict[str, int] = {}
    for account_id, name in sorted(people.items(), key=lambda i: (i[1].casefold(), i[0])):
        base = initials(name)
        seen[base] = seen.get(base, 0) + 1
        found[account_id] = base if seen[base] == 1 else f"{base}{seen[base]}"
    return found


# Montagem ----------------------------------------------------------------------------------------
def build(source: Source, chosen: Collection[str]) -> dict[str, Any]:
    """Documento completo. `chosen`: blocos pedidos (já validados)."""
    included = [key for key in ALL_BLOCKS if key in chosen and key in source.available]
    document = {
        "resident": dict(source.resident),
        "institution": dict(source.institution),
        "period": _period_view(source.period),
        "generatedAt": local_now(source.now).strftime("%Y-%m-%dT%H:%M"),
        "generatedBy": dict(source.generated_by),
        "availableBlocks": list(source.available),
        "empty": source.empty(),
        "blocks": [],
    }
    if document["empty"]:
        return document
    # Duas passadas: a primeira descobre quem aparece; a segunda escreve com as iniciais.
    first = _Builder(source, included, {})
    first.blocks()
    second = _Builder(source, included, _initials_of(first.authors))
    document["blocks"] = [*second.blocks(), second.authors_block()]
    return document


def _period_view(period: Period) -> dict[str, Any]:
    view: dict[str, Any] = {
        "from": period.since.isoformat(),
        "to": period.until.isoformat(),
        "label": period.label,
    }
    if period.shift is not None:
        view["shift"] = {
            "key": period.shift.key,
            "name": period.shift.name,
            "start": f"{period.shift.start:%H:%M}",
            "end": f"{period.shift.end:%H:%M}",
        }
    return view


class _Builder:
    def __init__(self, source: Source, included: list[str], signs: Mapping[str, str]) -> None:
        self.source = source
        self.included = included
        self.signs = signs
        self.authors: dict[str, str] = {}  # id -> nome, só de quem aparece
        self.tasks = {task.id: task for task in source.tasks}
        self.care = [t for t in source.tasks if t.kind != "medication"]
        self.doses = [t for t in source.tasks if t.kind == "medication"]
        self.meds = {m.id: m for m in source.medications}
        self.admins = {a.id: a for a in source.administrations}
        current = [a for a in source.administrations if a.replaced_by_id is None]
        self.of_task = {a.task_id: a for a in current if a.task_id is not None}
        # Registro mais recente por (medicamento, horário previsto): dá nome às doses sem registro.
        self.latest: dict[tuple[str, time], AdministrationRecord] = {}
        for record in sorted(self.of_task.values(), key=lambda a: a.given_at):
            if record.scheduled_at is not None:
                slot = (record.medication_id, local_now(record.scheduled_at).time())
                self.latest[slot] = record
        self.loose = [a for a in current if a.task_id is None and source.period.holds(a.given_at)]
        self.observed: dict[str, list[Observation]] = {}
        for observation in source.observations:
            if observation.task_id in self.tasks:
                self.observed.setdefault(observation.task_id, []).append(observation)
        self.not_generated = set(source.not_generated)

    def who(self, account_id: str | None, fallback: str | None) -> str:
        if account_id is None:
            return "—"
        person = self.source.people.get(account_id)
        name = person.name if person else (fallback or "?")
        self.authors[account_id] = name
        return self.signs.get(account_id) or initials(name)

    def blocks(self) -> list[dict[str, Any]]:
        makers = {
            "highlights": self.highlights,
            "measures": self.measures,
            "care": self.care_units,
            "medication": self.medication,
            "supplies": self.supplies,
        }
        return [
            {"key": key, "title": TITLES[key], "note": NOTES[key], "units": makers[key]()}
            for key in self.included
        ]

    def authors_block(self) -> dict[str, Any]:
        rows = []
        for account_id, name in sorted(
            self.authors.items(), key=lambda i: (self.signs.get(i[0], ""), i[0])
        ):
            person = self.source.people.get(account_id)
            rows.append(
                [
                    cell(self.signs.get(account_id) or initials(name)),
                    cell(name),
                    cell(ROLE_LABELS.get(person.role or "", "—") if person else "—"),
                    cell((person.registration if person else None) or "—"),
                ]
            )
        columns = ["Iniciais", "Nome", "Perfil", "Registro profissional"]
        units = [table("authors", columns, rows)] if rows else [empty_unit("Sem autores.")]
        return {
            "key": "authors",
            "title": TITLES["authors"],
            "note": NOTES["authors"],
            "units": units,
        }

    # Situação (§4) -------------------------------------------------------------------------------
    def status(self, task: TaskRecord) -> str:
        if task.status == "completed":
            return "done"
        if task.status == "skipped":
            return "skipped"
        return "open" if window_open(task, self.source.now) else "missing"

    def task_name(self, task: TaskRecord) -> str:
        if task.title:
            return task.title
        definition = self.source.definitions.get(task.id)
        return definition.name if definition else "Cuidado"

    def fields(self, task: TaskRecord) -> Sequence[FieldDef]:
        definition = self.source.definitions.get(task.id)
        return definition.fields if definition else ()

    def skip_text(self, task: TaskRecord) -> str:
        reason = SKIP_LABELS.get(task.skip_reason or "", "Outro")
        return f"{reason} — {task.skip_note}" if task.skip_note else reason

    def care_correction(self, task: TaskRecord) -> tuple[str | None, set[str]]:
        """Nota e chaves corrigidas. Cada campo leva o valor anterior imediato DELE: uma correção
        posterior de outro campo não apaga a marca (FR-017)."""
        changed: set[str] = set()
        notes = []
        for found in reversed(self.source.corrections.get(task.id, ())):
            keys = {
                key
                for key in {*found.before, *found.after} - changed
                if found.before.get(key) != found.after.get(key)
            }
            if not keys:
                continue
            changed |= keys
            before = []
            for definition_field in self.fields(task):
                if definition_field.key in keys:
                    value = found.before.get(definition_field.key)
                    shown = "vazio" if value is None else _value(definition_field, value)
                    before.append(f"{definition_field.label} {shown}")
            what = ", ".join(before) or "outro valor"
            notes.append(self.corrected_note(what, found.actor_id, found.actor_name, found.at))
        return " ".join(notes) or None, changed

    def corrected_note(self, before: str, actor_id: str, actor_name: str, at: datetime) -> str:
        return f"* corrigido: antes {before}; por {self.who(actor_id, actor_name)} em {_stamp(at)}"

    # Destaques -----------------------------------------------------------------------------------
    def highlights(self) -> list[Unit]:
        items: list[tuple[date, str, str, str, str, str | None, str | None]] = []
        included = set(self.included)
        for task in self.care:
            status, at = self.status(task), f"{task.time:%H:%M}"
            name = self.task_name(task)
            author = (task.done_by_id, task.done_by_name)
            if "care" in included and status == "skipped":
                detail = f"{name}: {self.skip_text(task)}"
                items.append((task.day, at, "Não realizado", "alert", detail, *author))
            if "care" in included and status == "missing":
                detail = f"{name}: nenhum registro até o fim do prazo"
                items.append((task.day, at, "Sem registro", "alert", detail, None, None))
            if status != "done":
                continue
            found = self.observed.get(task.id, [])
            # Só o que o documento mostra: em Cuidados saem os campos livres e, sem o bloco
            # Medições, todos os números; em Medições, só os que têm variável.
            outside = [
                o
                for o in found
                if o.data.alert
                and o.data.number is not None
                and ("care" in included or ("measures" in included and o.data.variable is not None))
            ]
            if outside:
                parts = []
                for o in outside:
                    data = o.data
                    unit = f" {data.unit}" if data.unit else ""
                    label = self.variable_name(data.variable) or data.field_label
                    value = _mark(data.alert, num(data.number))
                    band = _range(data.range_min, data.range_max, data.unit)
                    parts.append(f"{label} {value}{unit} (faixa {band})")
                detail = f"{name}: " + "; ".join(parts)
                items.append((task.day, at, "Fora da faixa", "alert", detail, *author))
            if "care" in included:
                for o in found:
                    if o.data.variable == "intercorrencias" and o.data.text:
                        detail = o.data.text
                        items.append((task.day, at, "Intercorrência", "warn", detail, *author))
        if "medication" in included:
            for task in self.doses:
                status, at = self.status(task), f"{task.time:%H:%M}"
                record = self.of_task.get(task.id)
                if status == "skipped" and record is not None:
                    detail = f"{self.dose_name(record)}: {self.reason_text(record)}"
                    items.append(
                        (
                            task.day,
                            at,
                            "Não administrado",
                            "alert",
                            detail,
                            record.actor_id,
                            record.actor_name,
                        )
                    )
                if status == "missing":
                    detail = f"{self.dose_label(task)}: nenhum registro até o fim do prazo"
                    items.append((task.day, at, "Sem registro", "alert", detail, None, None))
            for record in self.prn():
                when = local_now(record.given_at)
                given = record.outcome == "given"
                if given:
                    dose = self.amount(record) or record.snapshot.dose
                    detail = f"{self.dose_name(record)}, {dose}"
                    if record.note:
                        detail += f": {record.note}"
                else:  # corrigida para "não administrou": não pode parecer dose dada
                    detail = f"{self.dose_name(record)}: {self.reason_text(record)}"
                items.append(
                    (
                        when.date(),
                        f"{when:%H:%M}",
                        "Se necessário" if given else "Não administrado",
                        "info" if given else "alert",
                        detail,
                        record.actor_id,
                        record.actor_name,
                    )
                )
        if included & {"care", "medication"}:
            for day in sorted(self.not_generated):
                detail = (
                    "Ninguém abriu a Rotina a tempo: o sistema não criou as tarefas deste dia, "
                    "então não há como apontar o que ficou sem registro."
                )
                items.append((day, "", "Rotina não gerada", "warn", detail, None, None))

        units: list[Unit] = []
        cards = self.cards()
        if cards:
            units.append({"type": "cards", "key": "counts", "cards": cards})
        if not items:
            units.append(empty_unit("Nenhuma exceção registrada no período."))
            return units
        rows = [
            [
                cell(f"{_day(day)} {at}".strip()),
                cell(kind, tone=tone),
                cell(detail),
                cell(self.who(actor_id, actor_name)),
            ]
            for day, at, kind, tone, detail, actor_id, actor_name in sorted(
                items, key=lambda i: (i[0], i[1], i[2], i[4])
            )
        ]
        columns = ["Dia e hora", "O quê", "Detalhe", "Autor"]
        units.append(table("highlights", columns, rows))
        return units

    def cards(self) -> list[dict[str, str]]:
        found = []
        if "care" in self.included:
            count = [self.status(t) for t in self.care]
            text = " · ".join(
                (
                    _plural(count.count("done"), "realizado", "realizados"),
                    _plural(count.count("skipped"), "não realizado", "não realizados"),
                    f"{count.count('missing')} sem registro",
                    f"{count.count('open')} em aberto",
                )
            )
            found.append({"key": "care", "title": "Cuidados", "text": text})
        if "medication" in self.included:
            count = [self.status(t) for t in self.doses]
            prn = [record.outcome for record in self.prn()]
            not_given = count.count("skipped") + prn.count("not_given")
            text = " · ".join(
                (
                    _plural(count.count("done"), "administrada", "administradas"),
                    _plural(not_given, "não administrada", "não administradas"),
                    f"{count.count('missing')} sem registro",
                    f"{count.count('open')} em aberto",
                    f"{prn.count('given')} se necessário",
                )
            )
            found.append({"key": "medication", "title": "Medicamentos", "text": text})
        if "supplies" in self.included:
            diapers = sum(
                u.quantity
                for u in self.source.uses
                if name_key(u.snapshot.category).startswith("fralda")
            )
            kinds = len({u.item_id for u in self.source.uses})
            parts = [_plural(diapers, "fralda", "fraldas")] if diapers else []
            parts.append(_plural(kinds, "material usado", "materiais usados"))
            text = " · ".join(parts) + " (só quantidades)"
            found.append({"key": "supplies", "title": "Materiais", "text": text})
        return found

    # Medições ------------------------------------------------------------------------------------
    def variable_name(self, code: str | None) -> str | None:
        for variable in self.source.variables:
            if variable.code == code:
                return variable.content.name
        return ASSESSMENT_MEASURE_NAMES.get(code or "")

    def unit_of(self, code: str) -> str | None:
        for variable in self.source.variables:
            if variable.code == code:
                return variable.content.unit
        return None

    def assessment_correction(self, assessment: AssessmentRecord) -> tuple[str | None, set[str]]:
        """Nota e códigos das medidas corrigidas (e do dia), cada uma com o valor anterior
        imediato dela: a linha mostra só isso, e corrigir texto não tira a marca (FR-017)."""
        changed: set[str] = set()
        notes, day_done = [], False
        versions = self.source.assessment_versions.get(assessment.id, ())
        for before, after in reversed(list(pairwise(versions))):
            old, new = _vitals(before), _vitals(after)
            codes = {c for c in {*old, *new} - changed if old.get(c) != new.get(c)}
            moved = not day_done and before.assessed_on != after.assessed_on
            if not (codes or moved):
                continue
            changed |= codes
            day_done = day_done or moved
            parts = [f"em {before.assessed_on:%d/%m}"] if moved else []
            for code, unit, *_limits in assessment_schema.MEASURES.values():
                if code not in codes:
                    continue
                shown = "vazio"
                if code in old:
                    shown = f"{num(old[code][0])} {self.unit_of(code) or unit}"
                parts.append(f"{self.variable_name(code)} {shown}")
            notes.append(
                self.corrected_note(
                    ", ".join(parts), after.actor_id, after.actor_name, after.recorded_at
                )
            )
        return " ".join(notes) or None, changed

    def measure_rows(self) -> list[dict[str, Any]]:
        """Um item por atendimento (ou avaliação) com ao menos um valor numérico."""
        found: list[dict[str, Any]] = []
        for task_id, observations in self.observed.items():
            task = self.tasks[task_id]
            values = {
                o.data.variable: (o.data.number, o.data)
                for o in observations
                if o.data.kind == "number" and o.data.variable is not None
            }
            if not values or task.kind == "medication":
                continue
            note, changed = self.care_correction(task)
            text = [
                (f.label, str(task.values[f.key]))
                for f in self.fields(task)
                if f.type == "textarea" and task.values and task.values.get(f.key)
            ]
            # Com mais de uma, só o rótulo diz qual é qual.
            text = [f"{label}: {t}" if len(text) > 1 else t for label, t in text]
            measured = max(o.measured_at for o in observations)
            found.append(
                {
                    "day": task.day,
                    "time": f"{task.time:%H:%M}",
                    "at": measured,
                    "values": {
                        code: (number, data.alert, data.unit, data.range_min, data.range_max)
                        for code, (number, data) in values.items()
                    },
                    "changed": {
                        data.variable for _n, data in values.values() if data.field_key in changed
                    },
                    "text": " · ".join(text),
                    "note": note,
                    "author": (task.done_by_id, task.done_by_name),
                    "assessment": False,
                }
            )
        oldest = sorted(
            self.source.assessments,
            key=lambda a: (a.current.assessed_on, a.created_at, a.id),
        )
        admission = oldest[0].id if oldest else None
        for assessment in self.source.period_assessments():
            current = assessment.current
            measured = {
                code: (number, None, unit, None, None)
                for code, (number, unit) in _vitals(current).items()
            }
            note, changed = self.assessment_correction(assessment)
            if not (measured or note):  # correção que apagou tudo continua aparecendo
                continue
            # A hora é a da medição (versão 1), não a da correção.
            taken = local_now(assessment.created_at)
            kind = "admissão" if assessment.id == admission else "reavaliação"
            found.append(
                {
                    "day": current.assessed_on,
                    "time": f"{taken:%H:%M}",
                    "at": datetime.combine(current.assessed_on, taken.time(), taken.tzinfo),
                    "values": measured,
                    "changed": changed,
                    "text": f"Avaliação de enfermagem ({kind})",
                    "note": note,
                    "author": (current.actor_id, current.actor_name),
                    "assessment": True,
                }
            )
        return sorted(found, key=lambda r: (r["day"], r["time"], r["at"]))

    def measures(self) -> list[Unit]:
        rows = self.measure_rows()
        if not rows:
            return [empty_unit("Nenhuma medição no período.")]
        order = [v.code for v in self.source.variables]
        used = {code for row in rows for code in row["values"]}
        codes = [c for c in order if c in used]
        codes += sorted(used - set(codes), key=lambda c: (self.variable_name(c) or c, c))

        summary, units_of = [], {}
        for code in codes:
            series = [(row["at"], *row["values"][code]) for row in rows if code in row["values"]]
            series.sort(key=lambda item: item[0])
            last_at, last, last_alert, unit, _low, _high = series[-1]
            # A avaliação de enfermagem não tem faixa e escreve a unidade do jeito dela: faixa da
            # última medição da Rotina e unidade do catálogo.
            routine = [
                row["values"][code]
                for row in sorted(rows, key=lambda r: r["at"])
                if code in row["values"] and not row["assessment"]
            ]
            low, high = (routine[-1][3], routine[-1][4]) if routine else (None, None)
            unit = self.unit_of(code) or unit
            units_of[code] = unit
            numbers = [item[1] for item in series]
            smallest = min(series, key=lambda item: item[1])
            largest = max(series, key=lambda item: item[1])
            outside = sum(1 for item in series if item[2])
            name = self.variable_name(code) or code
            summary.append(
                [
                    cell(f"{name} ({unit})" if unit else name),
                    cell(_range(low, high, unit)),
                    cell(str(len(series))),
                    self.number_cell(smallest[1], smallest[2]),
                    self.number_cell(largest[1], largest[2]),
                    cell(_mean(numbers)),
                    self.number_cell(last, last_alert, sub=f"{local_now(last_at):%d/%m %H:%M}"),
                    cell(str(outside), tone="alert" if outside else None),
                ]
            )

        columns: list[str] = []  # códigos; a pressão vira uma coluna só
        for code in codes:
            if code in (_SYSTOLIC, _DIASTOLIC):
                if _PRESSURE not in columns:
                    columns.append(_PRESSURE)
            else:
                columns.append(code)
        heads = [
            column
            if column == _PRESSURE
            else " ".join(filter(None, (self.variable_name(column) or column, units_of[column])))
            for column in columns
        ]
        authors = [self.who(*row["author"]) for row in rows]
        bands = [range(i, min(i + _BAND, len(columns))) for i in range(0, len(columns), _BAND)]
        bands = bands or [range(0)]  # só correções que apagaram as medidas
        tables = []
        for number, band in enumerate(bands):
            body = []
            for row, author in zip(rows, authors, strict=True):
                values = [self.measure_cell(row, columns[i]) for i in band]
                # A primeira faixa lista todos os atendimentos, com a observação e a nota.
                if number and not any(value["text"] for value in values):
                    continue
                observation = [] if number else [cell(row["text"], note=row["note"])]
                start = [cell(_day(row["day"])), cell(row["time"])]
                body.append([*start, *values, *observation, cell(author)])
            title = "Medições em ordem cronológica"
            if len(bands) > 1:
                title += f" ({number + 1} de {len(bands)})"
            tail = ["Autor"] if number else ["Observação", "Autor"]
            head = ["Dia", "Hora", *(heads[i] for i in band), *tail]
            tables.append(table("measures", head, body, title=title))
        head = ["Variável", "Faixa", "Medições", "Mínimo", "Máximo", "Média", "Última"]
        if not summary:
            return tables
        return [
            table("summary", [*head, "Fora da faixa"], summary, title="Resumo por variável"),
            *tables,
        ]

    def number_cell(self, number: Decimal, alert: str | None, *, sub: str | None = None) -> Cell:
        return cell(_mark(alert, num(number)), sub=sub, tone="alert" if alert else None)

    def measure_cell(self, row: Mapping[str, Any], column: str) -> Cell:
        values = row["values"]
        codes = (_SYSTOLIC, _DIASTOLIC) if column == _PRESSURE else (column,)
        present = [c for c in codes if c in values]
        if not present:
            return cell("")
        text = "/".join(_mark(values[c][1], num(values[c][0])) for c in present)
        if column == _PRESSURE and len(present) == 1:
            text = f"{self.variable_name(present[0])} {text}"
        if row["changed"] & set(present):
            text += "*"
        return cell(text, tone="alert" if any(values[c][1] for c in present) else None)

    # Cuidados ------------------------------------------------------------------------------------
    def care_units(self) -> list[Unit]:
        units: list[Unit] = []
        for days in chunks(self.source.period.days):
            unit = self.care_grid(days)
            missed = [_day(d) for d in days if d in self.not_generated]
            if unit is not None:
                units += [unit, {"type": "legend", "text": CARE_LEGEND}]
            elif missed:  # sem tarefa nenhuma no trecho: não é "nada previsto"
                units.append(
                    empty_unit(
                        f"RNG, Rotina não gerada: {', '.join(missed)}. Sem tarefas, então sem "
                        "como apontar falta."
                    )
                )
        if not units:
            units.append(empty_unit("Nenhum cuidado previsto no período."))
        units.append(self.care_records())
        return units

    def care_grid(self, days: Sequence[date]) -> Unit | None:
        rows: dict[tuple, dict[date, TaskRecord]] = {}
        labels: dict[tuple, tuple[str, str]] = {}
        for task in self.care:
            if task.day not in days:
                continue
            name = self.task_name(task)
            if task.kind == "adhoc":
                # Duas iguais no mesmo dia e horário são dois atendimentos: uma linha para cada.
                copy = 0
                while True:
                    key = ("adhoc", task.template_id or task.title, f"{task.time:%H:%M}", copy)
                    if task.day not in rows.get(key, {}):
                        break
                    copy += 1
                labels[key] = (f"{task.time:%H:%M}", f"{name} (pontual)")
            else:
                key = ("scheduled", task.assignment_id, f"{task.time:%H:%M}")
                labels[key] = (f"{task.time:%H:%M}", name)
            rows.setdefault(key, {})[task.day] = task
        if not rows:
            return None
        body = []
        for key in sorted(rows, key=lambda k: (*labels[k], str(k))):
            at, name = labels[key]
            body.append(
                [cell(f"{at} · {name}"), *(self.care_cell(rows[key].get(d), d) for d in days)]
            )
        return self.grid("care-grid", "Grade de cuidados", days, body)

    def grid(self, key: str, title: str, days: Sequence[date], body: list) -> Unit:
        span = f"{title} · {days[0]:%d/%m} a {days[-1]:%d/%m}"
        columns = ["Horário e item", *(_day(d) for d in days)]
        return table(key, columns, body, title=span)

    def not_generated_cell(self) -> Cell:
        return cell("RNG", tone="out")

    def care_cell(self, task: TaskRecord | None, day: date) -> Cell:
        if task is None:
            return self.not_generated_cell() if day in self.not_generated else cell("")
        status = self.status(task)
        if status == "open":
            return cell("…", tone="info")
        if status == "missing":
            return cell("SR", tone="alert")
        note, _changed = self.care_correction(task)
        code = "R" if status == "done" else "N"
        return cell(
            f"{code}*" if note else code,
            sub=self.who(task.done_by_id, task.done_by_name),
            note=note,
            tone="ok" if status == "done" else "ng",
        )

    def care_records(self) -> Unit:
        rows, marked = [], False
        for task in sorted(self.care, key=lambda t: (t.day, t.time, t.id)):
            status = self.status(task)
            if status == "skipped":
                record = f"Motivo: {self.skip_text(task)}"
                situation = "Não realizado"
                note = None
            elif status == "done":
                found = self.observed.get(task.id, [])
                # Só sai daqui o que o documento mostra em Medições: sem o bloco, nada sai.
                measured = {
                    o.data.field_key
                    for o in found
                    if o.data.kind == "number" and o.data.variable is not None
                }
                if "measures" not in self.included:
                    measured = set()
                incident = any(o.data.variable == "intercorrencias" and o.data.text for o in found)
                shown = [
                    f
                    for f in self.fields(task)
                    if f.key not in measured
                    and task.values
                    and task.values.get(f.key) not in (None, "", [])
                ]
                # A observação de um atendimento com medidas já está na tabela de Medições; a
                # intercorrência entra sempre nos registros descritivos (US3/AC10).
                only_notes = measured and all(f.type == "textarea" for f in shown)
                note, _changed = self.care_correction(task)
                if shown:
                    skip = only_notes and not incident
                else:  # correção que apagou tudo: a nota precisa aparecer em algum lugar
                    skip = bool(measured) or note is None
                if skip:
                    continue
                alerts = task.alerts or {}
                marked = marked or any(alerts.get(f.key) for f in shown)
                record = " · ".join(
                    f"{f.label}: {_mark(alerts.get(f.key), _value(f, task.values[f.key]))}"
                    for f in shown
                )
                record = record or "Sem valores"
                situation = "Realizado"
            else:
                continue
            name = self.task_name(task) + (" (pontual)" if task.kind == "adhoc" else "")
            done = f"registro {local_now(task.done_at):%d/%m %H:%M}" if task.done_at else None
            rows.append(
                [
                    cell(_day(task.day)),
                    cell(f"{task.time:%H:%M}"),
                    cell(name),
                    cell(situation, sub=done, tone="alert" if status == "skipped" else None),
                    cell(record, note=note),
                    cell(self.who(task.done_by_id, task.done_by_name)),
                ]
            )
        if not rows:
            return empty_unit("Nenhum registro descritivo no período.")
        columns = ["Dia", "Hora", "Cuidado", "Situação", "Registro", "Autor"]
        note = (
            "Campos não numéricos e observações de cada atendimento, com os rótulos da versão "
            "do cuidado que valia no dia."
        )
        if marked:
            note += " ▲ acima e ▼ abaixo da faixa que valia no registro."
        return table("care-records", columns, rows, title="Registros descritivos", note=note)

    # Medicamentos --------------------------------------------------------------------------------
    # Avulsa é a dose sem tarefa. O que ela era está no próprio registro (o "se necessário" não
    # tem horário previsto); o tipo ATUAL do medicamento pode ter mudado depois (R-010).
    def prn(self) -> list[AdministrationRecord]:
        return [a for a in self.loose if a.scheduled_at is None]

    def off_routine(self) -> list[AdministrationRecord]:
        return [a for a in self.loose if a.scheduled_at is not None]

    def dose_name(self, record: AdministrationRecord) -> str:
        return f"{record.snapshot.name} {record.snapshot.strength}".strip()

    def snapshot_of(self, task: TaskRecord) -> tuple[str, str, str, str]:
        """(nome, concentração, dose, via) da dose: a cópia do registro; sem registro, a mais
        recente daquele medicamento e horário; sem nenhuma, o cadastro."""
        record = self.of_task.get(task.id)
        if record is None:
            record = self.latest.get((task.medication_id or "", task.time))
        if record is not None:
            s = record.snapshot
            return s.name, s.strength, s.dose, s.route
        medication = self.meds.get(task.medication_id or "")
        if medication is None:
            return "Medicamento", "", "", ""
        state = medication.state
        return state.name, state.strength, state.dose, state.route

    def dose_label(self, task: TaskRecord) -> str:
        name, strength, _dose, _route = self.snapshot_of(task)
        return f"{name} {strength}".strip()

    def reason_text(self, record: AdministrationRecord) -> str:
        reason = REASON_LABELS.get(record.reason or "")
        return " — ".join(filter(None, (reason, record.note)))

    def amount(self, record: AdministrationRecord) -> str | None:
        """Quantidade aplicada, só na dose variável ("4 UI")."""
        if record.applied_amount is None:
            return None
        return f"{num(record.applied_amount)} {record.applied_unit}"

    def with_amount(self, record: AdministrationRecord) -> str:
        """A quantidade aplicada vem antes do motivo ou da observação."""
        return ". ".join(filter(None, (self.amount(record), self.reason_text(record))))

    def dose_correction(self, record: AdministrationRecord) -> str | None:
        previous = self.admins.get(record.replaces_id or "")
        if previous is None:
            return None
        before = "Administrado" if previous.outcome == "given" else "Não administrado"
        # Só no "se necessário" o horário é informado; na Rotina é o instante do registro (R-005).
        if record.task_id is None:
            before += _before_time(previous.given_at, record.given_at)
        detail = self.with_amount(previous)
        if not detail and previous.outcome == record.outcome:
            detail = "sem observação"
        if detail:
            before += f" ({detail})"
        return self.corrected_note(before, record.actor_id, record.actor_name, record.recorded_at)

    def in_force(self, medication: MedRecord, day: date) -> bool:
        state = medication.state
        if state.starts_on > day or (state.ends_on is not None and state.ends_on < day):
            return False
        if medication.replaced_by_id is not None and state.ends_on is None:
            return False
        return state.ended_at is None or local_now(state.ended_at).date() > day

    def medication(self) -> list[Unit]:
        units = [self.current_meds()]
        grids = []
        for days in chunks(self.source.period.days):
            unit = self.dose_grid(days)
            if unit is not None:
                grids += [unit, {"type": "legend", "text": DOSE_LEGEND}]
        units += grids or [empty_unit("Nenhuma dose prevista na Rotina no período.")]
        units.append(self.dose_exceptions())
        off = self.off_routine_table()
        if off is not None:
            units.append(off)
        return units

    def current_meds(self) -> Unit:
        day = self.source.period.since if self.source.period.shift else self.source.period.until
        title = f"Vigentes em {br_date(day)}"
        found = [m for m in self.source.medications if self.in_force(m, day)]
        if not found:
            return empty_unit(f"Nenhum medicamento vigente em {br_date(day)}.")

        def order(m: MedRecord) -> tuple:
            # sort_key só compara dentro do mesmo grupo
            return medication_rules.group(m, day), medication_rules.sort_key(m, day)

        rows = []
        for medication in sorted(found, key=order):
            state = medication.state
            when = medication_rules.summary(state) or f"se necessário ({state.prn_when or '—'})"
            if state.kind == "scheduled" and not state.in_routine:
                when += ", fora da Rotina"
            validity = f"desde {br_date(state.starts_on)}"
            if state.ends_on is not None:
                validity += f" até {br_date(state.ends_on)}"
            previous = self.meds.get(medication.replaces_id or "")
            swapped = None
            if previous is not None:
                swapped = f"troca de dose: antes {previous.state.strength}, {previous.state.dose}"
            form = FORM_LABELS.get(state.form, state.form)
            route = ROUTE_LABELS.get(state.route, state.route)
            rows.append(
                [
                    cell(f"{state.name} {state.strength}".strip()),
                    cell(f"{form}, {route.lower()}"),
                    cell(state.dose, sub=state.dose_rule if state.dose_variable else None),
                    cell(when),
                    cell(validity, sub=swapped),
                ]
            )
        columns = ["Medicamento", "Forma e via", "Dose", "Horários", "Vigência"]
        return table("current-meds", columns, rows, title=title)

    def dose_grid(self, days: Sequence[date]) -> Unit | None:
        rows: dict[tuple, dict[date, TaskRecord]] = {}
        for task in self.doses:
            if task.day not in days:
                continue
            name, strength, dose, route = self.snapshot_of(task)
            key = (f"{task.time:%H:%M}", name, strength, dose, route, task.medication_id)
            rows.setdefault(key, {})[task.day] = task
        for key in self.missed_doses(days):
            rows.setdefault(key, {})
        if not rows:
            return None
        body = []
        for key in sorted(rows, key=lambda k: (k[0], k[1].casefold(), k[2], str(k[5]))):
            at, name, strength, dose, route, medication_id = key
            medication = self.meds.get(medication_id or "")
            label = f"{at} · {name} {strength}".strip()
            via = ROUTE_LABELS.get(route, route).lower()
            body.append(
                [
                    cell(label, sub=", ".join(filter(None, (dose, via)))),
                    *(self.dose_cell(rows[key].get(d), medication, d) for d in days),
                ]
            )
        return self.grid("dose-grid", "Grade de doses", days, body)

    def missed_doses(self, days: Sequence[date]) -> list[tuple]:
        """Linhas das doses que existiriam nos dias sem Rotina gerada e não têm tarefa no trecho."""
        seen = {(t.medication_id, t.time) for t in self.doses if t.day in days}
        found = []
        for day in days:
            if day not in self.not_generated:
                continue
            for medication in self.source.medications:
                if local_now(medication.created_at).date() > day:
                    continue
                state = medication.state
                for at in occurrences(medication, day):
                    if (medication.id, at) in seen:
                        continue
                    if self.source.period.holds(house_instant(day, at)):
                        label = (state.name, state.strength, state.dose, state.route)
                        found.append((f"{at:%H:%M}", *label, medication.id))
        return found

    def dose_cell(self, task: TaskRecord | None, medication: MedRecord | None, day: date) -> Cell:
        if task is None:
            if medication is not None and not self.in_force(medication, day):
                return cell("", tone="out")
            return self.not_generated_cell() if day in self.not_generated else cell("")
        status = self.status(task)
        if status == "open":
            return cell("…", tone="info")
        if status == "missing":
            return cell("SR", tone="alert")
        record = self.of_task.get(task.id)
        code = "A" if status == "done" else "NA"
        if record is None:
            return cell(code)
        note = self.dose_correction(record)
        sub = self.who(record.actor_id, record.actor_name)
        amount = self.amount(record)
        if amount:
            sub = f"{amount} · {sub}"
        return cell(
            f"{code}*" if note else code,
            sub=sub,
            note=note,
            tone="ok" if status == "done" else "ng",
        )

    def dose_exceptions(self) -> Unit:
        items: list[tuple[date, str, list[Cell]]] = []

        def medication_cell(name: str, dose: str, route: str) -> Cell:
            via = ROUTE_LABELS.get(route, route).lower()
            return cell(name, sub=", ".join(filter(None, (dose, via))))

        for task in self.doses:
            status = self.status(task)
            record = self.of_task.get(task.id)
            note = self.dose_correction(record) if record else None
            if status == "open" or (status == "done" and note is None):
                continue
            name, strength, dose, route = self.snapshot_of(task)
            at = f"{task.time:%H:%M}"
            if status == "missing":
                situation, tone = "Sem registro", "alert"
            elif status == "skipped":
                situation, tone = "Não administrado", "alert"
            else:
                situation, tone = "Administrado*", None
            given = "—"
            if record and status == "done":
                given = _hm(record.given_at)
                if local_now(record.given_at).date() != task.day:  # registrada depois
                    given = f"{local_now(record.given_at):%d/%m} {given}"
            why = "" if record is None else self.with_amount(record)
            author = (record.actor_id, record.actor_name) if record else (None, None)
            items.append(
                (
                    task.day,
                    at,
                    [
                        cell(_day(task.day)),
                        cell(at),
                        cell(given),
                        medication_cell(f"{name} {strength}".strip(), dose, route),
                        cell(situation, tone=tone),
                        cell(why, note=note),
                        cell(self.who(*author)),
                    ],
                )
            )
        for record in self.prn():
            when = local_now(record.given_at)
            given = record.outcome == "given"
            snapshot = record.snapshot
            note = self.dose_correction(record)
            why = self.with_amount(record)
            items.append(
                (
                    when.date(),
                    f"{when:%H:%M}",
                    [
                        cell(_day(when.date())),
                        cell("se necessário"),
                        cell(f"{when:%H:%M}"),
                        medication_cell(self.dose_name(record), snapshot.dose, snapshot.route),
                        cell(
                            "Administrado" if given else "Não administrado",
                            tone="info" if given else "alert",
                        ),
                        cell(why, note=note),
                        cell(self.who(record.actor_id, record.actor_name)),
                    ],
                )
            )
        if not items:
            return empty_unit("Nenhuma exceção de medicação no período.")
        columns = ["Dia", "Prevista", "Dada às", "Medicamento", "Situação"]
        columns += ["Motivo ou observação", "Autor"]
        note = (
            'Não administradas, sem registro, corrigidas e "se necessário", com o medicamento '
            "como estava no dia."
        )
        return table(
            "dose-exceptions",
            columns,
            [row for _d, _t, row in sorted(items, key=lambda i: (i[0], i[1]))],
            title="Detalhamento das exceções",
            note=note,
        )

    def off_routine_table(self) -> Unit | None:
        by_day: dict[date, list[AdministrationRecord]] = {}
        for record in self.off_routine():
            by_day.setdefault(local_now(record.given_at).date(), []).append(record)
        if not by_day:
            return None
        rows = []
        for day in sorted(by_day):
            found = sorted(by_day[day], key=lambda a: a.given_at)
            parts = []
            for record in found:
                what = "" if record.outcome == "given" else " não administrado"
                author = self.who(record.actor_id, record.actor_name)
                parts.append(f"{_hm(record.given_at)} {self.dose_name(record)}{what} ({author})")
            rows.append([cell(_day(day)), cell(" · ".join(parts)), cell(str(len(found)))])
        columns = ["Dia", "Administrações (hora · autor)", "No dia"]
        note = "Sem horário previsto, então sem grade nem “sem registro”: só o que foi registrado."
        return table("off-routine", columns, rows, title="Registrados fora da Rotina", note=note)

    # Materiais -----------------------------------------------------------------------------------
    def supplies(self) -> list[Unit]:
        uses = sorted(self.source.uses, key=lambda u: (u.used_at, u.id))
        if not uses:
            return [empty_unit("Nenhum material registrado no período.")]
        totals: dict[tuple[str, str], int] = {}
        by_day: dict[date, list[UseRecord]] = {}
        for use in uses:
            key = (use.snapshot.name, use.snapshot.unit)
            totals[key] = totals.get(key, 0) + use.quantity
            by_day.setdefault(local_now(use.used_at).date(), []).append(use)
        total_rows = [
            [cell(name), cell(str(totals[name, unit]), sub=unit)]
            for name, unit in sorted(totals, key=lambda k: (name_key(k[0]), k[1]))
        ]
        day_rows = []
        for day, found in sorted(by_day.items()):
            parts, notes, sums = [], [], {}
            for use in found:
                previous = self.source.previous_uses.get(use.id)
                mark = "*" if previous else ""
                author = self.who(use.actor_id, use.actor_name)
                parts.append(
                    f"{_hm(use.used_at)} {use.snapshot.name} {use.quantity}{mark} ({author})"
                )
                if previous:
                    before = f"{previous.snapshot.name} {previous.quantity}"
                    before += _before_time(previous.used_at, use.used_at)
                    notes.append(
                        self.corrected_note(before, use.actor_id, use.actor_name, use.recorded_at)
                    )
                sums[use.snapshot.name] = sums.get(use.snapshot.name, 0) + use.quantity
            day_rows.append(
                [
                    cell(_day(day)),
                    cell(" · ".join(parts), note=" ".join(notes) or None),
                    cell(", ".join(f"{name}: {total}" for name, total in sums.items())),
                ]
            )
        columns = ["Dia", "Usos (hora · material · quantidade · autor)", "No dia"]
        return [
            table("supply-totals", ["Material", "Total no período"], total_rows),
            table("supply-days", columns, day_rows, title="Usos por dia"),
        ]
