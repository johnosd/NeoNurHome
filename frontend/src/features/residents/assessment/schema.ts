// Esquema da avaliação de enfermagem (020): espelho de `residents/assessment_schema.py`
// (`test_assessment_schema_mirror.py` compara o JSON entre as marcas). O resto do arquivo é só
// apresentação (linhas, unidades, textos de apoio), como no protótipo aprovado.

export type FieldType = 'num' | 'one' | 'many' | 'side' | 'text' | 'area' | 'date' | 'list' | 'level';

export interface Field {
  key: string;
  label: string;
  type: FieldType;
  options?: string[];
  when?: [string, string[]];
  columns?: [string, string, string[]][];
}

export const SECTIONS: Record<string, { title: string; fields: Field[] }> = /* schema:begin */ {
  "vitals": {
    "title": "Sinais vitais e medidas",
    "fields": [
      {
        "key": "weight",
        "label": "Peso",
        "type": "num"
      },
      {
        "key": "height",
        "label": "Altura",
        "type": "num"
      },
      {
        "key": "systolic",
        "label": "Pressão sistólica",
        "type": "num"
      },
      {
        "key": "diastolic",
        "label": "Pressão diastólica",
        "type": "num"
      },
      {
        "key": "heartRate",
        "label": "Frequência cardíaca (FC)",
        "type": "num"
      },
      {
        "key": "pulse",
        "label": "Pulso",
        "type": "num"
      },
      {
        "key": "respiratoryRate",
        "label": "Frequência respiratória (FR)",
        "type": "num"
      },
      {
        "key": "temperature",
        "label": "Temperatura",
        "type": "num"
      }
    ]
  },
  "nutrition": {
    "title": "Estado nutricional",
    "fields": [
      {
        "key": "status",
        "label": "Estado",
        "type": "one",
        "options": [
          "Normal",
          "Desnutrido",
          "Emagrecido",
          "Obeso"
        ]
      },
      {
        "key": "notes",
        "label": "Observação",
        "type": "text"
      }
    ]
  },
  "consciousness": {
    "title": "Nível de consciência",
    "fields": [
      {
        "key": "level",
        "label": "Nível",
        "type": "one",
        "options": [
          "Lúcido e orientado",
          "Sonolento",
          "Torporoso",
          "Confuso"
        ]
      },
      {
        "key": "notes",
        "label": "Observação",
        "type": "text"
      }
    ]
  },
  "speech": {
    "title": "Comunicação (fala)",
    "fields": [
      {
        "key": "status",
        "label": "Fala",
        "type": "one",
        "options": [
          "Normal",
          "Arrastada",
          "Balbuciada",
          "Afasia"
        ]
      }
    ]
  },
  "headNeck": {
    "title": "Cabeça e pescoço",
    "fields": [
      {
        "key": "skull",
        "label": "Crânio",
        "type": "one",
        "options": [
          "Íntegro",
          "Abaulamentos"
        ]
      },
      {
        "key": "skullDetail",
        "label": "Descrever os abaulamentos",
        "type": "text",
        "when": [
          "skull",
          [
            "Abaulamentos"
          ]
        ]
      },
      {
        "key": "scalp",
        "label": "Couro cabeludo",
        "type": "many",
        "options": [
          "Normal",
          "Com sujidade",
          "Pediculose",
          "Outros"
        ]
      },
      {
        "key": "vision",
        "label": "Olhos",
        "type": "one",
        "options": [
          "Preservada",
          "Diminuída"
        ]
      },
      {
        "key": "visionSide",
        "label": "Lado",
        "type": "side",
        "options": [
          "Direito",
          "Esquerdo"
        ],
        "when": [
          "vision",
          [
            "Diminuída"
          ]
        ]
      },
      {
        "key": "visionOther",
        "label": "Outros achados (olhos)",
        "type": "text"
      },
      {
        "key": "pupils",
        "label": "Pupilas",
        "type": "one",
        "options": [
          "Isocóricas",
          "Anisocórica",
          "Miose",
          "Midríase"
        ]
      },
      {
        "key": "pupilsSide",
        "label": "Lado",
        "type": "side",
        "options": [
          "Direito",
          "Esquerdo"
        ],
        "when": [
          "pupils",
          [
            "Miose",
            "Midríase"
          ]
        ]
      },
      {
        "key": "nose",
        "label": "Nariz",
        "type": "many",
        "options": [
          "Normal",
          "Desvio de septo",
          "Obstrução"
        ]
      },
      {
        "key": "mouth",
        "label": "Boca",
        "type": "many",
        "options": [
          "Íntegra",
          "Gengivite",
          "Aftas",
          "Sialorreia",
          "Halitose"
        ]
      },
      {
        "key": "tongue",
        "label": "Língua",
        "type": "one",
        "options": [
          "Normal",
          "Saburrosa"
        ]
      },
      {
        "key": "oralMucosa",
        "label": "Mucosa oral",
        "type": "one",
        "options": [
          "Hidratada",
          "Desidratada"
        ]
      },
      {
        "key": "neck",
        "label": "Pescoço",
        "type": "one",
        "options": [
          "Normal",
          "Linfonodos palpáveis"
        ]
      },
      {
        "key": "neckDetail",
        "label": "Descrever os linfonodos",
        "type": "text",
        "when": [
          "neck",
          [
            "Linfonodos palpáveis"
          ]
        ]
      },
      {
        "key": "earPinna",
        "label": "Ouvido",
        "type": "one",
        "options": [
          "Simétrico",
          "Assimétrico"
        ]
      },
      {
        "key": "hearing",
        "label": "Audição",
        "type": "one",
        "options": [
          "Preservada",
          "Diminuída"
        ]
      },
      {
        "key": "hearingSide",
        "label": "Lado",
        "type": "side",
        "options": [
          "Direito",
          "Esquerdo"
        ],
        "when": [
          "hearing",
          [
            "Diminuída"
          ]
        ]
      },
      {
        "key": "hearingOther",
        "label": "Outros achados (audição)",
        "type": "text"
      }
    ]
  },
  "skin": {
    "title": "Pele",
    "fields": [
      {
        "key": "color",
        "label": "Coloração",
        "type": "one",
        "options": [
          "Corada",
          "Hipocorada"
        ]
      },
      {
        "key": "hydration",
        "label": "Hidratação",
        "type": "one",
        "options": [
          "Hidratada",
          "Desidratada"
        ]
      },
      {
        "key": "jaundice",
        "label": "Icterícia",
        "type": "one",
        "options": [
          "Anictérica",
          "Ictérica"
        ]
      },
      {
        "key": "cyanosis",
        "label": "Cianose",
        "type": "one",
        "options": [
          "Acianótica",
          "Cianótica"
        ]
      },
      {
        "key": "lesions",
        "label": "Lesões e marcas",
        "type": "many",
        "options": [
          "Equimoses",
          "Máculas",
          "Pápulas",
          "Vesículas",
          "Bolhas",
          "Nódulos",
          "Lacerações",
          "Fissuras",
          "Cicatrizes"
        ]
      },
      {
        "key": "notes",
        "label": "Observação",
        "type": "text"
      },
      {
        "key": "pressureUlcers",
        "label": "Úlcera por pressão",
        "type": "list",
        "columns": [
          [
            "site",
            "Local",
            []
          ],
          [
            "grade",
            "Grau",
            [
              "I",
              "II",
              "III",
              "IV"
            ]
          ]
        ]
      },
      {
        "key": "dressings",
        "label": "Curativos",
        "type": "list",
        "columns": [
          [
            "description",
            "Descrição",
            []
          ],
          [
            "region",
            "Região",
            []
          ],
          [
            "aspect",
            "Aspecto",
            []
          ],
          [
            "type",
            "Tipo",
            []
          ]
        ]
      }
    ]
  },
  "cardio": {
    "title": "Cardiovascular",
    "fields": [
      {
        "key": "auscultation",
        "label": "Ausculta",
        "type": "one",
        "options": [
          "BRNF 2T",
          "Com sopro"
        ]
      },
      {
        "key": "murmur",
        "label": "Descrever o sopro",
        "type": "text",
        "when": [
          "auscultation",
          [
            "Com sopro"
          ]
        ]
      },
      {
        "key": "ictus",
        "label": "Ictus",
        "type": "one",
        "options": [
          "Palpável",
          "Não palpável"
        ]
      },
      {
        "key": "perfusion",
        "label": "Perfusão periférica",
        "type": "one",
        "options": [
          "Boa",
          "Diminuída"
        ]
      },
      {
        "key": "perfusionWhere",
        "label": "Onde",
        "type": "text",
        "when": [
          "perfusion",
          [
            "Diminuída"
          ]
        ]
      },
      {
        "key": "pulse",
        "label": "Pulso",
        "type": "many",
        "options": [
          "Presente",
          "Rítmico",
          "Arrítmico",
          "Cheio",
          "Filiforme",
          "Diminuído",
          "Ausente"
        ]
      }
    ]
  },
  "respiratory": {
    "title": "Respiratório",
    "fields": [
      {
        "key": "breathSounds",
        "label": "Murmúrio vesicular",
        "type": "one",
        "options": [
          "MV+",
          "MV−"
        ]
      },
      {
        "key": "breathSoundsWhere",
        "label": "Onde",
        "type": "text",
        "when": [
          "breathSounds",
          [
            "MV−"
          ]
        ]
      },
      {
        "key": "expansion",
        "label": "Expansibilidade",
        "type": "one",
        "options": [
          "Boa",
          "Diminuída"
        ]
      },
      {
        "key": "pattern",
        "label": "Padrão",
        "type": "one",
        "options": [
          "Eupneico",
          "Bradipneico",
          "Taquipneico",
          "Dispneico"
        ]
      },
      {
        "key": "cough",
        "label": "Tosse",
        "type": "many",
        "options": [
          "Seca",
          "Produtiva"
        ]
      },
      {
        "key": "adventitious",
        "label": "Ruídos",
        "type": "many",
        "options": [
          "Roncos",
          "Estertores",
          "Sibilos"
        ]
      },
      {
        "key": "adventitiousWhere",
        "label": "Onde",
        "type": "text",
        "when": [
          "adventitious",
          [
            "Roncos",
            "Estertores",
            "Sibilos"
          ]
        ]
      }
    ]
  },
  "gastro": {
    "title": "Gastrointestinal",
    "fields": [
      {
        "key": "abdomen",
        "label": "Abdome",
        "type": "many",
        "options": [
          "Plano",
          "Escavado",
          "Flácido",
          "Globoso",
          "Distendido",
          "Tenso"
        ]
      },
      {
        "key": "bowelSounds",
        "label": "Ruídos hidroaéreos (RHA)",
        "type": "one",
        "options": [
          "Presentes",
          "Aumentados",
          "Diminuídos",
          "Ausentes"
        ]
      },
      {
        "key": "hernia",
        "label": "Hérnia",
        "type": "one",
        "options": [
          "Não",
          "Sim"
        ]
      },
      {
        "key": "herniaWhere",
        "label": "Onde",
        "type": "text",
        "when": [
          "hernia",
          [
            "Sim"
          ]
        ]
      },
      {
        "key": "percussion",
        "label": "Percussão",
        "type": "one",
        "options": [
          "Timpânico",
          "Maciço"
        ]
      },
      {
        "key": "pain",
        "label": "Dor à palpação",
        "type": "one",
        "options": [
          "Indolor",
          "Doloroso"
        ]
      },
      {
        "key": "diet",
        "label": "Dieta",
        "type": "one",
        "options": [
          "ABVO (aceita bem via oral)",
          "APVO (aceita pouco via oral)",
          "SNE (sonda nasoenteral)",
          "SNG (sonda nasogástrica)"
        ]
      },
      {
        "key": "stools",
        "label": "Evacuações",
        "type": "many",
        "options": [
          "Normais",
          "Diarreia",
          "Melena",
          "Constipação",
          "Outros"
        ]
      }
    ]
  },
  "genitourinary": {
    "title": "Geniturinário",
    "fields": [
      {
        "key": "findings",
        "label": "Eliminação urinária",
        "type": "many",
        "options": [
          "Micção espontânea",
          "Urgência",
          "Incontinência",
          "Noctúria",
          "Disúria",
          "Oligúria",
          "Anúria",
          "Hematúria",
          "Piúria",
          "Polaciúria",
          "Fraldas",
          "SVA",
          "SVD"
        ]
      },
      {
        "key": "svdDate",
        "label": "Data de passagem da SVD",
        "type": "date",
        "when": [
          "findings",
          [
            "SVD"
          ]
        ]
      },
      {
        "key": "notes",
        "label": "Observação",
        "type": "text"
      }
    ]
  },
  "locomotor": {
    "title": "Locomotor",
    "fields": [
      {
        "key": "upperStrength",
        "label": "Membros superiores (MMSS)",
        "type": "one",
        "options": [
          "Força preservada",
          "Força diminuída"
        ]
      },
      {
        "key": "upper",
        "label": "Achados (MMSS)",
        "type": "many",
        "options": [
          "Paresia",
          "Parestesia",
          "Plegia",
          "Edema",
          "Amputação"
        ]
      },
      {
        "key": "upperDetail",
        "label": "Descrever (MMSS)",
        "type": "text"
      },
      {
        "key": "lowerStrength",
        "label": "Membros inferiores (MMII)",
        "type": "one",
        "options": [
          "Força preservada",
          "Força diminuída"
        ]
      },
      {
        "key": "lower",
        "label": "Achados (MMII)",
        "type": "many",
        "options": [
          "Paresia",
          "Parestesia",
          "Plegia",
          "Edema",
          "Amputação"
        ]
      },
      {
        "key": "lowerDetail",
        "label": "Descrever (MMII)",
        "type": "text"
      },
      {
        "key": "notes",
        "label": "Observação",
        "type": "text"
      }
    ]
  },
  "dependency": {
    "title": "Dependência por atividade",
    "fields": [
      {
        "key": "eating",
        "label": "Comer e beber",
        "type": "level",
        "options": [
          "0 Independente",
          "1 Aparelho",
          "2 Ajuda de pessoas",
          "3 Dependente"
        ]
      },
      {
        "key": "bathing",
        "label": "Banho",
        "type": "level",
        "options": [
          "0 Independente",
          "1 Aparelho",
          "2 Ajuda de pessoas",
          "3 Dependente"
        ]
      },
      {
        "key": "dressing",
        "label": "Vestir-se",
        "type": "level",
        "options": [
          "0 Independente",
          "1 Aparelho",
          "2 Ajuda de pessoas",
          "3 Dependente"
        ]
      },
      {
        "key": "stairs",
        "label": "Subir escadas",
        "type": "level",
        "options": [
          "0 Independente",
          "1 Aparelho",
          "2 Ajuda de pessoas",
          "3 Dependente"
        ]
      },
      {
        "key": "walking",
        "label": "Deambular",
        "type": "level",
        "options": [
          "0 Independente",
          "1 Aparelho",
          "2 Ajuda de pessoas",
          "3 Dependente"
        ]
      },
      {
        "key": "bedMobility",
        "label": "Mobilidade na cama",
        "type": "level",
        "options": [
          "0 Independente",
          "1 Aparelho",
          "2 Ajuda de pessoas",
          "3 Dependente"
        ]
      }
    ]
  },
  "medications": {
    "title": "Medicações informadas na entrada",
    "fields": [
      {
        "key": "medications",
        "label": "Medicações informadas na entrada",
        "type": "list",
        "columns": [
          [
            "name",
            "Nome",
            []
          ],
          [
            "dose",
            "Dose",
            []
          ],
          [
            "schedule",
            "Horário ou frequência",
            []
          ],
          [
            "notes",
            "Observação",
            []
          ]
        ]
      }
    ]
  },
  "notes": {
    "title": "Observações gerais",
    "fields": [
      {
        "key": "notes",
        "label": "Observações gerais",
        "type": "area"
      }
    ]
  }
} /* schema:end */;

/** Seções cujo valor vai direto em `data.<seção>`, sem objeto de campos. */
export const FLAT = ['medications', 'notes'];

export interface Row {
  label: string;
  help?: string;
  keys: string[]; // o primeiro é o campo da linha; os demais, subcampos dele
}

const row = (label: string, keys: string, help?: string): Row => ({
  label,
  keys: keys.split(' '),
  help,
});

const own = (section: string): Row[] =>
  SECTIONS[section].fields.map((field) => row(field.label, field.key));

export const ROWS: Record<string, Row[]> = {
  vitals: [
    row('Peso', 'weight'),
    row('Altura', 'height'),
    row('Pressão arterial (PA)', 'systolic diastolic'),
    row('Frequência cardíaca (FC)', 'heartRate'),
    row('Pulso', 'pulse'),
    row('Frequência respiratória (FR)', 'respiratoryRate'),
    row('Temperatura', 'temperature'),
  ],
  nutrition: own('nutrition'),
  consciousness: own('consciousness'),
  speech: own('speech'),
  headNeck: [
    row('Crânio', 'skull skullDetail'),
    row('Couro cabeludo', 'scalp'),
    row('Olhos', 'vision visionSide visionOther', 'Acuidade visual'),
    row('Pupilas', 'pupils pupilsSide'),
    row('Nariz', 'nose'),
    row('Boca', 'mouth'),
    row('Língua', 'tongue'),
    row('Mucosa oral', 'oralMucosa'),
    row('Pescoço', 'neck neckDetail'),
    row('Ouvido', 'earPinna', 'Pavilhão auricular'),
    row('Audição', 'hearing hearingSide hearingOther', 'Acuidade auditiva'),
  ],
  skin: own('skin'),
  cardio: [
    row('Ausculta', 'auscultation murmur', 'BRNF 2T = bulhas rítmicas normofonéticas em 2 tempos'),
    row('Ictus', 'ictus'),
    row('Perfusão periférica', 'perfusion perfusionWhere'),
    row('Pulso', 'pulse'),
  ],
  respiratory: [
    row('Murmúrio vesicular', 'breathSounds breathSoundsWhere', 'MV+ presente; MV− diminuído ou ausente'),
    row('Expansibilidade', 'expansion'),
    row('Padrão', 'pattern'),
    row('Tosse', 'cough'),
    row('Ruídos', 'adventitious adventitiousWhere'),
  ],
  gastro: [
    row('Abdome', 'abdomen'),
    row('Ruídos hidroaéreos (RHA)', 'bowelSounds'),
    row('Hérnia', 'hernia herniaWhere'),
    row('Percussão', 'percussion'),
    row('Dor à palpação', 'pain'),
    row('Dieta', 'diet'),
    row('Evacuações', 'stools'),
  ],
  genitourinary: [row('Eliminação urinária', 'findings svdDate'), row('Observação', 'notes')],
  locomotor: [
    row('Membros superiores (MMSS)', 'upperStrength upper upperDetail'),
    row('Membros inferiores (MMII)', 'lowerStrength lower lowerDetail'),
    row('Observação', 'notes'),
  ],
  dependency: own('dependency'),
  medications: [row('Medicações', 'medications', 'Informação da avaliação: não vira prescrição.')],
  notes: [row('Observações', 'notes')],
};

export const UNITS: Record<string, string> = {
  weight: 'kg',
  height: 'm',
  systolic: 'mmHg',
  diastolic: 'mmHg',
  heartRate: 'bpm',
  pulse: 'bpm',
  respiratoryRate: 'ipm',
  temperature: '°C',
};

export const ADD_LABEL: Record<string, string> = {
  pressureUlcers: 'Adicionar úlcera',
  dressings: 'Adicionar curativo',
  medications: 'Adicionar medicação',
};
