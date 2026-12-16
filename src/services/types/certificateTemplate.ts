// Certificate Templates (Admin Panel → Certificate Templates, and the
// Certificates window on a Student View). Backend: /api/certificate-templates.

export type CertificateFrame = 'double' | 'corners' | 'band' | 'plain';
export type CertificateLettering = 'classic' | 'modern' | 'script';
export type CertificatePaper = 'letter' | 'a4';
export type CertificateHeader = 'auto' | 'logo' | 'name' | 'both';
export type CertificateDatePosition = 'above' | 'below';
export type CertificateDateFormat = 'long' | 'dmy' | 'iso';
export type CertificateNameSize = 'small' | 'medium' | 'large';

export interface CertificateSigner {
  /** Takes the name from School Settings and the signature from School Assets. */
  principal: boolean;
  /** Overrides the principal's name, or names a second signer. */
  name: string;
  title: string;
  /** The signature image prints above the line, in place of the name. */
  signature: boolean;
}

/** What a certificate looks like: a closed set of choices the backend checks. */
export interface CertificateDesign {
  paper: CertificatePaper;
  header: CertificateHeader;
  color: string;
  accent: string;
  frame: CertificateFrame;
  lettering: CertificateLettering;
  /** How large the student's name is set. */
  nameSize: CertificateNameSize;
  /** '' = the Student View's name. */
  title: string;
  presented: string;
  /** '' = the Student View's description. */
  body: string;
  showGrade: boolean;
  showMetric: boolean;
  /** The words before the average ('' prints the number alone). */
  metricLabel: string;
  datePosition: CertificateDatePosition;
  dateFormat: CertificateDateFormat;
  /** The word under the date's line ('' prints none). */
  dateLabel: string;
  /** 'YYYY-MM-DD' prints that day on every certificate; '' prints the day it is made. */
  dateFixed: string;
  signers: CertificateSigner[];
  stamp: boolean;
}

export interface CertificateTemplate {
  templateId: string;
  name: string;
  design: CertificateDesign;
  isDefault: boolean;
  /** Student Views that print with it. */
  viewCount: number;
  updatedAt: string;
}

export interface CertificateTemplateList {
  templates: CertificateTemplate[];
  /** What prints while the school has no default template of its own. */
  builtIn: { design: CertificateDesign };
  canDesign: boolean;
}

export interface CertificateSetup {
  school: { name: string; principal: string };
  has: { logo: boolean; principalSignature: boolean; stamp: boolean };
  /** Two colours picked from the logo; null without a usable logo. */
  suggested: { color: string; accent: string | null } | null;
  defaultDesign: CertificateDesign;
  options: {
    frames: CertificateFrame[];
    letterings: CertificateLettering[];
    papers: CertificatePaper[];
    headers: CertificateHeader[];
    datePositions: CertificateDatePosition[];
    dateFormats: CertificateDateFormat[];
    nameSizes: CertificateNameSize[];
    blanks: string[];
  };
  neutral: { color: string; accent: string };
}

/** The student and award a preview prints; anything left out is a sample. */
export interface CertificateSample {
  studentName?: string;
  grade?: string;
  /** null: a real student with no average, who previews (and prints) without one. */
  metric?: number | null;
  viewName?: string;
  viewDescription?: string;
}

export interface CertificatePreviewRequest {
  design?: CertificateDesign;
  templateId?: string | null;
  paper?: CertificatePaper;
  sample?: CertificateSample;
}

export interface CertificatePreview {
  html: string;
  design: CertificateDesign;
  /** The page in CSS pixels. */
  page: { width: number; height: number };
}

export interface CertificateSuggestion {
  name: string;
  design: CertificateDesign;
}
