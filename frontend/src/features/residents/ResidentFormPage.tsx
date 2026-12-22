// Cadastro e edição de residente (006), fiel ao wireframe #resident-new (V6) com as divergências
// aprovadas: D3 (sem textos de demonstração), D5 (campo oculto), D8 (avisos), D10/D11 (anexos),
// D12 (campos da ficha de admissão do cliente).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NetworkError } from '../access/api';
import { AppLink } from '../access/AppShell';
import { useUnsavedChanges } from '../access/leaveGuard';
import { RemoveDialog } from './attachments';
import { ResidentsApiError, newRequestId, residentsApi } from './api';
import {
  ALLERGIES_INFORMED,
  CONTACT_ITEMS,
  ITEMS,
  MAX_DOCUMENT_BYTES,
  MAX_FILES_PER_CATEGORY,
  MAX_IMAGE_BYTES,
  OPTIONS,
  SECTIONS,
  type SectionKey,
  UFS,
  itemOf,
} from './catalog';
import { AddressFields, Field, LockedField } from './fields';
import { ICON, LineIcon } from './icons';
import { PersonIcon } from './ResidentsListPage';
import {
  cleanAddress,
  dateLimits,
  digits,
  feeToApi,
  feeToScreen,
  fieldMessage,
  formatCpf,
  formatPhone,
  formatSize,
  isCpfValid,
  isPersonName,
  isPhoneValid,
  maskCpf,
  maskFee,
  maskPhone,
  NAME_RULE_MESSAGE,
} from './format';
import { canFramePhoto, IMAGE_TYPES, imageProblem, shrinkPhoto } from './photo';
import { PhotoFrameDialog } from './PhotoFrameDialog';
import type {
  Address,
  Belonging,
  Contact,
  FileCategory,
  FileView,
  ResidentData,
  ResidentView,
} from './types';
import { useCepLookup } from './useCepLookup';
import { COUNTED, visibleFilled } from './completion';
import { filesProgress } from './CompletionSummary';
import { useMobile } from './mobile';

/** Seção pedida no endereço (`?secao=personal`); sem ela, Dados pessoais. */
function requestedSection(): SectionKey {
  const wanted = new URLSearchParams(window.location.search).get('secao');
  return SECTIONS.find(([key]) => key === wanted)?.[0] ?? 'personal';
}

const SCALARS = [
  'name',
  'preferredName',
  'birthDate',
  'cpf',
  'rg',
  'sex',
  'maritalStatus',
  'nationality',
  'birthplace',
  'profession',
  'dependency',
  'healthStatus',
  'allergyStatus',
  'allergies',
  'medicalNotes',
  'diagnosis',
  'previousTreatments',
  'clinicalHistoryNotes',
  'surgeries',
  'prostheses',
  'substanceUse',
  'sleep',
  'eatingHabits',
  'swallowingDifficulty',
  'physicalActivity',
  'religiousPractices',
  'admissionDate',
  'room',
  'origin',
  'originDetails',
  'arrival',
  'informant',
  'informantName',
  'admissionReason',
  'monthlyFee',
  'monthlyFeeStart',
  'paymentDay',
] as const;
type Scalar = (typeof SCALARS)[number];

const SECTION_OF: Record<string, SectionKey> = {
  contacts: 'contacts',
  inventory: 'files',
  address: 'personal',
};

interface Pending {
  key: string;
  category: Exclude<FileCategory, 'photo'>;
  file: File;
}

function blankScalars(): Record<Scalar, string> {
  return Object.fromEntries(SCALARS.map((key) => [key, ''])) as Record<Scalar, string>;
}

function scalarsFrom(data: ResidentData): Record<Scalar, string> {
  const out = blankScalars();
  for (const key of SCALARS) {
    const value = data[key];
    if (value == null) continue;
    if (key === 'monthlyFee') out[key] = maskFee(feeToScreen(value));
    else if (key === 'cpf') out[key] = formatCpf(value);
    else out[key] = String(value);
  }
  return out;
}

function hasData(record: object): boolean {
  return Object.entries(record).some(
    ([key, value]) =>
      key !== 'id' &&
      key !== 'uid' &&
      (typeof value === 'boolean'
        ? value
        : typeof value === 'object' && value
          ? hasData(value)
          : String(value ?? '').trim() !== ''),
  );
}

export function ResidentFormPage({
  residentId,
  go,
}: {
  residentId?: string;
  go: (path: string) => void;
}) {
  const editing = Boolean(residentId);
  const [view, setView] = useState<ResidentView | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [scalars, setScalars] = useState(blankScalars);
  const [address, setAddress] = useState<Address>({});
  const [clinical, setClinical] = useState<string[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [inventory, setInventory] = useState<Belonging[]>([]);
  // 008: `?secao=` abre a seção pedida (aba no PC, sanfona no celular; FR-017, FR-019).
  const [section, setSection] = useState<SectionKey>(requestedSection);
  const [collapsed, setCollapsed] = useState(false);
  const mobile = useMobile();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [alert, setAlert] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{ resident: ResidentView; fields: string[] } | null>(
    null,
  );
  const [cpfOwner, setCpfOwner] = useState<{ id: string; name: string; archived: boolean } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [photo, setPhoto] = useState<{ file: File; preview: string } | null>(null);
  const [framing, setFraming] = useState<File | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [failed, setFailed] = useState<{ saved: ResidentView; names: string[] } | null>(null);
  const [removing, setRemoving] = useState<FileView | null>(null);
  const requestId = useRef(newRequestId());
  const heading = useRef<HTMLHeadingElement>(null);
  const alertBox = useRef<HTMLDivElement>(null);

  const isHidden = useCallback((item: string) => hidden.has(item), [hidden]);

  // 007: preenche o endereço pelo CEP, um bloco por vez ('resident' ou o `uid` do responsável).
  const contactIndex = (uid: string) => contacts.findIndex((contact) => contact.uid === uid);
  const cep = useCepLookup({
    read: (key) => {
      if (key === 'resident') return address;
      const contact = contacts[contactIndex(key)];
      return contact ? (contact.address ?? {}) : undefined;
    },
    prefix: (key) => (key === 'resident' ? 'address' : `contacts.${contactIndex(key)}.address`),
    apply: (key, next, filled) => {
      if (!filled.length) return;
      const errorPrefix =
        key === 'resident' ? 'address' : `contacts.${contactIndex(key)}.address`;
      if (key === 'resident') setAddress(next);
      else {
        setContacts((current) =>
          current.map((contact) =>
            contact.uid === key ? { ...contact, address: next } : contact,
          ),
        );
      }
      setDirty(true); // preenchimento automático é alteração não salva
      setErrors((current) => {
        const rest = { ...current };
        for (const field of filled) delete rest[`${errorPrefix}.${field}`];
        return rest;
      });
    },
  });
  const resetCep = cep.reset;

  const fill = useCallback((resident: ResidentView) => {
    setView(resident);
    setHidden(new Set(resident.hidden));
    setScalars(scalarsFrom(resident.data));
    setAddress({ ...(resident.data.address ?? {}) });
    setClinical([...(resident.data.clinicalHistory ?? [])]);
    const loaded: Contact[] = (resident.data.contacts ?? []).map((c) => ({
      ...c,
      uid: c.id ?? crypto.randomUUID(),
      ...(c.cpf ? { cpf: formatCpf(c.cpf) } : {}),
      ...(c.phone ? { phone: formatPhone(c.phone) } : {}),
      address: { ...(c.address ?? {}) },
    }));
    setContacts(loaded);
    // 007: o CEP salvo é o dono do endereço; abrir o cadastro não busca nada.
    resetCep(
      Object.fromEntries([
        ['resident', resident.data.address],
        ...loaded.map((c) => [c.uid, c.address]),
      ]),
    );
    setInventory((resident.data.inventory ?? []).map((item) => ({ ...item })));
    setDirty(false);
  }, [resetCep]);

  useEffect(() => {
    let alive = true;
    if (residentId) {
      residentsApi
        .get(residentId)
        .then(({ resident }) => {
          if (!alive) return;
          if (!resident.permissions.canEdit) go(`/app/residentes/${resident.id}`);
          else fill(resident);
        })
        .catch((error) => {
          if (alive) {
            setLoadError(
              error instanceof ResidentsApiError && error.code === 'not-found'
                ? 'Residente não encontrado.'
                : 'Não foi possível abrir o cadastro.',
            );
          }
        });
    } else {
      // Cadastro novo: os itens ocultos do perfil vêm da lista; o servidor recusa qualquer
      // item oculto (403 field-hidden) de todo jeito.
      residentsApi
        .list()
        .then((list) => {
          if (!alive) return;
          if (!list.permissions.canCreate) go('/app/residentes');
          else setHidden(new Set(list.hidden));
        })
        .catch(() => undefined);
    }
    return () => {
      alive = false;
    };
  }, [residentId, fill, go]);

  useUnsavedChanges(dirty);

  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo.preview);
  }, [photo]);

  /**
   * Ao sair de um campo: roda a mesma conferência do "Salvar cadastro" e atualiza só a
   * mensagem desse campo (e das datas ligadas a ele), sem acusar campos ainda não visitados.
   */
  function checkField(field: string) {
    const found = validate();
    const related =
      field === 'birthDate' && scalars.admissionDate ? ['admissionDate'] : [];
    setErrors((current) => {
      const next = { ...current };
      for (const key of [field, ...related]) {
        if (found[key]) next[key] = found[key];
        else delete next[key];
      }
      return next;
    });
  }

  function set(key: Scalar, value: string) {
    const masked = key === 'cpf' ? maskCpf(value) : key === 'monthlyFee' ? maskFee(value) : value;
    setScalars((current) => ({ ...current, [key]: masked }));
    setDirty(true);
  }

  const counts = useMemo(() => {
    const filled = (keys: string[]) =>
      keys.filter((key) => !isHidden(itemOf(key)) && scalars[key as Scalar]?.trim()).length;
    const personal =
      filled([
        'name',
        'preferredName',
        'birthDate',
        'cpf',
        'rg',
        'sex',
        'maritalStatus',
        'nationality',
        'birthplace',
        'profession',
      ]) +
      Object.values(address).filter((v) => v?.trim()).length +
      (photo || view?.photo ? 1 : 0);
    const health =
      filled([
        'dependency',
        'healthStatus',
        'allergyStatus',
        'medicalNotes',
        'diagnosis',
        'previousTreatments',
        'clinicalHistoryNotes',
        'surgeries',
        'prostheses',
        'substanceUse',
        'sleep',
        'eatingHabits',
        'swallowingDifficulty',
        'physicalActivity',
        'religiousPractices',
      ]) + (clinical.length ? 1 : 0);
    const admission =
      filled([
        'admissionDate',
        'room',
        'origin',
        'arrival',
        'informant',
        'admissionReason',
        'monthlyFee',
        'monthlyFeeStart',
        'paymentDay',
      ]) +
      (view?.files.admissionContracts?.length ?? 0) +
      pending.filter((p) => p.category === 'admissionContracts').length;
    const files =
      inventory.filter(hasData).length +
      (view?.files.admissionPhotos?.length ?? 0) +
      (view?.files.documents?.length ?? 0) +
      pending.filter((p) => p.category !== 'admissionContracts').length;
    return {
      personal,
      health,
      contacts: contacts.filter(hasData).length,
      admission,
      files,
    };
  }, [scalars, address, clinical, contacts, inventory, photo, view, pending, isHidden]);

  function countLabel(key: SectionKey, n: number): string {
    if (!n) return 'Ainda não preenchido';
    if (key === 'contacts') return `${n} ${n === 1 ? 'responsável' : 'responsáveis'}`;
    if (key === 'files') return `${n} ${n === 1 ? 'item' : 'itens'}`;
    return `${n} ${n === 1 ? 'informação' : 'informações'}`;
  }

  function validate(): Record<string, string> {
    const found: Record<string, string> = {};
    const add = (field: string) => {
      found[field] ??= fieldMessage(field);
    };
    if (!scalars.name.trim()) add('name');
    else if (!isPersonName(scalars.name)) found.name = NAME_RULE_MESSAGE;
    if (!isHidden('cpf') && scalars.cpf.trim() && !isCpfValid(scalars.cpf)) add('cpf');
    const limits = dateLimits();
    for (const key of ['birthDate', 'admissionDate', 'monthlyFeeStart'] as const) {
      const value = scalars[key];
      if (!value || isHidden(itemOf(key))) continue;
      const { min, max } = limits[key];
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value < min || value > max) add(key);
    }
    const birth = isHidden('birthDate') ? '' : scalars.birthDate;
    const entry = isHidden('admissionDate') ? '' : scalars.admissionDate;
    if (birth && entry && entry < birth) add('admissionDate');
    if (!isHidden('monthlyFee') && scalars.monthlyFee.trim() && feeToApi(scalars.monthlyFee) === null) {
      add('monthlyFee');
    }
    const day = scalars.paymentDay.trim();
    if (!isHidden('paymentDay') && day && !/^([1-9]|[12]\d|3[01])$/.test(day)) add('paymentDay');
    if (!isHidden('address') && address.postalCode?.trim() && digits(address.postalCode).length !== 8) {
      add('address.postalCode');
    }
    if (!isHidden('address') && address.state?.trim() && !UFS.includes(address.state.trim())) {
      add('address.state');
    }
    contacts.forEach((contact, index) => {
      if (!hasData(contact)) return;
      const visibleName = !isHidden('contactName');
      if (visibleName && !isPersonName(contact.name ?? '')) add(`contacts.${index}.name`);
      if (!isHidden('cpf') && contact.cpf?.trim() && !isCpfValid(contact.cpf)) {
        add(`contacts.${index}.cpf`);
      }
      if (!isHidden('contactPhone') && contact.phone?.trim() && !isPhoneValid(contact.phone)) {
        add(`contacts.${index}.phone`);
      }
      if (
        !isHidden('contactEmail') &&
        contact.email?.trim() &&
        !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact.email.trim())
      ) {
        add(`contacts.${index}.email`);
      }
      const postal = contact.address?.postalCode?.trim();
      if (!isHidden('contactAddress') && postal && digits(postal).length !== 8) {
        add(`contacts.${index}.address.postalCode`);
      }
      const uf = contact.address?.state?.trim();
      if (!isHidden('contactAddress') && uf && !UFS.includes(uf)) {
        add(`contacts.${index}.address.state`);
      }
    });
    inventory.forEach((item, index) => {
      if (!hasData(item)) return;
      if (!String(item.description ?? '').trim()) add(`inventory.${index}.description`);
      if (!/^[1-9]\d*$/.test(String(item.quantity ?? '').trim())) {
        add(`inventory.${index}.quantity`);
      }
    });
    return found;
  }

  function payload(): ResidentData {
    const out: Record<string, unknown> = {};
    for (const key of SCALARS) {
      if (isHidden(itemOf(key))) continue;
      const value = scalars[key].trim();
      if (key === 'allergies' && scalars.allergyStatus !== ALLERGIES_INFORMED) continue;
      if (key === 'monthlyFee') out[key] = feeToApi(value) ?? value;
      else if (key === 'cpf') out[key] = digits(value);
      else out[key] = value;
    }
    if (!isHidden('address')) out.address = cleanAddress(address);
    if (!isHidden('clinicalHistory')) out.clinicalHistory = clinical;
    if (!isHidden('inventory')) {
      out.inventory = inventory.filter(hasData).map((item) => ({
        ...(item.id ? { id: item.id } : {}),
        description: String(item.description ?? '').trim(),
        quantity: String(item.quantity ?? '').trim(),
        condition: item.condition ?? '',
        notes: String(item.notes ?? '').trim(),
      }));
    }
    out.contacts = contacts.filter(hasData).map((contact) => {
      const result: Contact = contact.id ? { id: contact.id } : {};
      for (const [sub, item] of Object.entries(CONTACT_ITEMS)) {
        if (isHidden(item)) continue;
        const value = contact[sub as keyof Contact];
        if (sub === 'address') {
          const cleaned = cleanAddress((value as Address) ?? {});
          if (cleaned) result.address = cleaned;
        } else if (typeof value === 'string' && value.trim()) {
          (result as Record<string, unknown>)[sub] =
            sub === 'cpf' || sub === 'phone' ? digits(value) : value.trim();
        }
      }
      if (contact.primary) result.primary = true;
      return result;
    });
    return out as ResidentData;
  }

  function showErrors(found: Record<string, string>) {
    setErrors(found);
    const first = Object.keys(found)[0];
    if (!first) return;
    const root = first.split('.')[0];
    const target = SECTION_OF[root] ?? (ITEMS[itemOf(root)]?.[0] as SectionKey) ?? 'personal';
    setSection(target);
    setCollapsed(false);
    window.setTimeout(() => {
      const id = first.replace(/\.(\w+)$/, '-$1');
      (document.getElementById(id) ?? document.getElementById(first))?.focus();
    }, 0);
  }

  async function uploadAll(saved: ResidentView): Promise<string[]> {
    const names: string[] = [];
    if (photo) {
      try {
        const blob = await shrinkPhoto(photo.file);
        const name = blob === photo.file ? photo.file.name : 'foto-identificacao.jpg';
        await residentsApi.upload(saved.id, 'photo', blob, name, newRequestId());
        setPhoto(null);
      } catch {
        names.push(photo.file.name);
      }
    }
    const left: Pending[] = [];
    for (const item of pending) {
      try {
        await residentsApi.upload(saved.id, item.category, item.file, item.file.name, item.key);
      } catch {
        names.push(item.file.name);
        left.push(item);
      }
    }
    setPending(left);
    return names;
  }

  async function save(version?: number) {
    if (busy) return;
    setAlert(null);
    setConflict(null);
    setCpfOwner(null);
    const found = validate();
    if (Object.keys(found).length) {
      showErrors(found);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const data = payload();
      const { resident } =
        editing && view
          ? await residentsApi.update(view.id, requestId.current, version ?? view.version, data)
          : await residentsApi.create(requestId.current, data);
      requestId.current = newRequestId();
      setDirty(false);
      const failedNames = await uploadAll(resident);
      if (failedNames.length) {
        setFailed({ saved: resident, names: failedNames });
        fill(resident);
        window.setTimeout(() => alertBox.current?.focus(), 0);
      } else {
        go(`/app/residentes/${resident.id}`);
      }
    } catch (error) {
      if (error instanceof ResidentsApiError) {
        if (error.code === 'invalid-field' && typeof error.body.field === 'string') {
          const field = error.body.field;
          showErrors({
            [field]: field === 'name' && scalars.name.trim() ? NAME_RULE_MESSAGE : fieldMessage(field),
          });
        } else if (error.code === 'cpf-taken') {
          setCpfOwner(error.body.existing as { id: string; name: string; archived: boolean });
          showErrors({ cpf: 'Este CPF já está no cadastro de outro residente.' });
        } else if (error.code === 'resident-changed' && view) {
          const latest = error.body.resident as ResidentView;
          const keys = new Set([...Object.keys(view.data), ...Object.keys(latest.data)]);
          const fields = [...keys]
            .filter((key) => JSON.stringify(view.data[key]) !== JSON.stringify(latest.data[key]))
            .map((key) => (key === 'contacts' ? 'Responsáveis' : ITEMS[itemOf(key)]?.[1] ?? key));
          setConflict({ resident: latest, fields: [...new Set(fields)] });
          window.setTimeout(() => alertBox.current?.focus(), 0);
        } else {
          setAlert('Não foi possível salvar o cadastro. Tente de novo.');
        }
      } else if (error instanceof NetworkError) {
        setAlert('Não foi possível salvar: sem conexão. O que você digitou foi mantido.');
      } else {
        setAlert('Não foi possível salvar o cadastro. Tente de novo.');
      }
    } finally {
      setBusy(false);
    }
  }

  function pickPhoto(file: File | undefined) {
    if (!file) return;
    const problem = imageProblem(file);
    if (problem) {
      setErrors((current) => ({ ...current, photo: problem }));
      return;
    }
    setErrors(({ photo: _old, ...rest }) => rest);
    // Onde o navegador sabe recortar, a foto passa antes pelo quadrado-guia de enquadramento.
    if (canFramePhoto()) setFraming(file);
    else acceptPhoto(file);
  }

  const frameDialog = framing ? (
    <PhotoFrameDialog
      file={framing}
      onCancel={() => setFraming(null)}
      onConfirm={(framed) => {
        setFraming(null);
        acceptPhoto(framed);
      }}
    />
  ) : null;

  function acceptPhoto(file: File) {
    if (photo) URL.revokeObjectURL(photo.preview);
    setPhoto({ file, preview: URL.createObjectURL(file) });
    setDirty(true);
  }

  function addFiles(category: Pending['category'], list: FileList | null) {
    if (!list?.length) return;
    const existing =
      (view?.files[category]?.length ?? 0) + pending.filter((p) => p.category === category).length;
    const problems: string[] = [];
    const accepted: Pending[] = [];
    for (const file of Array.from(list)) {
      if (existing + accepted.length >= MAX_FILES_PER_CATEGORY) {
        problems.push(
          `Limite de ${MAX_FILES_PER_CATEGORY} arquivos nesta seção. Remova um arquivo para adicionar outro.`,
        );
        break;
      }
      const isImage = IMAGE_TYPES.includes(file.type);
      const isPdf = file.type === 'application/pdf';
      if (category === 'admissionPhotos' ? !isImage : !(isImage || isPdf)) {
        problems.push(`${file.name}: tipo de arquivo não aceito.`);
      } else if (file.size > (isPdf ? MAX_DOCUMENT_BYTES : MAX_IMAGE_BYTES)) {
        problems.push(`${file.name}: arquivo maior que o permitido.`);
      } else {
        accepted.push({ key: newRequestId(), category, file });
      }
    }
    setPending((current) => [...current, ...accepted]);
    setErrors((current) => {
      const next = { ...current };
      if (problems.length) next[category] = problems.join(' ');
      else delete next[category];
      return next;
    });
    if (accepted.length) setDirty(true);
  }

  async function confirmRemove() {
    if (!removing || !view) return;
    setBusy(true);
    try {
      await residentsApi.removeFile(removing.url, newRequestId());
      const { resident } = await residentsApi.get(view.id);
      setView(resident);
      setRemoving(null);
    } catch {
      setAlert('Não foi possível remover o arquivo. Tente de novo.');
      setRemoving(null);
    } finally {
      setBusy(false);
    }
  }

  function attachments(category: Pending['category'], title: string, help: string) {
    if (isHidden(category)) {
      return (
        <section className="rs-subsection" aria-labelledby={`rs-${category}-title`}>
          <h3 id={`rs-${category}-title`}>{title}</h3>
          <LockedField id={`rs-${category}`} label={ITEMS[category][1]} full />
        </section>
      );
    }
    const saved = view?.files[category] ?? [];
    const waiting = pending.filter((p) => p.category === category);
    const total = saved.length + waiting.length;
    const imagesOnly = category === 'admissionPhotos';
    return (
      <section className="rs-subsection" aria-labelledby={`rs-${category}-title`}>
        <h3 id={`rs-${category}-title`}>{title}</h3>
        <p className="hint">{help}</p>
        <div className="rs-file-actions">
          <label className="button button-outline rs-file-button">
            ＋ {imagesOnly ? 'Adicionar fotos' : category === 'documents' ? 'Adicionar documentos' : 'Adicionar contrato'}
            <input
              type="file"
              multiple
              className="visually-hidden"
              accept={imagesOnly ? IMAGE_TYPES.join(',') : `${IMAGE_TYPES.join(',')},application/pdf`}
              onChange={(event) => {
                addFiles(category, event.target.files);
                event.target.value = '';
              }}
            />
          </label>
          <label className="button button-ghost rs-file-button">
            <LineIcon d={ICON.camera} />
            Câmera
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="visually-hidden"
              onChange={(event) => {
                addFiles(category, event.target.files);
                event.target.value = '';
              }}
            />
          </label>
          <span className="hint rs-file-count">
            {total} de {MAX_FILES_PER_CATEGORY} arquivos
          </span>
        </div>
        <p className="hint">
          {imagesOnly
            ? 'JPG, PNG ou WebP · até 8 MB por foto. Você pode selecionar vários arquivos.'
            : 'PDF até 10 MB; JPG, PNG ou WebP até 8 MB por imagem. Você pode selecionar vários arquivos.'}
        </p>
        {errors[category] && (
          <p className="field-error" role="alert">
            {errors[category]}
          </p>
        )}
        {total === 0 && (
          <p className="rs-empty">
            {imagesOnly
              ? 'Nenhuma foto da entrada adicionada.'
              : category === 'documents'
                ? 'Nenhum documento adicionado.'
                : 'Nenhum contrato anexado.'}
          </p>
        )}
        <ul className="rs-pending">
          {saved.map((file) => (
            <li key={file.id}>
              <span>
                <strong>{file.name}</strong> <span className="hint">· {formatSize(file.size)}</span>
              </span>
              <button
                type="button"
                className="button button-outline"
                aria-label={`Remover ${file.name}`}
                onClick={() => setRemoving(file)}
              >
                Remover
              </button>
            </li>
          ))}
          {waiting.map((item) => (
            <li key={item.key}>
              <span>
                <strong>{item.file.name}</strong>{' '}
                <span className="hint">· {formatSize(item.file.size)} · será enviado ao salvar</span>
              </span>
              <button
                type="button"
                className="button button-outline"
                aria-label={`Tirar ${item.file.name} da seleção`}
                onClick={() => setPending((current) => current.filter((p) => p.key !== item.key))}
              >
                Remover
              </button>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  if (loadError) {
    return (
      <>
        <h1 tabIndex={-1}>{loadError}</h1>
        <AppLink to="/app/residentes" go={go} className="button button-primary">
          Ver residentes
        </AppLink>
      </>
    );
  }
  if (editing && !view) return <p role="status">Carregando o cadastro…</p>;

  const f = (key: Scalar, extra: Partial<Parameters<typeof Field>[0]> = {}) => (
    <Field
      id={key}
      label={ITEMS[itemOf(key)]?.[1] ?? key}
      value={scalars[key]}
      onChange={(value) => set(key, value)}
      onBlur={() => checkField(key)}
      error={errors[key]}
      hidden={isHidden(itemOf(key))}
      {...extra}
    />
  );
  const sectionIndex = SECTIONS.findIndex(([key]) => key === section);
  const [sectionKey, sectionTitle, sectionDescription] = SECTIONS[sectionIndex];
  const returnRoute = editing && view ? `/app/residentes/${view.id}` : '/app/residentes';
  /** Conteúdo de uma seção: o mesmo nas abas do PC e na sanfona do celular (008, T025). */
  const sectionContent = (key: SectionKey) => (
    <>
              {key === 'personal' && (
                <>
                  <div className="rs-photo-row">
                    <label className="rs-avatar-button">
                      {photo ? (
                        <img src={photo.preview} alt="" />
                      ) : view?.photo ? (
                        <img src={view.photo} alt="" />
                      ) : (
                        <span aria-hidden="true" className="rs-avatar-icon">
                          <PersonIcon />
                        </span>
                      )}
                      <span className="rs-camera" aria-hidden="true">
                        <LineIcon d={ICON.camera} size={16} />
                      </span>
                      <input
                        type="file"
                        accept={IMAGE_TYPES.join(',')}
                        className="visually-hidden"
                        aria-describedby="photo-help"
                        onChange={(event) => {
                          pickPhoto(event.target.files?.[0]);
                          event.target.value = '';
                        }}
                      />
                      <span className="visually-hidden">Foto de identificação</span>
                    </label>
                    <div>
                      <strong>Foto de identificação</strong>
                      <p className="hint" id="photo-help">
                        Toque no ícone para adicionar.
                        <br />
                        JPG, PNG ou WebP · até 8 MB.
                      </p>
                      {errors.photo && (
                        <p className="field-error" role="alert">
                          {errors.photo}
                        </p>
                      )}
                      {(photo || view?.photo) && (
                        <button
                          type="button"
                          className="button button-ghost"
                          onClick={() => {
                            if (photo) {
                              setPhoto(null);
                              return;
                            }
                            const current = view?.photo;
                            if (current) {
                              setRemoving({
                                id: current,
                                category: 'photo',
                                name: 'a foto de identificação',
                                contentType: 'image/jpeg',
                                size: 0,
                                uploadedAt: '',
                                uploadedBy: { name: '' },
                                url: current,
                              });
                            }
                          }}
                        >
                          Remover foto
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="rs-fields">
                    {f('name', {
                      required: true,
                      full: true,
                      placeholder: 'Nome completo do residente',
                      maxLength: 200,
                      autoComplete: 'section-resident name',
                    })}
                    {f('preferredName', { placeholder: 'Como prefere ser chamado' })}
                    {f('birthDate', { type: 'date', ...dateLimits().birthDate })}
                    {f('cpf', {
                      inputMode: 'numeric',
                      maxLength: 14,
                      placeholder: '000.000.000-00',
                    })}
                    {f('rg', { maxLength: 30 })}
                    {f('sex', { options: OPTIONS.sex })}
                    {f('maritalStatus', { options: OPTIONS.maritalStatus })}
                    {f('nationality', { placeholder: 'Informe a nacionalidade' })}
                    {f('birthplace')}
                    {f('profession')}
                  </div>
                  {cpfOwner && (
                    <div className="rs-alert" role="alert">
                      Este CPF já está no cadastro de <strong>{cpfOwner.name}</strong>
                      {cpfOwner.archived ? ' (arquivado)' : ''}.{' '}
                      <AppLink to={`/app/residentes/${cpfOwner.id}`} go={go}>
                        Abrir cadastro
                      </AppLink>
                    </div>
                  )}
                  <div className="rs-subsection">
                    <h3>Endereço do residente</h3>
                    {isHidden('address') ? (
                      <LockedField id="address" label="Endereço do residente" full />
                    ) : (
                      <AddressFields
                        prefix="address"
                        value={address}
                        errors={errors}
                        onCheck={checkField}
                        onChange={(value) => {
                          setAddress(value);
                          setDirty(true);
                        }}
                        cepStatus={cep.statuses.resident ?? null}
                        locked={cep.locked('resident', address)}
                        onUnlock={() => cep.unlock('resident')}
                        onCep={(value) =>
                          cep.typed({ key: 'resident', target: 'resident' }, value)
                        }
                      />
                    )}
                  </div>
                </>
              )}

              {key === 'health' && (
                <>
                  <div className="rs-fields">
                    {f('dependency', {
                      options: OPTIONS.dependency,
                      full: true,
                      help: 'Informe a classificação definida pela equipe responsável.',
                    })}
                    {f('healthStatus', { multiline: true, full: true })}
                  </div>
                  {isHidden('allergies') ? (
                    <LockedField id="allergies" label="Alergias" full />
                  ) : (
                    <fieldset className="rs-choice-group">
                      <legend>Alergias</legend>
                      <div className="rs-choice-options">
                        {OPTIONS.allergyStatus.map((option) => (
                          <label key={option}>
                            <input
                              type="radio"
                              name="allergyStatus"
                              value={option}
                              checked={scalars.allergyStatus === option}
                              onChange={() => set('allergyStatus', option)}
                            />
                            <span>{option}</span>
                          </label>
                        ))}
                      </div>
                      <p className="hint">Sem seleção significa informação ainda não registrada.</p>
                      {scalars.allergyStatus === ALLERGIES_INFORMED &&
                        f('allergies', {
                          multiline: true,
                          full: true,
                          label: 'Detalhes das alergias, se disponíveis',
                        })}
                    </fieldset>
                  )}
                  <div className="rs-fields">{f('medicalNotes', { multiline: true, full: true })}</div>

                  <div className="rs-subsection">
                    <h3>Histórico de saúde</h3>
                    <div className="rs-fields">
                      {f('diagnosis', { multiline: true, full: true })}
                      {f('previousTreatments', { multiline: true, full: true })}
                    </div>
                    {isHidden('clinicalHistory') ? (
                      <LockedField id="clinicalHistory" label="Antecedentes clínicos" full />
                    ) : (
                      <fieldset className="rs-choice-group">
                        <legend>Antecedentes clínicos</legend>
                        <div className="rs-check-grid">
                          {OPTIONS.clinicalHistory.map((option) => (
                            <label key={option}>
                              <input
                                type="checkbox"
                                checked={clinical.includes(option)}
                                onChange={(event) => {
                                  setClinical((current) =>
                                    event.target.checked
                                      ? [...current, option]
                                      : current.filter((item) => item !== option),
                                  );
                                  setDirty(true);
                                }}
                              />
                              <span>{option}</span>
                            </label>
                          ))}
                        </div>
                        {f('clinicalHistoryNotes', {
                          multiline: true,
                          full: true,
                          label: 'Detalhes e outros antecedentes',
                          placeholder: 'Cardiopatias, doenças pulmonares, outros',
                        })}
                      </fieldset>
                    )}
                    <div className="rs-fields">
                      {f('surgeries')}
                      {f('prostheses', { placeholder: 'Qual(is)?' })}
                    </div>
                  </div>

                  <div className="rs-subsection">
                    <h3>Hábitos</h3>
                    <div className="rs-fields">
                      {f('substanceUse', { multiline: true, full: true, placeholder: 'Quantidade e frequência' })}
                      {f('sleep', {
                        multiline: true,
                        full: true,
                        placeholder: 'Qualidade, horas de sono, hábitos, uso de remédios',
                      })}
                      {f('eatingHabits', {
                        multiline: true,
                        full: true,
                        placeholder: 'Dieta especial, apetite, preferências',
                      })}
                      {f('swallowingDifficulty', { options: OPTIONS.swallowingDifficulty })}
                      {f('physicalActivity', { placeholder: 'Qual?' })}
                      {f('religiousPractices', { full: true })}
                    </div>
                  </div>
                </>
              )}

              {key === 'contacts' && (
                <ContactsEditor
                  contacts={contacts}
                  errors={errors}
                  isHidden={isHidden}
                  residentAddress={address}
                  onCheck={checkField}
                  cep={cep}
                  onChange={(next) => {
                    setContacts(next);
                    setDirty(true);
                  }}
                />
              )}

              {key === 'admission' && (
                <>
                  <div className="rs-fields">
                    {f('admissionDate', { type: 'date', ...dateLimits().admissionDate })}
                    {f('room', { placeholder: 'Quarto ou acomodação' })}
                    {f('monthlyFee', {
                      label: 'Mensalidade vigente (R$)',
                      inputMode: 'numeric',
                      placeholder: 'R$ 0,00',
                    })}
                    {f('monthlyFeeStart', { type: 'date', ...dateLimits().monthlyFeeStart })}
                    {f('paymentDay', {
                      inputMode: 'numeric',
                      maxLength: 2,
                      help: 'Dia do mês, de 1 a 31.',
                    })}
                  </div>
                  <div className="rs-subsection">
                    <h3>Como foi a chegada</h3>
                    <div className="rs-fields">
                      {f('origin', { options: OPTIONS.origin })}
                      {['Instituição de saúde', 'Outros'].includes(scalars.origin) &&
                        f('originDetails', { label: 'Qual?' })}
                      {f('arrival', { options: OPTIONS.arrival })}
                      {f('informant', { options: OPTIONS.informant })}
                      {scalars.informant === 'Acompanhante' &&
                        f('informantName', { label: 'Nome do acompanhante' })}
                      {f('admissionReason', { multiline: true, full: true })}
                    </div>
                  </div>
                  {attachments(
                    'admissionContracts',
                    'Contratos de admissão',
                    'Adicione o arquivo correspondente ao contrato do residente.',
                  )}
                </>
              )}

              {key === 'files' && (
                <>
                  <section className="rs-subsection">
                    <h3>Inventário de pertences na entrada</h3>
                    {isHidden('inventory') ? (
                      <LockedField id="inventory" label="Inventário de pertences na entrada" full />
                    ) : (
                      <InventoryEditor
                        items={inventory}
                        errors={errors}
                        onCheck={checkField}
                        onChange={(next) => {
                          setInventory(next);
                          setDirty(true);
                        }}
                      />
                    )}
                  </section>
                  {attachments(
                    'admissionPhotos',
                    'Fotos do residente na entrada',
                    'Registros da admissão, separados da foto de identificação.',
                  )}
                  {attachments(
                    'documents',
                    'Documentos digitalizados',
                    'Identificação e demais documentos do cadastro.',
                  )}
                </>
              )}
    </>
  );
  const notices = (
    <>
            {alert && (
              <div className="form-alert" role="alert">
                {alert}
              </div>
            )}
            {conflict && (
              <div className="rs-alert" role="alert" tabIndex={-1} ref={alertBox}>
                <strong>Este cadastro foi alterado por outra pessoa enquanto você editava.</strong>
                {conflict.fields.length > 0 && <span>Campos alterados: {conflict.fields.join(', ')}.</span>}
                <div className="rs-alert-actions">
                  <button
                    type="button"
                    className="button button-outline"
                    onClick={() => {
                      fill(conflict.resident);
                      setConflict(null);
                    }}
                  >
                    Recarregar
                  </button>
                  <button
                    type="button"
                    className="button button-primary"
                    onClick={() => {
                      const latest = conflict.resident;
                      setView(latest);
                      void save(latest.version);
                    }}
                  >
                    Salvar minhas alterações por cima
                  </button>
                </div>
              </div>
            )}
            {failed && (
              <div className="rs-alert" role="alert" tabIndex={-1} ref={alertBox}>
                <strong>
                  Cadastro salvo, mas {failed.names.length}{' '}
                  {failed.names.length === 1 ? 'arquivo não foi enviado' : 'arquivos não foram enviados'}
                  : {failed.names.join(', ')}.
                </strong>
                <div className="rs-alert-actions">
                  <button type="button" className="button button-primary" onClick={() => void save()}>
                    Tentar de novo
                  </button>
                  <AppLink to={`/app/residentes/${failed.saved.id}`} go={go} className="button button-outline">
                    Ir para o perfil
                  </AppLink>
                </div>
              </div>
            )}
    </>
  );

  /** "x de y" ao vivo: o que se vê na tela + o que o perfil não vê, vindo do servidor. */
  const filledNow = visibleFilled(payload(), Boolean(photo || view?.photo), hidden);
  const liveProgress = (key: SectionKey): string => {
    if (key === 'files') {
      const waiting = (category: Pending['category']) =>
        (view?.files[category]?.length ?? 0) + pending.filter((p) => p.category === category).length;
      return filesProgress(
        inventory.filter(hasData).length,
        waiting('admissionPhotos'),
        waiting('documents'),
      ).text;
    }
    const server = view?.completion?.sections[key];
    const filled = filledNow[key] + (server?.hiddenFilled ?? 0);
    const total = server?.total ?? COUNTED[key].length;
    return filled ? `${filled} de ${total} preenchidos` : 'Nada preenchido ainda';
  };
  const openSection = (key: SectionKey) => {
    setSection(key);
    setCollapsed(false);
    // A seção aberta começa no topo da tela.
    window.setTimeout(() => document.getElementById(`rs-acc-head-${key}`)?.scrollIntoView?.(), 0);
  };

  if (mobile) {
    // 008 (US3): seções em sanfona, uma aberta por vez, e um único "Salvar" (protótipo 2, proposta C).
    const open = collapsed ? null : section;
    return (
      <div className="rs-page rs-acc-page">
        <header className="rs-heading">
          <div>
            <h1 tabIndex={-1} ref={heading}>
              {editing ? 'Editar residente' : 'Cadastrar residente'}
            </h1>
          </div>
          <AppLink to={returnRoute} go={go} className="button button-ghost">
            {editing ? 'Voltar ao perfil' : 'Ver residentes'}
          </AppLink>
        </header>
        <form
          className="rs-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <div className="rs-main">
            {notices}
            {SECTIONS.map(([key, title], index) => {
              const progress = liveProgress(key);
              const next = SECTIONS[index + 1];
              return (
                <section key={key} className="rs-acc">
                  <h2>
                    <button
                      type="button"
                      className="rs-acc-head"
                      id={`rs-acc-head-${key}`}
                      aria-expanded={open === key}
                      aria-controls={`rs-acc-${key}`}
                      onClick={() => (open === key ? setCollapsed(true) : openSection(key))}
                    >
                      <span className="rs-acc-name">
                        {title}
                        <small>{progress}</small>
                      </span>
                      <span className="rs-acc-arrow" aria-hidden="true">
                        ▾
                      </span>
                    </button>
                  </h2>
                  {open === key && (
                    <div className="rs-acc-body" id={`rs-acc-${key}`}>
                      {sectionContent(key)}
                      {next && (
                        <button
                          type="button"
                          className="button button-outline rs-acc-next"
                          onClick={() => openSection(next[0])}
                        >
                          Próxima seção: {next[1]} ›
                        </button>
                      )}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
          <footer className="rs-actions rs-acc-foot">
            <span className="rs-save-status" role="status" aria-live="polite">
              {busy ? 'Salvando…' : dirty ? 'Alterações ainda não salvas' : ''}
            </span>
            <button type="submit" className="button button-primary" disabled={busy}>
              Salvar
            </button>
          </footer>
        </form>
        <RemoveDialog
          name={removing?.name ?? null}
          busy={busy}
          onCancel={() => setRemoving(null)}
          onConfirm={() => void confirmRemove()}
        />
        {frameDialog}
      </div>
    );
  }

  return (
    <div className="rs-page">
      <header className="rs-heading">
        <div>
          <h1 tabIndex={-1} ref={heading}>
            {editing ? 'Editar residente' : 'Cadastrar residente'}
          </h1>
          <p className="access-lead">Preencha o que tiver agora. Você pode completar o cadastro depois.</p>
        </div>
        <AppLink to={returnRoute} go={go} className="button button-ghost">
          {editing ? 'Voltar ao perfil' : 'Ver residentes'}
        </AppLink>
      </header>

      <form
        className="rs-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="rs-layout">
          <div className="rs-tabs" role="tablist" aria-label="Seções do cadastro">
            {SECTIONS.map(([key, title]) => (
              <button
                key={key}
                type="button"
                role="tab"
                id={`rs-tab-${key}`}
                aria-controls={`rs-panel-${key}`}
                aria-selected={section === key}
                tabIndex={section === key ? 0 : -1}
                className={`rs-tab${section === key ? ' is-active' : ''}`}
                onClick={() => setSection(key)}
                onKeyDown={(event) => {
                  const order = SECTIONS.map(([k]) => k);
                  const index = order.indexOf(key);
                  const next =
                    event.key === 'ArrowDown' || event.key === 'ArrowRight'
                      ? order[(index + 1) % order.length]
                      : event.key === 'ArrowUp' || event.key === 'ArrowLeft'
                        ? order[(index - 1 + order.length) % order.length]
                        : null;
                  if (next) {
                    event.preventDefault();
                    setSection(next);
                    document.getElementById(`rs-tab-${next}`)?.focus();
                  }
                }}
              >
                <strong>{title}</strong>
                <span>{countLabel(key, counts[key])}</span>
              </button>
            ))}
          </div>

          <div className="rs-main">
            {notices}

            <section
              className="rs-panel"
              role="tabpanel"
              id={`rs-panel-${sectionKey}`}
              aria-labelledby={`rs-tab-${sectionKey}`}
            >
              <header className="rs-panel-heading">
                <h2>{sectionTitle}</h2>
                <p>{sectionDescription}</p>
              </header>

              {sectionContent(section)}
            </section>
          </div>
        </div>

        <footer className="rs-actions">
          <div className="rs-save-info">
            <strong>{scalars.name.trim() || 'Novo residente'}</strong>
            <span className="rs-save-status" role="status" aria-live="polite">
              {busy ? 'Salvando…' : dirty ? 'Alterações ainda não salvas' : 'Somente o nome é obrigatório'}
            </span>
          </div>
          <div className="rs-action-buttons">
            <button
              type="button"
              className="button button-outline"
              aria-label="Seção anterior"
              disabled={sectionIndex === 0}
              onClick={() => setSection(SECTIONS[sectionIndex - 1][0])}
            >
              ‹
            </button>
            <button
              type="button"
              className="button button-outline"
              disabled={sectionIndex === SECTIONS.length - 1}
              onClick={() => setSection(SECTIONS[sectionIndex + 1][0])}
            >
              Próxima seção
            </button>
            <button type="submit" className="button button-primary" disabled={busy}>
              Salvar cadastro
            </button>
          </div>
        </footer>
      </form>
      <RemoveDialog
        name={removing?.name ?? null}
        busy={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={() => void confirmRemove()}
      />
      {frameDialog}
    </div>
  );
}

function ContactsEditor({
  contacts,
  errors,
  isHidden,
  residentAddress,
  onCheck,
  cep,
  onChange,
}: {
  contacts: Contact[];
  errors: Record<string, string>;
  isHidden: (item: string) => boolean;
  residentAddress: Address;
  onCheck: (field: string) => void;
  cep: ReturnType<typeof useCepLookup>;
  onChange: (next: Contact[]) => void;
}) {
  const update = (index: number, patch: Partial<Contact>) =>
    onChange(contacts.map((contact, i) => (i === index ? { ...contact, ...patch } : contact)));
  return (
    <>
      {contacts.length === 0 && (
        <p className="rs-empty">Adicione quem deve ser contatado e informe o vínculo com o residente.</p>
      )}
      {contacts.map((contact, index) => {
        const prefix = `contacts.${index}`;
        const uid = contact.uid as string; // atribuído ao carregar e ao adicionar
        const field = (sub: keyof Contact, label: string, extra = {}) => (
          <Field
            id={`${prefix}-${sub}`}
            label={label}
            value={String(contact[sub] ?? '')}
            hidden={isHidden(CONTACT_ITEMS[sub])}
            error={errors[`${prefix}.${sub}`]}
            onBlur={() => onCheck(`${prefix}.${sub}`)}
            onChange={(value) =>
              update(index, {
                [sub]: sub === 'cpf' ? maskCpf(value) : sub === 'phone' ? maskPhone(value) : value,
              })
            }
            {...extra}
          />
        );
        return (
          <section key={uid} className="rs-repeat" aria-labelledby={`${prefix}-title`}>
            <header className="rs-repeat-heading">
              <h3 id={`${prefix}-title`}>Responsável {index + 1}</h3>
              <button
                type="button"
                className="button button-ghost"
                aria-label={`Remover responsável ${index + 1}`}
                onClick={() => onChange(contacts.filter((_, i) => i !== index))}
              >
                Remover
              </button>
            </header>
            <div className="rs-fields">
              {field('name', 'Nome do responsável', { full: true })}
              {field('relationship', 'Parentesco / vínculo', {
                placeholder: 'Informe o parentesco ou vínculo',
              })}
              {field('cpf', 'CPF', {
                inputMode: 'numeric',
                maxLength: 14,
                placeholder: '000.000.000-00',
              })}
              {field('phone', 'Telefone', {
                type: 'tel',
                inputMode: 'tel',
                maxLength: 15,
                placeholder: '(00) 00000-0000',
              })}
              {field('email', 'E-mail', { type: 'email', inputMode: 'email' })}
            </div>
            <label className="rs-checkbox-row">
              <input
                type="checkbox"
                checked={Boolean(contact.primary)}
                onChange={(event) => update(index, { primary: event.target.checked })}
              />
              <span>Contato prioritário</span>
            </label>
            {isHidden('contactAddress') ? (
              <LockedField id={`${prefix}-address`} label="Endereço do responsável" full />
            ) : (
              <details className="rs-contact-address" open={hasData(contact.address ?? {})}>
                <summary>Endereço do responsável</summary>
                <button
                  type="button"
                  className="button button-outline"
                  onClick={() => {
                    const copy = { ...residentAddress };
                    update(index, { address: copy });
                    cep.copied(uid, copy, 'resident'); // vale como está: sem busca
                  }}
                >
                  Copiar endereço do residente
                </button>
                <AddressFields
                  prefix={`${prefix}.address`}
                  value={contact.address ?? {}}
                  errors={errors}
                  onCheck={onCheck}
                  onChange={(value) => update(index, { address: value })}
                  cepStatus={cep.statuses[uid] ?? null}
                  locked={cep.locked(uid, contact.address ?? {})}
                  onUnlock={() => cep.unlock(uid)}
                  onCep={(value) => cep.typed({ key: uid, target: 'contact' }, value)}
                />
              </details>
            )}
          </section>
        );
      })}
      <button
        type="button"
        className="button button-outline"
        onClick={() => onChange([...contacts, { uid: crypto.randomUUID(), address: {} }])}
      >
        ＋ Adicionar responsável
      </button>
    </>
  );
}

function InventoryEditor({
  items,
  errors,
  onCheck,
  onChange,
}: {
  items: Belonging[];
  errors: Record<string, string>;
  onCheck: (field: string) => void;
  onChange: (next: Belonging[]) => void;
}) {
  const update = (index: number, patch: Partial<Belonging>) =>
    onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  return (
    <>
      {items.length === 0 && <p className="rs-empty">Nenhum pertence registrado.</p>}
      {items.map((item, index) => {
        const prefix = `inventory.${index}`;
        return (
          <section key={item.id ?? `novo-${index}`} className="rs-repeat">
            <header className="rs-repeat-heading">
              <h4>Pertence {index + 1}</h4>
              <button
                type="button"
                className="button button-ghost"
                aria-label={`Remover pertence ${index + 1}`}
                onClick={() => onChange(items.filter((_, i) => i !== index))}
              >
                Remover
              </button>
            </header>
            <div className="rs-fields">
              <Field
                id={`${prefix}-description`}
                label="Descrição do pertence"
                full
                placeholder="Identifique o item recebido"
                value={String(item.description ?? '')}
                error={errors[`${prefix}.description`]}
                onBlur={() => onCheck(`${prefix}.description`)}
                onChange={(value) => update(index, { description: value })}
              />
              <Field
                id={`${prefix}-quantity`}
                label="Quantidade"
                inputMode="numeric"
                value={String(item.quantity ?? '')}
                error={errors[`${prefix}.quantity`]}
                onBlur={() => onCheck(`${prefix}.quantity`)}
                onChange={(value) => update(index, { quantity: value })}
              />
              <Field
                id={`${prefix}-condition`}
                label="Estado na entrada"
                options={OPTIONS.condition}
                value={item.condition ?? ''}
                onChange={(value) => update(index, { condition: value })}
              />
              <Field
                id={`${prefix}-notes`}
                label="Observação do pertence"
                full
                value={String(item.notes ?? '')}
                onChange={(value) => update(index, { notes: value })}
              />
            </div>
          </section>
        );
      })}
      <button
        type="button"
        className="button button-outline"
        onClick={() => onChange([...items, { quantity: '1' }])}
      >
        ＋ Adicionar pertence
      </button>
    </>
  );
}

