export interface PublicImage {
  src: string;
  alt: string;
}

// 003: campos novos são opcionais para manter válidos o conteúdo e as fixtures travadas da 001/002.
export interface OpeningHours {
  dayOfWeek: string[];
  opens: string;
  closes: string;
}

export interface SeoConfiguration {
  title: string;
  description: string;
  siteUrl: string;
  shareImage: PublicImage | null;
  localBusiness: {
    streetAddress: string;
    addressLocality: string;
    addressRegion: string;
    postalCode: string | null;
    openingHours: OpeningHours[];
  } | null;
}

export interface MeasurementConfiguration {
  ga4Id: string;
  adsId: string;
  adsConversionLabel: string;
}

export interface PrivacyNotice {
  controller: string;
  contact: string;
  updatedOn: string;
  paragraphs: string[];
}

export interface PublicSiteConfiguration {
  schemaVersion: 1;
  preview: boolean;
  institution: {
    id: string;
    name: string;
    summary: string;
    about: string;
    teamDescription: string;
  };
  branding: { logoLight: string; logoDark: string };
  contact: {
    whatsappDigits: string | null;
    phoneLabel: string | null;
    address: string | null;
    hours: string | null;
    whatsappMessage?: string | null;
  };
  spaces: Array<{
    id: string;
    title: string;
    description: string;
    image: PublicImage | null;
  }>;
  teamImage: PublicImage | null;
  hero: {
    poster: PublicImage | null;
    video: { desktopSrc: string; mobileSrc: string | null } | null;
    tagline?: string | null;
  };
  seo?: SeoConfiguration | null;
  measurement?: MeasurementConfiguration | null;
  privacy?: PrivacyNotice | null;
}

export interface PublicationCandidate {
  site: PublicSiteConfiguration;
  approval: { confirmed: boolean; reference: string | null };
}
