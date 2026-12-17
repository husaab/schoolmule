// Certificate Templates (Admin Panel → Certificate Templates, and the
// Certificates window on a Student View). Backend: /api/certificate-templates.

export type CertificateFrame = 'double' | 'corners' | 'band' | 'plain';
export type CertificateLettering = 'classic' | 'modern' | 'script';
export type CertificatePaper = 'letter' | 'a4';
export type CertificateHeader = 'auto' | 'logo' | 'name' | 'both';
export type CertificateDatePosition = 'above' | 'below';
export type CertificateDateFormat = 'long' | 'dmy' | 'iso';
export type CertificateNameSize = 'small' | 'medium' | 'large';

export type CertificateOrientation = 'landscape' | 'portrait';
export type CertificateTextFont = 'classic' | 'modern' | 'elegant' | 'script';
/** 'text' or 'accent' (the design's two colours), or a colour of its own (#rrggbb). */
export type CertificateColorRef = 'text' | 'accent' | string;

/** Where a piece sits: percent of the page (x and w of its width, y and h of its height). */
interface CertificatePieceBase {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface CertificateTextPiece extends CertificatePieceBase {
  type: 'text';
  /** May hold blanks ({student}, {date}…) filled for each student. */
  text: string;
  font: CertificateTextFont;
  /** In hundredths of the page's width. */
  size: number;
  bold: boolean;
  italic: boolean;
  caps: boolean;
  align: 'left' | 'center' | 'right';
  color: CertificateColorRef;
  /** Set smaller, when need be, to stay on one line inside its box. */
  fit: boolean;
}
export interface CertificateImagePiece extends CertificatePieceBase {
  type: 'image';
  source: 'logo' | 'signature' | 'stamp' | 'upload';
  /** An uploaded picture's storage path (source 'upload'). */
  path?: string;
  fit: 'contain' | 'cover';
}
export interface CertificateLinePiece extends CertificatePieceBase {
  type: 'line';
  color: CertificateColorRef;
  thick: number;
}
export interface CertificateBoxPiece extends CertificatePieceBase {
  type: 'box';
  color: CertificateColorRef;
  /** The border's thickness; 0 for none. */
  thick: number;
  fill: 'none' | CertificateColorRef;
}
export type CertificatePiece = CertificateTextPiece | CertificateImagePiece | CertificateLinePiece | CertificateBoxPiece;

/** A free layout: the certificate as loose pieces, the last one on top. */
export interface CertificateLayout {
  orientation: CertificateOrientation;
  elements: CertificatePiece[];
}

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
  /**
   * null: drawn from the choices above. Otherwise the loose pieces it is drawn
   * from instead; only paper, the two colours and the date choices still apply.
   */
  layout: CertificateLayout | null;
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
    orientations?: CertificateOrientation[];
    textFonts?: CertificateTextFont[];
    maxElements?: number;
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
