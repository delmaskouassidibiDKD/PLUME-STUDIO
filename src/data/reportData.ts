export type DocVersion = 'soutenance' | 'corrected' | 'original';

export const PDF_ORIGINAL_URL = '/assets/aistudio/Document1_1__1___1__b3ad8249.pdf';
export const PDF_SOURCE_URL = '/assets/aistudio/Rapport_Stage_BTS_Corrige_80p.pdf';
export const PDF_SOUTENANCE_URL = '/assets/aistudio/Rapport_Stage_BTS_Soutenance.pdf';

export const PDF_EXPORT_FILENAME = 'Rapport_Stage_BTS_DIBI_Kouassi_Delmas_UNICI_Corrige_80p.pdf';
export const PDF_SOUTENANCE_EXPORT_FILENAME =
  'Rapport_Stage_BTS_DIBI_Kouassi_Delmas_UNICI_Soutenance_40p.pdf';

export const DOCX_CORRECTED_URL = '/assets/aistudio/Rapport_Stage_BTS_Corrige_80p.docx';
export const DOCX_SOUTENANCE_URL = '/assets/aistudio/Rapport_Stage_BTS_Soutenance.docx';

export const DOCX_CORRECTED_EXPORT_FILENAME =
  'Rapport_Stage_BTS_DIBI_Kouassi_Delmas_UNICI_Complet_80p.docx';
export const DOCX_SOUTENANCE_EXPORT_FILENAME =
  'Rapport_Stage_BTS_DIBI_Kouassi_Delmas_UNICI_Soutenance_40p.docx';

export interface ReportSection {
  id: string;
  title: string;
  pdfPage: number;
  docPage?: number;
  level: 0 | 1 | 2;
  group?: string;
}

export interface DetectedIssue {
  id: string;
  pdfPage: number;
  docPage?: number;
  category: 'Cohérence' | 'Orthographe' | 'Mise en forme' | 'Chiffres';
  excerpt: string;
  detail: string;
}

export interface AppliedRevision {
  id: string;
  pdfPage: number;
  title: string;
  description: string;
  appliedAt: string;
}

export interface UserNote {
  id: string;
  pdfPage: number;
  text: string;
  createdAt: string;
  resolved: boolean;
}

export const REPORT_SECTIONS: ReportSection[] = [
  { id: 'cover', title: 'Page de garde', pdfPage: 1, level: 0 },
  { id: 'sommaire', title: 'Sommaire', pdfPage: 2, docPage: 1, level: 0 },
  { id: 'dedicaces', title: 'Dédicaces', pdfPage: 3, docPage: 2, level: 0 },
  { id: 'remerciements', title: 'Remerciements', pdfPage: 4, docPage: 3, level: 0 },
  { id: 'avant-propos', title: 'Avant-propos', pdfPage: 5, docPage: 4, level: 0 },
  { id: 'intro', title: 'Introduction', pdfPage: 6, docPage: 5, level: 0 },

  {
    id: 'p1',
    title: 'Première partie : Structure d’accueil',
    pdfPage: 7,
    docPage: 6,
    level: 0,
  },
  { id: 'p1-unici', title: 'I. Présentation de UNICI (Historique, Mission, Objectifs)', pdfPage: 8, docPage: 7, level: 1 },
  { id: 'p1-org', title: '4. Organisation & 5. Fonctionnement', pdfPage: 9, docPage: 8, level: 2 },
  { id: 'p1-organigramme', title: '6. Organigramme général UNICI', pdfPage: 12, docPage: 11, level: 2 },
  { id: 'p1-maint', title: 'II. Le service maintenance', pdfPage: 13, docPage: 12, level: 1 },

  {
    id: 'p2',
    title: 'Deuxième partie : Étude technique et état des lieux',
    pdfPage: 14,
    docPage: 13,
    level: 0,
  },
  { id: 'p2-theme', title: 'I. Présentation du thème', pdfPage: 15, docPage: 14, level: 1 },
  { id: 'p2-gen', title: 'II. Généralités sur la maintenance', pdfPage: 16, docPage: 15, level: 1 },
  { id: 'p2-schema', title: '4. Schéma des types de maintenance', pdfPage: 17, docPage: 16, level: 2 },
  { id: 'p2-audit', title: 'III. Audit des coffrets sur poteaux', pdfPage: 18, docPage: 17, level: 1 },
  { id: 'p2-plan', title: 'Figure 1 : Plan d’implantation (CP-1 à CP-22)', pdfPage: 19, docPage: 18, level: 2 },
  { id: 'p2-role', title: 'Légende, rôle fonctionnel & méthodologie', pdfPage: 20, docPage: 19, level: 2 },
  { id: 'cp-01', title: 'Coffret CP-01', pdfPage: 21, docPage: 20, level: 2, group: 'coffrets' },
  { id: 'cp-02', title: 'Coffret CP-02', pdfPage: 23, docPage: 22, level: 2, group: 'coffrets' },
  { id: 'cp-03', title: 'Coffret CP-03', pdfPage: 25, docPage: 24, level: 2, group: 'coffrets' },
  { id: 'cp-04', title: 'Coffret CP-04', pdfPage: 26, docPage: 25, level: 2, group: 'coffrets' },
  { id: 'cp-05', title: 'Coffret CP-05', pdfPage: 28, docPage: 27, level: 2, group: 'coffrets' },
  { id: 'cp-06', title: 'Coffret CP-06', pdfPage: 29, docPage: 28, level: 2, group: 'coffrets' },
  { id: 'cp-07', title: 'Coffret CP-07', pdfPage: 31, docPage: 30, level: 2, group: 'coffrets' },
  { id: 'cp-08', title: 'Coffret CP-08', pdfPage: 32, docPage: 31, level: 2, group: 'coffrets' },
  { id: 'cp-09', title: 'Coffret CP-09', pdfPage: 33, docPage: 32, level: 2, group: 'coffrets' },
  { id: 'cp-10', title: 'Coffret CP-10 (Pont roulant)', pdfPage: 34, docPage: 33, level: 2, group: 'coffrets' },
  { id: 'cp-11', title: 'Coffret CP-11', pdfPage: 37, docPage: 36, level: 2, group: 'coffrets' },
  { id: 'cp-12', title: 'Coffret CP-12', pdfPage: 38, docPage: 37, level: 2, group: 'coffrets' },
  { id: 'cp-13', title: 'Coffret CP-13', pdfPage: 39, docPage: 38, level: 2, group: 'coffrets' },
  { id: 'cp-14', title: 'Coffret CP-14 (Ligne grillage)', pdfPage: 41, docPage: 40, level: 2, group: 'coffrets' },
  { id: 'cp-15', title: 'Coffret CP-15', pdfPage: 43, docPage: 42, level: 2, group: 'coffrets' },
  { id: 'cp-16', title: 'Coffret CP-16', pdfPage: 44, docPage: 43, level: 2, group: 'coffrets' },
  { id: 'cp-17', title: 'Coffret CP-17', pdfPage: 45, docPage: 44, level: 2, group: 'coffrets' },
  { id: 'cp-18', title: 'Coffret CP-18', pdfPage: 46, docPage: 45, level: 2, group: 'coffrets' },
  { id: 'cp-19', title: 'Coffret CP-19', pdfPage: 48, docPage: 47, level: 2, group: 'coffrets' },
  { id: 'cp-20', title: 'Coffret CP-20', pdfPage: 49, docPage: 48, level: 2, group: 'coffrets' },
  { id: 'cp-21', title: 'Coffret CP-21', pdfPage: 51, docPage: 50, level: 2, group: 'coffrets' },
  { id: 'cp-22', title: 'Coffret CP-22', pdfPage: 52, docPage: 51, level: 2, group: 'coffrets' },
  { id: 'p2-bilan', title: '5. Bilan global et synthèse', pdfPage: 54, docPage: 53, level: 1 },
  { id: 'p2-tableau', title: 'Tableau synoptique (102 anomalies)', pdfPage: 55, docPage: 54, level: 2 },
  { id: 'p2-analyse', title: 'Analyse transversale des 4 familles', pdfPage: 56, docPage: 55, level: 2 },

  {
    id: 'p3',
    title: 'Troisième partie : Remise en état et maintenance',
    pdfPage: 57,
    docPage: 56,
    level: 0,
  },
  { id: 'p3-pareto', title: 'I. Plan d’action & Diagramme de Pareto', pdfPage: 58, docPage: 57, level: 1 },
  { id: 'p3-pareto-tab', title: 'Tableau des priorités de Pareto', pdfPage: 59, docPage: 58, level: 2 },
  { id: 'p3-r14', title: 'Actions prioritaires (Rang 1 à 4)', pdfPage: 60, docPage: 59, level: 2 },
  { id: 'p3-r58', title: 'Mise en conformité appareillage (Rang 5 à 8)', pdfPage: 61, docPage: 60, level: 2 },
  { id: 'p3-r912', title: 'Actions ciblées (Rang 9 à 12) & NF C 18-510', pdfPage: 63, docPage: 62, level: 2 },
  { id: 'p3-recap', title: 'Tableau récapitulatif du plan d’action', pdfPage: 64, docPage: 63, level: 2 },
  { id: 'p3-devis', title: 'II. Estimation financière & devis matériel', pdfPage: 65, docPage: 64, level: 1 },
  { id: 'p3-enveloppes', title: 'Enveloppes Hager Orion Plus FL124A', pdfPage: 66, docPage: 65, level: 2 },
  { id: 'p3-lot1', title: 'Lot 1 — Sécurité mécanique et câblage', pdfPage: 67, docPage: 66, level: 2 },
  { id: 'p3-lot2', title: 'Lot 2 — Appareillage modulaire', pdfPage: 70, docPage: 69, level: 2 },
  { id: 'p3-lot3', title: 'Lot 3 — Prises IP67 et différentiel', pdfPage: 73, docPage: 72, level: 2 },
  { id: 'p3-devis-tab', title: 'Tableau récapitulatif du devis (FCFA)', pdfPage: 75, docPage: 74, level: 2 },
  { id: 'p3-maint', title: '2. Plan de maintenance préventive', pdfPage: 76, docPage: 75, level: 1 },

  { id: 'conclusion', title: 'Conclusion', pdfPage: 77, docPage: 76, level: 0 },
  { id: 'biblio', title: 'Bibliographie, webographie & logithèque', pdfPage: 78, docPage: 77, level: 0 },
  { id: 'tdm', title: 'Table des matières', pdfPage: 79, docPage: 78, level: 0 },
];

export const SOUTENANCE_SECTIONS: ReportSection[] = [
  { id: 's-cover', title: 'Page de garde', pdfPage: 1, level: 0 },
  { id: 's-sommaire', title: 'Sommaire', pdfPage: 2, docPage: 1, level: 0 },
  { id: 's-dedicaces', title: 'Dédicaces', pdfPage: 3, docPage: 2, level: 0 },
  { id: 's-remerciements', title: 'Remerciements', pdfPage: 4, docPage: 3, level: 0 },
  { id: 's-avant-propos', title: 'Avant-propos', pdfPage: 5, docPage: 4, level: 0 },
  { id: 's-intro', title: 'Introduction', pdfPage: 6, docPage: 5, level: 0 },

  { id: 's-p1', title: 'Première partie : Structure d’accueil', pdfPage: 7, docPage: 6, level: 0 },
  { id: 's-p1-unici', title: 'I. Présentation d’UNICI (Historique, Mission, Objectifs)', pdfPage: 8, docPage: 7, level: 1 },
  { id: 's-p1-org', title: '4. Organisation structurelle et fonctionnement', pdfPage: 9, docPage: 8, level: 2 },
  { id: 's-p1-organigramme', title: '5. Organigramme général d’UNICI', pdfPage: 10, docPage: 9, level: 2 },
  { id: 's-p1-maint', title: 'II. Le service maintenance', pdfPage: 11, docPage: 10, level: 1 },

  { id: 's-p2', title: 'Deuxième partie : Étude technique et état des lieux', pdfPage: 12, docPage: 11, level: 0 },
  { id: 's-p2-theme', title: 'I. Présentation du thème', pdfPage: 13, docPage: 12, level: 1 },
  { id: 's-p2-gen', title: 'II. Généralités sur la maintenance', pdfPage: 14, docPage: 13, level: 1 },
  { id: 's-p2-schema', title: '4. Schéma des types de maintenance', pdfPage: 15, docPage: 14, level: 2 },
  { id: 's-p2-audit', title: 'III. Audit, rôle fonctionnel & méthodologie', pdfPage: 16, docPage: 15, level: 1 },
  { id: 's-p2-plan', title: 'Figure 1 : Plan d’implantation (CP-1 à CP-22)', pdfPage: 17, docPage: 16, level: 2 },
  { id: 's-cp02', title: 'Profil 1 : CP-02 (Piquages directs & câblage)', pdfPage: 18, docPage: 17, level: 2, group: 'coffrets' },
  { id: 's-cp17', title: 'Profil 2 : CP-17 (Enveloppe détruite / hors service)', pdfPage: 19, docPage: 18, level: 2, group: 'coffrets' },
  { id: 's-cp22', title: 'Profil 3 : CP-22 (Absence terre & DDR 30 mA)', pdfPage: 20, docPage: 19, level: 2, group: 'coffrets' },
  { id: 's-cp10-14', title: 'Profil 4 : CP-10 & CP-14 (Force Motrice)', pdfPage: 21, docPage: 20, level: 2, group: 'coffrets' },
  { id: 's-p2-synop', title: '5. Tableau synoptique (22 coffrets / 102 anomalies)', pdfPage: 22, docPage: 21, level: 1 },
  { id: 's-p2-analyse', title: 'Analyse transversale des 4 familles', pdfPage: 23, docPage: 22, level: 2 },

  { id: 's-p3', title: 'Troisième partie : Remise en état et maintenance', pdfPage: 24, docPage: 23, level: 0 },
  { id: 's-p3-pareto', title: 'I. Plan d’action & Diagramme de Pareto', pdfPage: 25, docPage: 24, level: 1 },
  { id: 's-p3-pareto-tab', title: 'Tableau des priorités de Pareto', pdfPage: 26, docPage: 25, level: 2 },
  { id: 's-p3-r14', title: '2. Actions prioritaires (Rang 1 à 4)', pdfPage: 27, docPage: 26, level: 2 },
  { id: 's-p3-r58', title: '3. Mise en conformité appareillage (Rang 5 à 8)', pdfPage: 28, docPage: 27, level: 2 },
  { id: 's-p3-r912', title: '4. Actions ciblées (Rang 9–12) & NF C 18-510', pdfPage: 30, docPage: 29, level: 2 },
  { id: 's-p3-recap', title: 'Tableau récapitulatif du plan d’action', pdfPage: 31, docPage: 30, level: 2 },
  { id: 's-p3-devis-intro', title: 'II. Estimation financière & devis matériel', pdfPage: 32, docPage: 31, level: 1 },
  { id: 's-p3-mat1', title: 'Enveloppes Hager Orion Plus & Lot 1', pdfPage: 33, docPage: 32, level: 2 },
  { id: 's-p3-mat2', title: 'Lot 1 (suite) & Lot 2 — Appareillage modulaire', pdfPage: 34, docPage: 33, level: 2 },
  { id: 's-p3-mat3', title: 'Lot 2 (suite) & Lot 3 — Prises IP67 / différentiel', pdfPage: 35, docPage: 34, level: 2 },
  { id: 's-p3-devis', title: 'Tableau récapitulatif du devis (5 988 150 FCFA)', pdfPage: 36, docPage: 35, level: 2 },
  { id: 's-p3-maint', title: '2. Plan de maintenance préventive', pdfPage: 37, docPage: 36, level: 1 },

  { id: 's-conclusion', title: 'Conclusion', pdfPage: 38, docPage: 37, level: 0 },
  { id: 's-biblio', title: 'Bibliographie, webographie & logithèque', pdfPage: 39, docPage: 38, level: 0 },
  { id: 's-tdm', title: 'Table des matières', pdfPage: 40, docPage: 39, level: 0 },
];

export const DETECTED_ISSUES: DetectedIssue[] = [
  {
    id: 'iss-1',
    pdfPage: 1,
    category: 'Mise en forme',
    excerpt: 'M .ARTHUR ZEHOUA · Période 2026–2027',
    detail: 'Espace avant le point dans « M .ARTHUR » et période de stage à vérifier (05 oct. 2026 au 05 jan. 2027).',
  },
  {
    id: 'iss-2',
    pdfPage: 2,
    docPage: 1,
    category: 'Cohérence',
    excerpt: 'Titre Deuxième partie différent de la page 14',
    detail: 'Le sommaire indique « CADRE DE L’ÉTUDE… » alors que la page de titre (p. 14) affiche « ÉTUDE THÉORIQUE… ».',
  },
  {
    id: 'iss-3',
    pdfPage: 5,
    docPage: 4,
    category: 'Orthographe',
    excerpt: '« durant cE stage »',
    detail: 'Majuscule parasite sur « cE » dans le dernier paragraphe de l’avant-propos.',
  },
  {
    id: 'iss-4',
    pdfPage: 8,
    docPage: 7,
    category: 'Orthographe',
    excerpt: '« quatre pôle », « plusieurs entreprise », « de là sous-région »',
    detail: 'Plusieurs accords manquants et « là » au lieu de « la » dans Historique et Mission.',
  },
  {
    id: 'iss-5',
    pdfPage: 9,
    docPage: 8,
    category: 'Orthographe',
    excerpt: '« ENTENDRE LEUR RÉSEAU », « 5 .FONCTONNEMENT », « UNIVERSELLE NDUSTRIE »',
    detail: '« ÉTENDRE » écrit « ENTENDRE », lettres manquantes dans « FONCTIONNEMENT » et « INDUSTRIE ».',
  },
  {
    id: 'iss-6',
    pdfPage: 10,
    docPage: 9,
    category: 'Orthographe',
    excerpt: '« Elle a sous a coupé », « vielle aussi », « le Branting »',
    detail: 'Phrases corrompues (« sous sa coupe », « veille aussi », « le Branding ») dans la section Direction Commerciale.',
  },
  {
    id: 'iss-7',
    pdfPage: 15,
    docPage: 14,
    category: 'Orthographe',
    excerpt: '« une chiffrage financier »',
    detail: 'Erreur de genre : remplacer par « un chiffrage financier ».',
  },
  {
    id: 'iss-8',
    pdfPage: 16,
    docPage: 15,
    category: 'Orthographe',
    excerpt: '« comme lensemble de toutes les actions »',
    detail: 'Apostrophe manquante dans « l’ensemble ».',
  },
  {
    id: 'iss-9',
    pdfPage: 44,
    docPage: 43,
    category: 'Orthographe',
    excerpt: '« remarqués sur the terrain »',
    detail: 'Mot anglais « the » au lieu de « le » sur la fiche CP-15.',
  },
  {
    id: 'iss-10',
    pdfPage: 52,
    docPage: 51,
    category: 'Mise en forme',
    excerpt: '« -_Encrassement » et ligne en doublon (CP-21)',
    detail: 'Tiret bas parasite et phrase « Le câblage est désordonné… » répétée deux fois.',
  },
  {
    id: 'iss-11',
    pdfPage: 58,
    docPage: 57,
    category: 'Mise en forme',
    excerpt: '« DES P RIORITÉS », « Abîmé », « Branchement directs »',
    detail: 'Espace dans « PRIORITÉS » et accords à harmoniser dans le paragraphe Pareto.',
  },
  {
    id: 'iss-12',
    pdfPage: 65,
    docPage: 64,
    category: 'Cohérence',
    excerpt: '« Hager Vector (IP65 / IK08) » vs « Hager Orion Plus (IP65 / IK10) »',
    detail: 'Le texte (pp. 65, 67, 70) mentionne encore Hager Vector alors que la fiche p. 66 et le devis p. 75 utilisent Hager Orion Plus FL124A.',
  },
  {
    id: 'iss-13',
    pdfPage: 74,
    docPage: 73,
    category: 'Orthographe',
    excerpt: '« → nterrupteur différentiel tétrapolaire »',
    detail: 'Lettre « I » manquante au début du titre « Interrupteur différentiel ».',
  },
  {
    id: 'iss-14',
    pdfPage: 75,
    docPage: 74,
    category: 'Chiffres',
    excerpt: '« Coffret metalliqque » et espacement des montants',
    detail: 'Faute de frappe « métallique » et séparateurs de milliers irréguliers (245000, 4410000, 5703000, 5988 150 FCFA).',
  },
  {
    id: 'iss-15',
    pdfPage: 79,
    docPage: 78,
    category: 'Mise en forme',
    excerpt: 'Ligne « 4. ORGANISATION… 7 / INDUSTRIES… 8 »',
    detail: 'Un seul titre est découpé sur deux lignes avec deux numéros de page différents dans la table des matières.',
  },
];

// Live PDF revisions applied to the 80-page report (click any item to inspect that page)
export const APPLIED_REVISIONS: AppliedRevision[] = [
  {
    id: 'rev-1',
    pdfPage: 1,
    title: 'Couverture — Accents & M. ARTHUR ZEHOUA',
    description: 'Accents ajoutés (RÉPUBLIQUE, CÔTE, SUPÉRIEUR, MAÎTRE, ÉTUDIANT), « M .ARTHUR » corrigé en « M. ARTHUR ». Période 2026–2027 conservée intacte.',
    appliedAt: 'Appliquée',
  },
  {
    id: 'rev-2',
    pdfPage: 2,
    title: 'Sommaire — Alignement parfait à droite',
    description: 'Sommaire entièrement recomposé avec pointillés réguliers, numéros alignés à droite et titre « Étude technique et état des lieux des installations ».',
    appliedAt: 'Appliquée',
  },
  {
    id: 'rev-3',
    pdfPage: 4,
    title: 'Remerciements — Abréviations & puces',
    description: '« Mr » remplacé par « M. » pour M. AYE AIME et M. ARTHUR ZEHOUA ; puce uniformisée sur le 3e point.',
    appliedAt: 'Appliquée',
  },
  {
    id: 'rev-4',
    pdfPage: 5,
    title: 'Avant-propos — Orthographe & casse',
    description: '« AVANT-PROPOS » avec trait d’union, « du 05 OCTOBRE 2026 au 05 JANVIER 2027 » et « durant ce stage » corrigé.',
    appliedAt: 'Appliquée',
  },
  {
    id: 'rev-5',
    pdfPage: 8,
    title: 'Présentation UNICI — Accords & nom exact',
    description: '« quatre pôles », « plusieurs entreprises », « UNIVERSELLE INDUSTRIES », « son leadership et sa notoriété », « la sous-région », « valeur ajoutée à ses produits ».',
    appliedAt: 'Appliquée',
  },
  {
    id: 'rev-6',
    pdfPage: 9,
    title: 'Objectifs & Fonctionnement — Fautes corrigées',
    description: '« ÉTENDRE SON RÉSEAU », « 5. FONCTIONNEMENT », « UNIVERSELLE INDUSTRIES », « Direction générale », « personnes physiques ou morales », « comptes d’exploitation ».',
    appliedAt: 'Appliquée',
  },
  {
    id: 'rev-7',
    pdfPage: 10,
    title: 'Direction Commerciale — Syntaxe nettoyée',
    description: '« Elle assure également l’encadrement… », « veille aussi », « chargé de l’élaboration », « le branding ».',
    appliedAt: 'Appliquée',
  },
  {
    id: 'rev-8',
    pdfPage: 11,
    title: 'Direction Technique — Accords corrigés',
    description: '« coûts standards », « pièces de rechange », « trois mille pièces de rechange », « disponibles ».',
    appliedAt: 'Appliquée',
  },
  {
    id: 'rev-9',
    pdfPage: 13,
    title: 'Service Maintenance — Norme & Organigramme',
    description: 'Norme corrigée en « NF EN 13306 (ex-NF X 60-010) » ; « CHEFFE ELECTRICIEN » corrigé en « CHEF ELECTRICIEN » sur l’organigramme.',
    appliedAt: 'Appliquée',
  },
  {
    id: 'rev-9b',
    pdfPage: 14,
    title: 'Deuxième partie — Titre professionnalisé',
    description: '« ÉTUDE THÉORIQUE » remplacé par « ÉTUDE TECHNIQUE ET ÉTAT DES LIEUX DES INSTALLATIONS » sur l’intercalaire (p. 14), le sommaire (p. 2) et la table des matières (p. 79).',
    appliedAt: 'Appliquée',
  },
  {
    id: 'rev-10',
    pdfPage: 15,
    title: 'Présentation du thème — Accents & genre',
    description: '« un chiffrage financier détaillé » et accents rétablis sur les titres (ÉNONCÉ, THÈME, PROBLÉMATIQUE).',
    appliedAt: 'Appliquée',
  },
  {
    id: 'rev-11',
    pdfPage: 16,
    title: 'Généralités sur la maintenance — Titre & puce',
    description: 'Titre harmonisé en « II. GÉNÉRALITÉS SUR LA MAINTENANCE », « l’ensemble » corrigé et 4e puce ajoutée.',
    appliedAt: 'Appliquée',
  },
  {
    id: 'rev-12',
    pdfPage: 17,
    title: 'Schéma maintenance — Ponctuation',
    description: 'Double point supprimé à la fin de « système en panne. ».',
    appliedAt: 'Appliquée',
  },
  {
    id: 'rev-13',
    pdfPage: 29,
    title: 'Fiches CP-01 à CP-22 — Langage, unités & doublons',
    description: '« gâté(e) » remplacé par « endommagé(e) / hors service » (pp. 29, 38, 40, 49, 52), « sur le terrain » (p. 44), unité « 380 V » complétée (pp. 22, 39, 43–52), doublons supprimés (pp. 52–53).',
    appliedAt: 'Appliquée',
  },
  {
    id: 'rev-14',
    pdfPage: 55,
    title: 'Tableau synoptique — Note « colonnes »',
    description: '« Enveloppe abîmée » accordé et note corrigée : « Les colonnes surlignées en bleu clair » (CP-10 et CP-14).',
    appliedAt: 'Appliquée',
  },
  {
    id: 'rev-15',
    pdfPage: 58,
    title: 'Pareto & Plan d’action (pp. 58–64)',
    description: '« DES PRIORITÉS », « fermeture abîmée », « branchements directs », parenthèse fermée (p. 60), « Problème 5 : Branchements directs » (p. 61).',
    appliedAt: 'Appliquée',
  },
  {
    id: 'rev-16',
    pdfPage: 65,
    title: 'Harmonisation Hager Orion Plus FL124A (pp. 65–70)',
    description: 'Toutes les références résiduelles à « Hager Vector (IK08) » remplacées par « Hager Orion Plus FL124A (IP65 / IK10) » sur les pages 65, 67 et 70.',
    appliedAt: 'Appliquée',
  },
  {
    id: 'rev-17',
    pdfPage: 74,
    title: 'Lot 3 — Titre Interrupteur différentiel',
    description: 'Lettre « I » rétablie dans « → Interrupteur différentiel tétrapolaire 4P ».',
    appliedAt: 'Appliquée',
  },
  {
    id: 'rev-18',
    pdfPage: 75,
    title: 'Tableau du devis — Orthographe & montants',
    description: '« Coffret métallique Hager Orion Plus » et espaces des milliers ajoutés (245 000 · 4 410 000 · 5 703 000 · 5 988 150 FCFA).',
    appliedAt: 'Appliquée',
  },
  {
    id: 'rev-19',
    pdfPage: 76,
    title: 'Maintenance préventive — Casse harmonisée',
    description: '« hors tension » harmonisé en « Hors tension » sur la ligne Semestrielle.',
    appliedAt: 'Appliquée',
  },
  {
    id: 'rev-20',
    pdfPage: 78,
    title: 'Bibliographie, Webographie & Logithèque',
    description: 'Titre harmonisé, norme corrigée en « NF EN 13306 (ex-NF X 60-010) » et ligne « Outils d’intelligence artificielle » retirée.',
    appliedAt: 'Appliquée',
  },
  {
    id: 'rev-21',
    pdfPage: 79,
    title: 'Table des matières (pp. 79–80) — Réalignée',
    description: 'Pages 79 et 80 entièrement recomposées : tous les numéros de pages vérifiés et alignés à droite, accents rétablis, entrée « 4. Organisation… » réunie sur une ligne.',
    appliedAt: 'Appliquée',
  },
];

// Clickable summary of changes in the 40-page (39 numbered pages) pure-Word Soutenance PDF
export const SOUTENANCE_REVISIONS: AppliedRevision[] = [
  {
    id: 'sout-1',
    pdfPage: 2,
    title: 'Sommaire & mise en page Word fidèle (39 pages numérotées)',
    description: 'Style Word original strictement conservé (aucun encadré ni couleur artificielle) avec numérotation continue de 1 à 39.',
    appliedAt: 'Soutenance',
  },
  {
    id: 'sout-2',
    pdfPage: 8,
    title: 'Présentation UNICI condensée en 2 pages Word propres',
    description: 'Historique, mission et les 5 objectifs réunis sur p. 8 ; organisation des 4 directions (CA, DG, DAF, DC, DO, DT) en style Word d’origine p. 9, sans encadrés ni notes ajoutées.',
    appliedAt: 'Soutenance',
  },
  {
    id: 'sout-3',
    pdfPage: 16,
    title: 'Audit, légende, rôle & méthodologie + Plan Usine 1 intact',
    description: 'Présentation complète de la répartition, légende, rôle et 4 axes de diagnostic sur une page (p. 16), suivie du plan d’implantation original en pleine page (p. 17).',
    appliedAt: 'Soutenance',
  },
  {
    id: 'sout-4',
    pdfPage: 18,
    title: '4 profils illustrés reliant les coffrets aux mêmes problèmes (pp. 18–21)',
    description: 'CP-02, CP-17, CP-22 et CP-10/CP-14 présentés dans votre mise en page Word exacte, en listant pour chaque cas tous les autres coffrets qui partagent les mêmes anomalies.',
    appliedAt: 'Soutenance',
  },
  {
    id: 'sout-5',
    pdfPage: 22,
    title: 'Tableau synoptique complet sur 1 seule page conservé intact',
    description: 'Votre tableau original des 22 coffrets / 102 anomalies est conservé en entier sur une seule page (p. 22), sans doublon ni découpage, suivi de l’analyse transversale (p. 23).',
    appliedAt: 'Soutenance',
  },
  {
    id: 'sout-6',
    pdfPage: 27,
    title: 'Toutes vos propositions correctives conservées à l’identique (pp. 27–31)',
    description: 'Problèmes 1 à 10, consignation NF C 18-510 et tableau récapitulatif du plan d’action repris intégralement depuis vos pages originales, sans rien supprimer.',
    appliedAt: 'Soutenance',
  },
  {
    id: 'sout-7',
    pdfPage: 33,
    title: 'Tous les 15 équipements à acheter conservés avec leurs photos (pp. 33–35)',
    description: 'Enveloppes Hager Orion Plus FL124A et Lots 1, 2 et 3 complets (15 photos, descriptions, fournisseurs SOGEP-Africa/Voomstore CI et prix), optimisés sans espaces vides sur 3 pages Word.',
    appliedAt: 'Soutenance',
  },
  {
    id: 'sout-8',
    pdfPage: 36,
    title: 'Devis estimatif (5 988 150 FCFA), maintenance, conclusion & TDM',
    description: 'Devis complet (p. 36), planning préventif (p. 37), conclusion (p. 38), références (p. 39) conservés intacts et table des matières alignée sur 1 page (p. 40).',
    appliedAt: 'Soutenance',
  },
];

