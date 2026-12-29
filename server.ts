import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const ALLOWED_CATEGORIES = new Set([
  'rapport',
  'ebook',
  'cv',
  'certificat',
  'fiction',
  'devis',
]);
const ALLOWED_ASPECT_RATIOS = new Set(['3:4', '16:9', '1:1']);
const MAX_MESSAGES = 24;
const MAX_MSG_CHARS = 12000;
const MAX_CONTEXT_CHARS = 28000;
const MAX_IMAGE_B64_CHARS = 8_000_000;

interface ChatMessageInput {
  role: 'user' | 'assistant';
  text: string;
}

interface ImageAttachmentInput {
  mimeType: string;
  data: string;
  label?: string;
}

function getGenAIClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function validateMessages(raw: unknown): ChatMessageInput[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_MESSAGES) {
    return null;
  }
  const validated: ChatMessageInput[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') return null;
    const rec = item as Record<string, unknown>;
    const role = rec.role;
    const text = rec.text;
    if ((role !== 'user' && role !== 'assistant') || typeof text !== 'string') {
      return null;
    }
    const trimmed = text.trim();
    if (!trimmed || trimmed.length > MAX_MSG_CHARS) {
      return null;
    }
    validated.push({ role, text: trimmed });
  }
  if (validated[validated.length - 1].role !== 'user') {
    return null;
  }
  return validated;
}

function validateImageAttachment(raw: unknown): ImageAttachmentInput | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'object') return null;
  const rec = raw as Record<string, unknown>;
  if (
    typeof rec.mimeType !== 'string' ||
    !ALLOWED_IMAGE_MIMES.has(rec.mimeType) ||
    typeof rec.data !== 'string' ||
    rec.data.length === 0 ||
    rec.data.length > MAX_IMAGE_B64_CHARS
  ) {
    return null;
  }
  if (!/^[A-Za-z0-9+/=\s]+$/.test(rec.data)) {
    return null;
  }
  const label = typeof rec.label === 'string' ? rec.label.slice(0, 120) : undefined;
  return {
    mimeType: rec.mimeType,
    data: rec.data.replace(/\s+/g, ''),
    label,
  };
}

function formatApiError(err: unknown): string {
  const rawMessage = err instanceof Error ? err.message : String(err);
  if (/API_KEY_INVALID|PERMISSION_DENIED|401|403/i.test(rawMessage)) {
    return 'Clé API invalide ou non autorisée. Vérifiez votre clé dans Settings > Secrets.';
  }
  if (/RESOURCE_EXHAUSTED|429/i.test(rawMessage)) {
    return 'Quota temporairement atteint. Réessayez dans quelques instants.';
  }
  return 'Erreur lors de la génération. Veuillez réessayer.';
}

function sanitizeSvg(rawSvg: string): string | null {
  const match = rawSvg.match(/<svg[\s\S]*?<\/svg>/i);
  if (!match) return null;
  let svg = match[0];

  // Strictly strip executable or external-loading constructs
  svg = svg
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:xlink:)?href\s*=\s*(?:"\s*(?:javascript:|https?:|data:)[^"]*"|'\s*(?:javascript:|https?:|data:)[^']*')/gi, '');

  if (!/xmlns\s*=/i.test(svg)) {
    svg = svg.replace(/<svg/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }

  return svg;
}

const CREATIVE_DOC_JSON_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Titre principal du document.' },
    subtitle: { type: 'string', description: 'Sous-titre ou accroche courte.' },
    author: { type: 'string', description: 'Nom de l’auteur, candidat ou créateur.' },
    organization: {
      type: 'string',
      description: 'Établissement, maison d’édition, entreprise ou organisme émetteur.',
    },
    dateLabel: { type: 'string', description: 'Date ou mention d’édition (ex: Décembre 2026).' },
    category: {
      type: 'string',
      enum: ['rapport', 'ebook', 'cv', 'certificat', 'fiction', 'devis'],
    },
    theme: {
      type: 'string',
      enum: ['editorial', 'moderne', 'certificat', 'livre'],
    },
    orientation: {
      type: 'string',
      enum: ['portrait', 'landscape'],
    },
    showBorder: { type: 'boolean' },
    showCover: { type: 'boolean' },
    accentColor: {
      type: 'string',
      description: 'Couleur hexadécimale sobre (ex: #1E3A8A, #0F172A, #7C2D12, #14532D).',
    },
    summaryNote: {
      type: 'string',
      description: 'Court résumé en 1-2 phrases expliquant ce qui a été créé ou modifié.',
    },
    sections: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          subtitle: { type: 'string' },
          blocks: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                type: {
                  type: 'string',
                  enum: [
                    'heading',
                    'paragraph',
                    'bullets',
                    'quote',
                    'dialogue',
                    'table',
                    'signature',
                  ],
                },
                text: { type: 'string' },
                speaker: { type: 'string' },
                stageDirection: { type: 'string' },
                items: { type: 'array', items: { type: 'string' } },
                table: {
                  type: 'object',
                  properties: {
                    headers: { type: 'array', items: { type: 'string' } },
                    rows: {
                      type: 'array',
                      items: { type: 'array', items: { type: 'string' } },
                    },
                  },
                  required: ['headers', 'rows'],
                },
                signature: {
                  type: 'object',
                  properties: {
                    leftLabel: { type: 'string' },
                    leftName: { type: 'string' },
                    rightLabel: { type: 'string' },
                    rightName: { type: 'string' },
                    placeAndDate: { type: 'string' },
                  },
                  required: ['leftLabel', 'leftName', 'rightLabel', 'rightName'],
                },
              },
              required: ['type'],
            },
          },
        },
        required: ['title', 'blocks'],
      },
    },
  },
  required: [
    'title',
    'subtitle',
    'author',
    'organization',
    'dateLabel',
    'category',
    'theme',
    'orientation',
    'showBorder',
    'showCover',
    'accentColor',
    'summaryNote',
    'sections',
  ],
};

function attachIdsToDocument(raw: Record<string, unknown>, existingImages?: Map<string, { imageUrl: string; caption?: string }>, coverImageUrl?: string) {
  const sectionsRaw = Array.isArray(raw.sections) ? raw.sections : [];
  const sections = sectionsRaw.map((sec, sIdx) => {
    const s = (sec ?? {}) as Record<string, unknown>;
    const blocksRaw = Array.isArray(s.blocks) ? s.blocks : [];
    const blocks: Array<Record<string, unknown>> = blocksRaw.map((blk, bIdx) => {
      const b = (blk ?? {}) as Record<string, unknown>;
      return {
        id: `blk-${Date.now()}-${sIdx}-${bIdx}`,
        ...b,
      };
    });

    // Preserve any existing image blocks if section title matches during an edit
    const secTitle = typeof s.title === 'string' ? s.title : `Section ${sIdx + 1}`;
    const preserved = existingImages?.get(secTitle.toLowerCase());
    if (preserved) {
      blocks.push({
        id: `blk-img-${Date.now()}-${sIdx}`,
        type: 'image',
        imageUrl: preserved.imageUrl,
        caption: preserved.caption || '',
      });
    }

    return {
      id: `sec-${Date.now()}-${sIdx}`,
      title: secTitle,
      subtitle: typeof s.subtitle === 'string' ? s.subtitle : undefined,
      blocks,
    };
  });

  return {
    title: typeof raw.title === 'string' ? raw.title : 'Nouveau document',
    subtitle: typeof raw.subtitle === 'string' ? raw.subtitle : '',
    author: typeof raw.author === 'string' ? raw.author : 'Auteur',
    organization: typeof raw.organization === 'string' ? raw.organization : 'Plume Studio',
    dateLabel: typeof raw.dateLabel === 'string' ? raw.dateLabel : '2026',
    category: ALLOWED_CATEGORIES.has(String(raw.category)) ? raw.category : 'ebook',
    theme: ['editorial', 'moderne', 'certificat', 'livre'].includes(String(raw.theme))
      ? raw.theme
      : 'editorial',
    orientation: raw.orientation === 'landscape' ? 'landscape' : 'portrait',
    showBorder: Boolean(raw.showBorder),
    showCover: Boolean(raw.showCover),
    accentColor:
      typeof raw.accentColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(raw.accentColor)
        ? raw.accentColor
        : '#1E3A8A',
    coverImageUrl,
    sections: sections.length > 0 ? sections : [{ id: `sec-${Date.now()}-0`, title: 'Introduction', blocks: [{ id: `blk-${Date.now()}-0`, type: 'paragraph', text: 'Commencez à rédiger votre contenu ici.' }] }],
  };
}

function buildSystemInstruction(params: {
  documentTitle: string;
  currentPage: number;
  totalPages: number;
  documentOutline: string;
  pageText: string;
}): string {
  const parts: string[] = [
    "Tu es l’assistant éditorial de Plume Studio, expert en rédaction, mise en page Word/PDF, structuration d’e-books à vendre, écriture de romans, contes, pièces de théâtre, rapports académiques, CV, certificats et devis commerciaux.",
    'Réponds toujours en français clair, structuré, concret et direct, avec des points numérotés ou des listes à puces faciles à scanner.',
    'Quand tu fais référence à une page précise du document ouvert, écris explicitement "Page X" (par exemple "Page 2") afin que l’utilisateur puisse cliquer dessus.',
    'Ne mentionne jamais de noms de modèles internes ni de plateforme externe.',
    '',
    '--- CONTEXTE DU DOCUMENT ACTUELLEMENT OUVERT ---',
    `Titre du document : ${params.documentTitle}`,
    `Page / Section actuellement affichée : Page ${params.currentPage} sur ${params.totalPages}`,
  ];

  if (params.documentOutline) {
    parts.push('', 'Plan / Sommaire du document :', params.documentOutline);
  }

  if (params.pageText) {
    parts.push('', `Contenu de la Page ${params.currentPage} :`, params.pageText);
  } else {
    parts.push(
      '',
      `(Aucun texte brut extrait pour la Page ${params.currentPage} — il peut s’agir d’un schéma ou d’une couverture.)`
    );
  }

  return parts.join('\n');
}

function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // 1. Streaming Assistant Chat (works for both PDF projects & Creative documents)
  app.post('/api/assistant/chat', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const messages = validateMessages(body.messages);
    if (!messages) {
      res.status(400).json({ error: 'Messages invalides ou trop longs.' });
      return;
    }

    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: 'Clé API non configurée côté serveur. Vérifiez le panneau Settings > Secrets.',
      });
      return;
    }

    const documentTitle =
      typeof body.documentTitle === 'string' && body.documentTitle.trim()
        ? body.documentTitle.trim().slice(0, 200)
        : 'Document sans titre';
    const currentPage =
      typeof body.currentPage === 'number' && Number.isInteger(body.currentPage) && body.currentPage >= 1
        ? body.currentPage
        : 1;
    const totalPages =
      typeof body.totalPages === 'number' && Number.isInteger(body.totalPages) && body.totalPages >= 1
        ? body.totalPages
        : 1;
    const pageText =
      typeof body.pageText === 'string' ? body.pageText.trim().slice(0, MAX_CONTEXT_CHARS) : '';
    const documentOutline =
      typeof body.documentOutline === 'string' ? body.documentOutline.trim().slice(0, 8000) : '';

    let imageAttachment: ImageAttachmentInput | null = null;
    if (body.imageAttachment !== undefined && body.imageAttachment !== null) {
      imageAttachment = validateImageAttachment(body.imageAttachment);
      if (!imageAttachment) {
        res.status(400).json({
          error: 'Pièce jointe image invalide (PNG, JPEG ou WebP uniquement, 6 Mo max).',
        });
        return;
      }
    }

    const systemInstruction = buildSystemInstruction({
      documentTitle,
      currentPage,
      totalPages,
      documentOutline,
      pageText,
    });

    const historyTranscript =
      messages.length > 1
        ? messages
            .slice(0, -1)
            .map((m) => (m.role === 'user' ? `Utilisateur : ${m.text}` : `Assistant : ${m.text}`))
            .join('\n\n')
        : '';

    const latestUserText = messages[messages.length - 1].text;
    const combinedPrompt = historyTranscript
      ? `Historique récent de la conversation :\n${historyTranscript}\n\nNouvelle demande de l’utilisateur :\n${latestUserText}`
      : latestUserText;

    const interactionInput:
      | string
      | Array<{ type: 'image'; mime_type: string; data: string } | { type: 'text'; text: string }> =
      imageAttachment
        ? [
            {
              type: 'image',
              mime_type: imageAttachment.mimeType,
              data: imageAttachment.data,
            },
            {
              type: 'text',
              text: imageAttachment.label
                ? `[Image jointe : ${imageAttachment.label}]\n\n${combinedPrompt}`
                : combinedPrompt,
            },
          ]
        : combinedPrompt;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const stream = await ai.interactions.create({
        model: 'gemini-helium',
        input: interactionInput,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        stream: true,
        store: false,
      });

      for await (const event of stream) {
        if (res.writableEnded) break;
        if (
          event.event_type === 'step.delta' &&
          event.delta &&
          event.delta.type === 'text' &&
          typeof event.delta.text === 'string' &&
          event.delta.text.length > 0
        ) {
          sendEvent({ type: 'delta', text: event.delta.text });
        }
      }

      sendEvent({ type: 'done' });
      res.end();
    } catch (err: unknown) {
      sendEvent({ type: 'error', error: formatApiError(err) });
      res.end();
    }
  });

  // 2. Generate a brand-new structured document from a user idea on the Home screen
  app.post('/api/studio/generate-doc', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const requestedCategory =
      typeof body.category === 'string' && ALLOWED_CATEGORIES.has(body.category)
        ? body.category
        : undefined;

    if (!prompt || prompt.length > 4000) {
      res.status(400).json({ error: 'Décrivez votre idée (entre 1 et 4000 caractères).' });
      return;
    }

    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: 'Clé API non configurée côté serveur. Vérifiez Settings > Secrets.',
      });
      return;
    }

    const categoryHint = requestedCategory
      ? `Catégorie choisie par l’utilisateur : "${requestedCategory}".`
      : 'Déduis la meilleure catégorie parmi rapport, ebook, cv, certificat, fiction ou devis.';

    const systemInstruction = [
      'Tu es un directeur éditorial et rédacteur expert de Plume Studio. Tu crées des documents complets, riches, publiables et immédiatement prêts à être imprimés ou vendus en français.',
      categoryHint,
      'Règles strictes par type de document :',
      '- certificat : orientation="landscape", theme="certificat", showBorder=true, showCover=false, 1 seule section solennelle contenant un titre officiel, des paragraphes cérémoniels précis, une citation/mention et un bloc "signature" avec double signataire et lieu/date.',
      '- cv : orientation="portrait", theme="moderne", showBorder=false, showCover=false, 4 à 5 sections claires (Profil, Expériences professionnelles, Compétences clés, Formation, Langues & Atouts) avec puces concrètes.',
      '- fiction (roman, conte, théâtre) : orientation="portrait", theme="livre", showBorder=false, showCover=true, 3 à 4 chapitres ou scènes bien écrits et vivants. Pour le théâtre, utilise des blocs type="dialogue" avec speaker et stageDirection.',
      '- ebook : orientation="portrait", theme="editorial", showBorder=false, showCover=true, 4 chapitres complets et actionnables avec sous-titres, paragraphes denses, listes à puces, encadrés citation et au moins 1 tableau récapitulatif.',
      '- rapport : orientation="portrait", theme="moderne", showBorder=true, showCover=true, 4 sections structurées (Introduction, Analyse / Développement, Tableau synthétique, Conclusion & Perspectives).',
      '- devis : orientation="portrait", theme="moderne", showBorder=true, showCover=false, 2 à 3 sections incluant un bloc "table" chiffré propre (Désignation, Qté, Prix unitaire, Total) avec totaux cohérents, conditions et un bloc "signature".',
      'Écris un contenu substantiel, naturel, sans texte de remplissage ni placeholders vagues.',
    ].join('\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `Crée le document complet suivant :\n\n${prompt}`,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: CREATIVE_DOC_JSON_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Réponse vide lors de la création du document.' });
        return;
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const document = attachIdsToDocument(parsed);
      const summaryNote =
        typeof parsed.summaryNote === 'string' && parsed.summaryNote.trim()
          ? parsed.summaryNote.trim()
          : `Document « ${document.title} » généré avec ${document.sections.length} section(s).`;

      res.json({ document, summaryNote });
    } catch (err: unknown) {
      res.status(500).json({ error: formatApiError(err) });
    }
  });

  // 3. Edit an existing creative document directly via natural language instruction
  app.post('/api/studio/edit-doc', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const instruction = typeof body.instruction === 'string' ? body.instruction.trim() : '';
    const currentDoc = body.document as Record<string, unknown> | undefined;

    if (!instruction || instruction.length > 4000 || !currentDoc || typeof currentDoc !== 'object') {
      res.status(400).json({ error: 'Instruction ou document actuel invalide.' });
      return;
    }

    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: 'Clé API non configurée côté serveur. Vérifiez Settings > Secrets.',
      });
      return;
    }

    // Preserve existing image blocks & coverImageUrl across edits (don't send huge base64 to LLM)
    const coverImageUrl =
      typeof currentDoc.coverImageUrl === 'string' ? currentDoc.coverImageUrl : undefined;
    const existingImages = new Map<string, { imageUrl: string; caption?: string }>();
    const rawSections = Array.isArray(currentDoc.sections) ? currentDoc.sections : [];
    const strippedDoc = {
      ...currentDoc,
      coverImageUrl: undefined,
      sections: rawSections.map((sec) => {
        const s = (sec ?? {}) as Record<string, unknown>;
        const title = typeof s.title === 'string' ? s.title : '';
        const blocks = Array.isArray(s.blocks) ? s.blocks : [];
        const cleanBlocks = [];
        for (const blk of blocks) {
          const b = (blk ?? {}) as Record<string, unknown>;
          if (b.type === 'image' && typeof b.imageUrl === 'string') {
            existingImages.set(title.toLowerCase(), {
              imageUrl: b.imageUrl,
              caption: typeof b.caption === 'string' ? b.caption : '',
            });
          } else {
            cleanBlocks.push(b);
          }
        }
        return { title, subtitle: s.subtitle, blocks: cleanBlocks };
      }),
    };

    const systemInstruction = [
      'Tu es l’éditeur en chef de Plume Studio. Applique précisément la modification demandée par l’utilisateur sur le document JSON fourni.',
      'Conserve toutes les sections et informations existantes que l’utilisateur n’a pas demandé de supprimer.',
      'Retourne le document complet mis à jour au format JSON strict, avec un champ summaryNote clair expliquant précisément ce qui a été modifié.',
    ].join('\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `DOCUMENT ACTUEL (JSON) :\n${JSON.stringify(strippedDoc).slice(0, 26000)}\n\nMODIFICATION DEMANDÉE :\n${instruction}`,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: CREATIVE_DOC_JSON_SCHEMA,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Réponse vide lors de la modification du document.' });
        return;
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const updatedDoc = attachIdsToDocument(parsed, existingImages, coverImageUrl);
      const summaryNote =
        typeof parsed.summaryNote === 'string' && parsed.summaryNote.trim()
          ? parsed.summaryNote.trim()
          : 'Document mis à jour dans l’aperçu à droite.';

      res.json({ document: updatedDoc, summaryNote });
    } catch (err: unknown) {
      res.status(500).json({ error: formatApiError(err) });
    }
  });

  // 3b. Create a new named version of any project (Creative document OR PDF report/document)
  app.post('/api/studio/create-version', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const instruction = typeof body.instruction === 'string' ? body.instruction.trim() : '';
    const requestedLabel = typeof body.versionLabel === 'string' ? body.versionLabel.trim() : '';
    const currentDoc =
      body.document && typeof body.document === 'object'
        ? (body.document as Record<string, unknown>)
        : null;
    const sourceTitle = typeof body.sourceTitle === 'string' ? body.sourceTitle.trim() : '';
    const sourceOutline = typeof body.sourceOutline === 'string' ? body.sourceOutline.trim() : '';
    const sourceExcerpt = typeof body.sourceExcerpt === 'string' ? body.sourceExcerpt.trim() : '';

    if (!instruction || instruction.length > 4000) {
      res.status(400).json({ error: 'Veuillez décrire les modifications souhaitées pour cette version.' });
      return;
    }

    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: 'Clé API non configurée côté serveur. Vérifiez Settings > Secrets.',
      });
      return;
    }

    let coverImageUrl: string | undefined;
    const existingImages = new Map<string, { imageUrl: string; caption?: string }>();
    let userPayload = '';

    if (currentDoc) {
      coverImageUrl =
        typeof currentDoc.coverImageUrl === 'string' ? currentDoc.coverImageUrl : undefined;
      const rawSections = Array.isArray(currentDoc.sections) ? currentDoc.sections : [];
      const strippedDoc = {
        ...currentDoc,
        coverImageUrl: undefined,
        sections: rawSections.map((sec) => {
          const s = (sec ?? {}) as Record<string, unknown>;
          const title = typeof s.title === 'string' ? s.title : '';
          const blocks = Array.isArray(s.blocks) ? s.blocks : [];
          const cleanBlocks = [];
          for (const blk of blocks) {
            const b = (blk ?? {}) as Record<string, unknown>;
            if (b.type === 'image' && typeof b.imageUrl === 'string') {
              existingImages.set(title.toLowerCase(), {
                imageUrl: b.imageUrl,
                caption: typeof b.caption === 'string' ? b.caption : '',
              });
            } else {
              cleanBlocks.push(b);
            }
          }
          return { title, subtitle: s.subtitle, blocks: cleanBlocks };
        }),
      };
      userPayload = `DOCUMENT DE BASE (JSON) :\n${JSON.stringify(strippedDoc).slice(0, 26000)}\n\nNOUVELLE VERSION DEMANDÉE${requestedLabel ? ` (Nom souhaité : ${requestedLabel})` : ''} :\n${instruction}`;
    } else {
      userPayload = [
        `DOCUMENT SOURCE : ${sourceTitle || 'Document existant'}`,
        sourceOutline ? `SOMMAIRE DU DOCUMENT SOURCE :\n${sourceOutline.slice(0, 5000)}` : '',
        sourceExcerpt ? `EXTRAIT DE LA PAGE COURANTE :\n${sourceExcerpt.slice(0, 8000)}` : '',
        `NOUVELLE VERSION DEMANDÉE${requestedLabel ? ` (Nom souhaité : ${requestedLabel})` : ''} :\n${instruction}`,
      ]
        .filter(Boolean)
        .join('\n\n');
    }

    const versionSchema = {
      ...CREATIVE_DOC_JSON_SCHEMA,
      properties: {
        ...CREATIVE_DOC_JSON_SCHEMA.properties,
        versionLabel: {
          type: 'string',
          description:
            'Nom court et clair pour l’onglet de cette version (ex: "Version condensée", "Version jury", "Version anglaise"), max 26 caractères.',
        },
      },
      required: [...CREATIVE_DOC_JSON_SCHEMA.required, 'versionLabel'],
    };

    const systemInstruction = [
      'Tu es l’éditeur en chef de Plume Studio. Tu crées une NOUVELLE VERSION complète, structurée, publiable et exportable en PDF et Word à partir du document source et des consignes de l’utilisateur.',
      'Applique fidèlement toutes les modifications demandées (format, longueur, ton, langue, ajout/suppression de parties, tableaux, encadrements, etc.).',
      'Fournis un nom court et parlant dans versionLabel (maximum 26 caractères) et un résumé précis dans summaryNote.',
      'Retourne strictement le JSON conforme au schéma.',
    ].join('\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: userPayload,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: versionSchema,
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'Réponse vide lors de la création de la nouvelle version.' });
        return;
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const newDoc = attachIdsToDocument(parsed, existingImages, coverImageUrl);
      const versionLabel =
        requestedLabel ||
        (typeof parsed.versionLabel === 'string' && parsed.versionLabel.trim()
          ? parsed.versionLabel.trim().slice(0, 28)
          : 'Nouvelle version');
      const summaryNote =
        typeof parsed.summaryNote === 'string' && parsed.summaryNote.trim()
          ? parsed.summaryNote.trim()
          : `Nouvelle version « ${versionLabel} » créée avec succès.`;

      res.json({ versionLabel, document: newDoc, summaryNote });
    } catch (err: unknown) {
      res.status(500).json({ error: formatApiError(err) });
    }
  });

  // 4. Generate crisp bespoke editorial SVG illustrations / covers / seals (free-tier compatible)
  app.post('/api/studio/generate-visual', async (req: Request, res: Response) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const aspectRatio =
      typeof body.aspectRatio === 'string' && ALLOWED_ASPECT_RATIOS.has(body.aspectRatio)
        ? body.aspectRatio
        : '16:9';
    const documentTitle =
      typeof body.documentTitle === 'string' ? body.documentTitle.trim().slice(0, 140) : '';

    if (!prompt || prompt.length > 1000) {
      res.status(400).json({ error: 'Décrivez le visuel à générer (1 à 1000 caractères).' });
      return;
    }

    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: 'Clé API non configurée côté serveur. Vérifiez Settings > Secrets.',
      });
      return;
    }

    const dims =
      aspectRatio === '3:4'
        ? { w: 600, h: 800 }
        : aspectRatio === '1:1'
          ? { w: 640, h: 640 }
          : { w: 880, h: 495 };

    const systemInstruction = [
      'Tu es un directeur artistique et illustrateur vectoriel d’édition (couvertures de livres/e-books, illustrations éditoriales, sceaux de certificats, schémas propres).',
      `Génère UNIQUEMENT un code SVG autonome et valide avec viewBox="0 0 ${dims.w} ${dims.h}" width="${dims.w}" height="${dims.h}" xmlns="http://www.w3.org/2000/svg".`,
      'Exigences artistiques :',
      '- Composition riche, harmonieuse et moderne : dégradés subtils (<linearGradient>/<radialGradient>), formes géométriques et organiques superposées, ombres douces, motifs fins, contrastes maîtrisés.',
      '- N’utilise JAMAIS d’images externes, de balises <script>, de <foreignObject>, ni de polices exotiques non disponibles (utilise uniquement Georgia, serif ou sans-serif si du texte minimal est demandé).',
      '- Retourne uniquement le bloc <svg>...</svg> sans aucun texte avant ou après.',
    ].join('\n');

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `Sujet du visuel : ${prompt}${documentTitle ? `\nContexte du document : ${documentTitle}` : ''}\nFormat : ${aspectRatio} (${dims.w}×${dims.h}).`,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      const rawOutput = interaction.output_text ?? '';
      const cleanSvg = sanitizeSvg(rawOutput);
      if (!cleanSvg) {
        res.status(502).json({ error: 'Impossible de générer le visuel. Reformulez la description.' });
        return;
      }

      const base64 = Buffer.from(cleanSvg, 'utf-8').toString('base64');
      res.json({
        dataUrl: `data:image/svg+xml;base64,${base64}`,
        aspectRatio,
        label: prompt.slice(0, 64),
      });
    } catch (err: unknown) {
      res.status(500).json({ error: formatApiError(err) });
    }
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
