export interface PublicImage {
  src: string;
  alt: string;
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
  };
}

export interface PublicationCandidate {
  site: PublicSiteConfiguration;
  approval: { confirmed: boolean; reference: string | null };
}
