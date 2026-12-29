import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  Maximize2,
  MessageSquare,
  MessageSquarePlus,
  Minimize2,
  Moon,
  PanelLeft,
  PenLine,
  RotateCw,
  Search,
  Sun,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  APPLIED_REVISIONS,
  DOCX_CORRECTED_EXPORT_FILENAME,
  DOCX_CORRECTED_URL,
  DOCX_SOUTENANCE_EXPORT_FILENAME,
  DOCX_SOUTENANCE_URL,
  PDF_EXPORT_FILENAME,
  PDF_ORIGINAL_URL,
  PDF_SOURCE_URL,
  PDF_SOUTENANCE_EXPORT_FILENAME,
  PDF_SOUTENANCE_URL,
  REPORT_SECTIONS,
  SOUTENANCE_REVISIONS,
  SOUTENANCE_SECTIONS,
  type DetectedIssue,
  type DocVersion,
  type ReportSection,
  type UserNote,
} from './data/reportData';
import type {
  CreativeDocument,
  ProjectCategory,
  ProjectVersion,
  StudioAsset,
  StudioProject,
  WorkspaceTheme,
} from './types/studio';
import {
  BUILTIN_BTS_PROJECT_ID,
  deleteBinaryBlob,
  estimateCreativePageCount,
  loadBinaryBlob,
  loadProjects,
  loadProjectsFromIdb,
  saveBinaryBlob,
  saveProjects,
} from './utils/studioStorage';
import {
  extractDocxToEditableDocument,
  extractPdfToEditableDocument,
  renderPdfFirstPageThumbnail,
} from './utils/documentImporter';
import { applyFormatToRange, resolveBlockRuns } from './utils/richTextRuns';
import { buildCurrentPdfBytes, triggerPdfDownload } from './utils/pdfPatchEngine';
import { PdfPageCanvas } from './components/PdfPageCanvas';
import { NavigationSidebar, type SidebarTab } from './components/NavigationSidebar';
import { ReviewPanel } from './components/ReviewPanel';
import {
  AssistantPanel,
  type PendingDocumentSelection,
  type PendingImageAttachment,
  type PendingVersionRequest,
} from './components/AssistantPanel';
import {
  DocumentSelectionPopover,
  type DocumentSelectionPayload,
  type QuickFormatTarget,
} from './components/DocumentSelectionPopover';
import { HomeScreen } from './components/HomeScreen';
import { CreativeDocumentWorkspace } from './components/CreativeDocumentWorkspace';
import { PdfFileIcon, WordFileIcon } from './components/FileFormatIcons';
import { VersionCreatePopover } from './components/VersionCreatePopover';
import type { StudioTemplate } from './data/studioTemplates';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const NOTES_STORAGE_KEY = 'atelier-rapport-bts-notes-v1';
const WORKSPACE_THEME_STORAGE_KEY = 'plume-studio-workspace-theme-v1';

type ViewMode = 'single' | 'continuous';
type MobileStudioPane = 'assistant' | 'preview';
type ExpandStage = 0 | 1 | 2;

function loadSavedWorkspaceTheme(): WorkspaceTheme {
  try {
    const raw = localStorage.getItem(WORKSPACE_THEME_STORAGE_KEY);
    return raw === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
}

function loadSavedNotes(): UserNote[] {
  try {
    const raw = localStorage.getItem(NOTES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  // Multi-project Home Hub + Studio router state
  const [projects, setProjects] = useState<StudioProject[]>(() => loadProjects());
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [creatingProject, setCreatingProject] = useState(false);
  const [importingFile, setImportingFile] = useState(false);
  const [convertingPdfToEditable, setConvertingPdfToEditable] = useState(false);
  const [creationError, setCreationError] = useState<string | null>(null);
  const [activeCreativeSectionIdx, setActiveCreativeSectionIdx] = useState(0);

  // Split-screen studio layout state
  const [assistantWidth, setAssistantWidth] = useState(375);
  const [assistantOpen, setAssistantOpen] = useState(true);
  const [expandStage, setExpandStage] = useState<ExpandStage>(0);
  const [workspaceTheme, setWorkspaceTheme] = useState<WorkspaceTheme>(() =>
    loadSavedWorkspaceTheme()
  );
  const [mobilePane, setMobilePane] = useState<MobileStudioPane>('preview');
  const [pendingVersionRequest, setPendingVersionRequest] =
    useState<PendingVersionRequest | null>(null);
  const [pendingSelection, setPendingSelection] = useState<PendingDocumentSelection | null>(null);
  const [versionCreating, setVersionCreating] = useState(false);
  const isResizingRef = useRef(false);
  const pdfUploadInputRef = useRef<HTMLInputElement | null>(null);
  const documentStageRef = useRef<HTMLDivElement | null>(null);

  // PDF viewer state (for built-in BTS report & imported PDFs)
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [totalPages, setTotalPages] = useState(40);
  const [loading, setLoading] = useState(false);
  const [downloadingWord, setDownloadingWord] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [scale, setScale] = useState(1.0);
  const [viewMode, setViewMode] = useState<ViewMode>('single');
  const [docVersion, setDocVersion] = useState<DocVersion>('soutenance');
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('sommaire');

  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notesDrawerOpen, setNotesDrawerOpen] = useState(false);

  const [notes, setNotes] = useState<UserNote[]>(() => loadSavedNotes());

  // Full-text PDF search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchMatches, setSearchMatches] = useState<number[]>([]);
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const pageTextCacheRef = useRef<Map<number, string>>(new Map());
  const rawPageTextCacheRef = useRef<Map<number, string>>(new Map());

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const pageElementsRef = useRef<Map<number, HTMLDivElement>>(new Map());
  const basePageWidthRef = useRef<number>(595);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId]
  );

  const isBuiltinReport = activeProject?.mode === 'pdf-builtin';
  const isPdfProject =
    activeProject?.mode === 'pdf-builtin' || activeProject?.mode === 'pdf-imported';

  const activeCustomVersion = useMemo(() => {
    if (!activeProject?.activeCustomVersionId || !activeProject.customVersions) return null;
    return (
      activeProject.customVersions.find((v) => v.id === activeProject.activeCustomVersionId) ??
      null
    );
  }, [activeProject]);

  const activeEditableDocument: CreativeDocument | undefined =
    activeCustomVersion?.document ?? activeProject?.document;

  const isShowingCreativeView = Boolean(
    activeEditableDocument && (activeProject?.mode === 'creative' || activeCustomVersion)
  );

  const isLight = workspaceTheme === 'light';
  const isAssistantVisible = assistantOpen && expandStage < 2;
  const hideInternalNavigation = expandStage >= 1;

  // Per-document Undo / Redo history stack (supports manual edits + AI edits + version edits)
  const activeHistoryKey = activeProjectId
    ? `${activeProjectId}::${activeProject?.activeCustomVersionId ?? 'base'}`
    : '';
  const historyMapRef = useRef<
    Map<
      string,
      { past: CreativeDocument[]; future: CreativeDocument[]; lastTypedAt: number }
    >
  >(new Map());
  const [, setHistoryTick] = useState(0);
  const activeHistoryEntry = activeHistoryKey
    ? historyMapRef.current.get(activeHistoryKey)
    : undefined;
  const canUndoCreative = Boolean(activeHistoryEntry && activeHistoryEntry.past.length > 0);
  const canRedoCreative = Boolean(activeHistoryEntry && activeHistoryEntry.future.length > 0);

  // Hydrate full projects snapshot from IndexedDB on boot (recovers heavy imported files if localStorage hit quota)
  const idbHydratedRef = useRef(false);
  useEffect(() => {
    let active = true;
    loadProjectsFromIdb().then((idbProjects) => {
      if (!active) return;
      idbHydratedRef.current = true;
      if (idbProjects && idbProjects.length > 0) {
        setProjects((current) => {
          if (idbProjects.length > current.length) return idbProjects;
          const idbMap = new Map(idbProjects.map((p) => [p.id, p]));
          let changed = false;
          const merged = current.map((proj) => {
            const fromIdb = idbMap.get(proj.id);
            if (!fromIdb) return proj;
            const needsThumb = !proj.thumbnailDataUrl && Boolean(fromIdb.thumbnailDataUrl);
            const needsAssets = (fromIdb.assets?.length ?? 0) > (proj.assets?.length ?? 0);
            const needsVersions =
              (fromIdb.customVersions?.length ?? 0) > (proj.customVersions?.length ?? 0);
            if (needsThumb || needsAssets || needsVersions) {
              changed = true;
              return {
                ...proj,
                thumbnailDataUrl: proj.thumbnailDataUrl || fromIdb.thumbnailDataUrl,
                assets: needsAssets ? fromIdb.assets : proj.assets,
                customVersions: needsVersions ? fromIdb.customVersions : proj.customVersions,
              };
            }
            return proj;
          });
          return changed ? merged : current;
        });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist projects list locally (localStorage + IndexedDB backup)
  useEffect(() => {
    saveProjects(projects);
  }, [projects]);

  // Persist in-project Light/Dark preference
  useEffect(() => {
    try {
      localStorage.setItem(WORKSPACE_THEME_STORAGE_KEY, workspaceTheme);
    } catch {
      // Ignore storage quota errors
    }
  }, [workspaceTheme]);

  // Persist notes locally
  useEffect(() => {
    try {
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
    } catch {
      // Ignore storage quota errors
    }
  }, [notes]);

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  // Resizable divider mouse handlers
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!isResizingRef.current) return;
      const clamped = Math.max(290, Math.min(540, e.clientX));
      setAssistantWidth(clamped);
    };
    const onMouseUp = () => {
      if (isResizingRef.current) {
        isResizingRef.current = false;
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
      }
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  const startResize = () => {
    isResizingRef.current = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  };

  // --- Project Lifecycle Actions (Home Hub <-> Studio) ---

  const handleOpenProject = (projectId: string) => {
    setActiveProjectId(projectId);
    setCurrentPage(1);
    setActiveCreativeSectionIdx(0);
    setNotesDrawerOpen(false);
    setExpandStage(0);
    setAssistantOpen(true);
    setMobilePane('preview');
  };

  const handleCreateFromPrompt = async (
    prompt: string,
    category?: Exclude<ProjectCategory, 'pdf'>
  ) => {
    setCreatingProject(true);
    setCreationError(null);
    try {
      const res = await fetch('/api/studio/generate-doc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt, category }),
      });
      const data = (await res.json()) as {
        document?: CreativeDocument;
        summaryNote?: string;
        error?: string;
      };
      if (!res.ok || !data.document) {
        setCreationError(data.error || 'Impossible de créer le document.');
        return;
      }

      const now = new Date().toISOString();
      const newProject: StudioProject = {
        id: `proj-${Date.now()}`,
        title: data.document.title,
        subtitle: data.document.subtitle || prompt.slice(0, 90),
        category: data.document.category,
        mode: 'creative',
        pageCount: 1,
        createdAt: now,
        updatedAt: now,
        document: data.document,
        assets: [],
      };
      newProject.pageCount = estimateCreativePageCount(newProject);

      setProjects((prev) => [prev[0], newProject, ...prev.slice(1)]);
      setActiveProjectId(newProject.id);
      setActiveCreativeSectionIdx(0);
      setExpandStage(0);
      setAssistantOpen(true);
      setMobilePane('preview');
    } catch {
      setCreationError('Impossible de contacter le serveur de création. Réessayez.');
    } finally {
      setCreatingProject(false);
    }
  };

  const handleCreateFromTemplate = (template: StudioTemplate) => {
    const now = new Date().toISOString();
    const doc = template.createDocument();
    const newProject: StudioProject = {
      id: `proj-tpl-${Date.now()}`,
      title: doc.title,
      subtitle: doc.subtitle || template.summary,
      category: doc.category,
      mode: 'creative',
      pageCount: 1,
      createdAt: now,
      updatedAt: now,
      document: doc,
      assets: [],
    };
    newProject.pageCount = estimateCreativePageCount(newProject);
    setProjects((prev) => [prev[0], newProject, ...prev.slice(1)]);
    setActiveProjectId(newProject.id);
    setActiveCreativeSectionIdx(0);
    setNotesDrawerOpen(false);
    setExpandStage(0);
    setAssistantOpen(true);
    setMobilePane('preview');
  };

  const handleImportPdfFile = async (file: File) => {
    const lower = file.name.toLowerCase();
    const isPdf = file.type === 'application/pdf' || lower.endsWith('.pdf');
    const isDocx =
      file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      lower.endsWith('.docx');

    if (!isPdf && !isDocx) {
      setCreationError('Veuillez sélectionner un fichier PDF (.pdf) ou Word (.docx).');
      return;
    }

    setImportingFile(true);
    setCreationError(null);
    setError(null);

    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const now = new Date().toISOString();

      if (isPdf) {
        const probeTask = pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
        const probeDoc = await probeTask.promise;
        const numPages = probeDoc.numPages;

        // Extract lightweight editable document + Page-1 thumbnail so user can edit immediately & see preview in Mes créations
        const [thumbnailDataUrl, extractedDoc] = await Promise.all([
          renderPdfFirstPageThumbnail(probeDoc),
          extractPdfToEditableDocument(probeDoc, file.name),
        ]);
        probeTask.destroy().catch(() => {});

        const id = `pdf-${Date.now()}`;
        await saveBinaryBlob(`pdf-${id}`, bytes);

        const editableVersion: ProjectVersion = {
          id: `ver-edit-${Date.now()}`,
          label: 'Version modifiable',
          description: 'Version légère modifiable extraite du PDF importé',
          createdAt: now,
          document: extractedDoc,
        };

        const cleanName = file.name.replace(/\.pdf$/i, '');
        const importedProject: StudioProject = {
          id,
          title: cleanName,
          subtitle: `${file.name} · Modifiable + Original conservé`,
          category: 'pdf',
          mode: 'pdf-imported',
          sourceFormat: 'pdf',
          fileName: file.name,
          thumbnailDataUrl,
          pageCount: numPages,
          createdAt: now,
          updatedAt: now,
          customVersions: [editableVersion],
          activeCustomVersionId: editableVersion.id,
        };

        setProjects((prev) => [prev[0], importedProject, ...prev.slice(1)]);
        setActiveProjectId(id);
        setCurrentPage(1);
        setActiveCreativeSectionIdx(0);
        setNotesDrawerOpen(false);
        setExpandStage(0);
        setAssistantOpen(true);
        setMobilePane('preview');
      } else {
        // Word (.docx) import: preserve original binary + Original snapshot, open directly in Version modifiable
        const parsedDoc = await extractDocxToEditableDocument(bytes, file.name);
        const id = `docx-${Date.now()}`;
        await saveBinaryBlob(`docx-${id}`, bytes);

        const editableVersion: ProjectVersion = {
          id: `ver-edit-${Date.now()}`,
          label: 'Version modifiable',
          description: 'Version modifiable issue du document Word importé',
          createdAt: now,
          document: structuredClone(parsedDoc),
        };

        const importedProject: StudioProject = {
          id,
          title: parsedDoc.title || file.name.replace(/\.docx$/i, ''),
          subtitle: `${file.name} · Modifiable + Original conservé`,
          category: parsedDoc.category,
          mode: 'creative',
          sourceFormat: 'docx',
          fileName: file.name,
          pageCount: Math.max(1, parsedDoc.sections.length),
          createdAt: now,
          updatedAt: now,
          document: parsedDoc,
          assets: [],
          customVersions: [editableVersion],
          activeCustomVersionId: editableVersion.id,
        };

        setProjects((prev) => [prev[0], importedProject, ...prev.slice(1)]);
        setActiveProjectId(id);
        setActiveCreativeSectionIdx(0);
        setNotesDrawerOpen(false);
        setExpandStage(0);
        setAssistantOpen(true);
        setMobilePane('preview');
      }
    } catch {
      const msg = isDocx
        ? 'Impossible de lire ce fichier Word (.docx). Vérifiez que le fichier n’est pas corrompu.'
        : 'Impossible de lire ce fichier PDF. Vérifiez qu’il n’est pas protégé par mot de passe.';
      setCreationError(msg);
      if (activeProjectId) setError(msg);
    } finally {
      setImportingFile(false);
    }
  };

  const handleDeleteProject = (projectId: string) => {
    if (projectId === BUILTIN_BTS_PROJECT_ID) return;
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
    deleteBinaryBlob(`pdf-${projectId}`).catch(() => {});
    deleteBinaryBlob(`docx-${projectId}`).catch(() => {});
    if (activeProjectId === projectId) {
      setActiveProjectId(null);
    }
  };

  const handleDuplicateProject = (projectId: string) => {
    const source = projects.find((p) => p.id === projectId);
    if (!source || source.mode !== 'creative' || !source.document) return;
    const now = new Date().toISOString();
    const copy: StudioProject = {
      ...source,
      id: `proj-${Date.now()}`,
      title: `${source.title} (copie)`,
      createdAt: now,
      updatedAt: now,
      pinned: false,
      document: structuredClone(source.document),
      assets: source.assets ? [...source.assets] : [],
    };
    setProjects((prev) => [prev[0], copy, ...prev.slice(1)]);
  };

  const applyCreativeDocumentDirect = useCallback(
    (nextDoc: CreativeDocument) => {
      if (!activeProjectId) return;
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== activeProjectId) return p;
          if (p.activeCustomVersionId && p.customVersions?.length) {
            const nextVersions = p.customVersions.map((v) =>
              v.id === p.activeCustomVersionId ? { ...v, document: nextDoc } : v
            );
            return {
              ...p,
              customVersions: nextVersions,
              updatedAt: new Date().toISOString(),
            };
          }
          const updated: StudioProject = {
            ...p,
            title: nextDoc.title || p.title,
            subtitle: nextDoc.subtitle || p.subtitle,
            category: nextDoc.category,
            updatedAt: new Date().toISOString(),
            document: nextDoc,
          };
          updated.pageCount = estimateCreativePageCount(updated);
          return updated;
        })
      );
    },
    [activeProjectId]
  );

  const updateActiveCreativeDocument = useCallback(
    (nextDoc: CreativeDocument, coalesceTyping = false) => {
      if (!activeProjectId) return;
      if (activeHistoryKey && activeEditableDocument) {
        let entry = historyMapRef.current.get(activeHistoryKey);
        if (!entry) {
          entry = { past: [], future: [], lastTypedAt: 0 };
          historyMapRef.current.set(activeHistoryKey, entry);
        }
        const now = Date.now();
        const shouldCoalesce =
          coalesceTyping && entry.past.length > 0 && now - entry.lastTypedAt < 650;
        if (!shouldCoalesce) {
          entry.past = [...entry.past.slice(-39), structuredClone(activeEditableDocument)];
        }
        entry.future = [];
        entry.lastTypedAt = coalesceTyping ? now : 0;
        setHistoryTick((t) => t + 1);
      }
      applyCreativeDocumentDirect(nextDoc);
    },
    [activeProjectId, activeHistoryKey, activeEditableDocument, applyCreativeDocumentDirect]
  );

  const handleUndoCreative = useCallback(() => {
    if (!activeHistoryKey || !activeEditableDocument) return;
    const entry = historyMapRef.current.get(activeHistoryKey);
    if (!entry || entry.past.length === 0) return;
    const previousDoc = entry.past[entry.past.length - 1];
    entry.past = entry.past.slice(0, -1);
    entry.future = [...entry.future.slice(-39), structuredClone(activeEditableDocument)];
    entry.lastTypedAt = 0;
    setHistoryTick((t) => t + 1);
    applyCreativeDocumentDirect(previousDoc);
  }, [activeHistoryKey, activeEditableDocument, applyCreativeDocumentDirect]);

  const handleRedoCreative = useCallback(() => {
    if (!activeHistoryKey || !activeEditableDocument) return;
    const entry = historyMapRef.current.get(activeHistoryKey);
    if (!entry || entry.future.length === 0) return;
    const nextDoc = entry.future[entry.future.length - 1];
    entry.future = entry.future.slice(0, -1);
    entry.past = [...entry.past.slice(-39), structuredClone(activeEditableDocument)];
    entry.lastTypedAt = 0;
    setHistoryTick((t) => t + 1);
    applyCreativeDocumentDirect(nextDoc);
  }, [activeHistoryKey, activeEditableDocument, applyCreativeDocumentDirect]);

  // Global Ctrl+Z / Ctrl+Y (Cmd+Z / Cmd+Shift+Z) shortcuts inside Creative/Version Editor
  useEffect(() => {
    if (!isShowingCreativeView) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const target = e.target as HTMLElement | null;
      // Preserve native browser undo inside the Assistant chat composer or popovers
      if (target?.closest('[data-assistant-panel="true"]')) return;
      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        if (canUndoCreative) {
          e.preventDefault();
          handleUndoCreative();
        }
      } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
        if (canRedoCreative) {
          e.preventDefault();
          handleRedoCreative();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isShowingCreativeView, canUndoCreative, canRedoCreative, handleUndoCreative, handleRedoCreative]);

  const handleSelectCustomVersion = useCallback(
    (versionId: string | null) => {
      if (!activeProjectId) return;
      setProjects((prev) =>
        prev.map((p) =>
          p.id === activeProjectId ? { ...p, activeCustomVersionId: versionId } : p
        )
      );
      setActiveCreativeSectionIdx(0);
    },
    [activeProjectId]
  );

  const handleDeleteCustomVersion = useCallback(
    (versionId: string) => {
      if (!activeProjectId) return;
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== activeProjectId) return p;
          const remaining = (p.customVersions ?? []).filter((v) => v.id !== versionId);
          return {
            ...p,
            customVersions: remaining,
            activeCustomVersionId:
              p.activeCustomVersionId === versionId ? null : p.activeCustomVersionId,
            updatedAt: new Date().toISOString(),
          };
        })
      );
    },
    [activeProjectId]
  );

  const handleVersionCreated = useCallback(
    (newVersion: ProjectVersion) => {
      if (!activeProjectId) return;
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== activeProjectId) return p;
          return {
            ...p,
            customVersions: [...(p.customVersions ?? []), newVersion],
            activeCustomVersionId: newVersion.id,
            updatedAt: new Date().toISOString(),
          };
        })
      );
      setActiveCreativeSectionIdx(0);
      setNotesDrawerOpen(false);
    },
    [activeProjectId]
  );

  const handleRequestNewVersionFromPopover = useCallback(
    (instruction: string, label?: string) => {
      // Ensure Assistant pane is visible so the user sees the request appear live in the chat
      if (!assistantOpen) setAssistantOpen(true);
      if (expandStage === 2) setExpandStage(1);
      setPendingVersionRequest({
        id: Date.now(),
        instruction,
        label,
      });
    },
    [assistantOpen, expandStage]
  );

  const handleSendDocumentSelection = useCallback(
    (payload: DocumentSelectionPayload) => {
      if (!assistantOpen) setAssistantOpen(true);
      if (expandStage === 2) setExpandStage(1);
      setMobilePane('assistant');
      setPendingSelection({
        id: Date.now(),
        text: payload.text,
        pageNumber: payload.pageNumber,
        sectionTitle: payload.sectionTitle,
        immediateAction: payload.immediateAction,
      });
    },
    [assistantOpen, expandStage]
  );

  const handleQuickFormatFromPopover = useCallback(
    (target: QuickFormatTarget) => {
      if (!activeEditableDocument) return;
      const sec = activeEditableDocument.sections[target.sectionIndex];
      const blk = sec?.blocks[target.blockIndex];
      if (!blk) return;
      const currentRuns = resolveBlockRuns(blk.text, blk.runs);
      const nextRuns = applyFormatToRange(currentRuns, target.start, target.end, target.patch);
      const nextSections = activeEditableDocument.sections.map((s, sIdx) =>
        sIdx === target.sectionIndex
          ? {
              ...s,
              blocks: s.blocks.map((b, bIdx) =>
                bIdx === target.blockIndex
                  ? { ...b, text: nextRuns.map((r) => r.text).join(''), runs: nextRuns }
                  : b
              ),
            }
          : s
      );
      updateActiveCreativeDocument(
        {
          ...activeEditableDocument,
          sections: nextSections,
        },
        false
      );
    },
    [activeEditableDocument, updateActiveCreativeDocument]
  );

  const handleConvertCurrentPdfToEditable = useCallback(async () => {
    if (!activeProject || !pdfDoc || convertingPdfToEditable) return;

    // If an editable version already exists on this project, switch to it directly
    const existingEditable = activeProject.customVersions?.find(
      (v) => v.label.toLowerCase() === 'version modifiable'
    );
    if (existingEditable) {
      handleSelectCustomVersion(existingEditable.id);
      return;
    }

    setConvertingPdfToEditable(true);
    try {
      const extractedDoc = await extractPdfToEditableDocument(
        pdfDoc,
        activeProject.fileName || `${activeProject.title}.pdf`
      );
      const newVersion: ProjectVersion = {
        id: `ver-edit-${Date.now()}`,
        label: 'Version modifiable',
        description: 'Version légère modifiable extraite du PDF',
        createdAt: new Date().toISOString(),
        document: extractedDoc,
      };
      handleVersionCreated(newVersion);
    } catch {
      setError('Impossible de convertir ce PDF en version modifiable.');
    } finally {
      setConvertingPdfToEditable(false);
    }
  }, [
    activeProject,
    pdfDoc,
    convertingPdfToEditable,
    handleSelectCustomVersion,
    handleVersionCreated,
  ]);

  const handleCycleExpandStage = useCallback(() => {
    setExpandStage((prev) => {
      const next: ExpandStage = prev === 0 ? 1 : prev === 1 ? 2 : 0;
      if (next === 0) {
        setAssistantOpen(true);
      }
      return next;
    });
  }, []);

  const handleToggleTopFullscreen = useCallback(() => {
    if (isAssistantVisible) {
      setAssistantOpen(false);
      setExpandStage(2);
    } else {
      setAssistantOpen(true);
      setExpandStage(0);
    }
  }, [isAssistantVisible]);

  const handleAddAssetToActiveProject = useCallback(
    (asset: StudioAsset) => {
      if (!activeProjectId) return;
      setProjects((prev) =>
        prev.map((p) =>
          p.id === activeProjectId
            ? { ...p, assets: [asset, ...(p.assets ?? [])], updatedAt: new Date().toISOString() }
            : p
        )
      );
    },
    [activeProjectId]
  );

  const handleApplyAssetToCover = useCallback(
    (dataUrl: string) => {
      if (!activeEditableDocument) return;
      updateActiveCreativeDocument({
        ...activeEditableDocument,
        showCover: activeEditableDocument.category === 'certificat' ? false : true,
        coverImageUrl: dataUrl,
      });
    },
    [activeEditableDocument, updateActiveCreativeDocument]
  );

  const handleInsertAssetInSection = useCallback(
    (sectionIdx: number, dataUrl: string, caption: string) => {
      if (!activeEditableDocument) return;
      const targetIdx = Math.max(
        0,
        Math.min(sectionIdx, activeEditableDocument.sections.length - 1)
      );
      const nextSections = activeEditableDocument.sections.map((sec, idx) =>
        idx === targetIdx
          ? {
              ...sec,
              blocks: [
                ...sec.blocks,
                {
                  id: `blk-img-${Date.now()}`,
                  type: 'image' as const,
                  imageUrl: dataUrl,
                  caption,
                },
              ],
            }
          : sec
      );
      updateActiveCreativeDocument({
        ...activeEditableDocument,
        sections: nextSections,
      });
    },
    [activeEditableDocument, updateActiveCreativeDocument]
  );

  // --- PDF Loading Engine (when viewing built-in BTS report or imported PDF) ---

  const loadingTaskRef = useRef<pdfjsLib.PDFDocumentLoadingTask | null>(null);
  const loadRequestIdRef = useRef(0);

  const loadPdfDocument = useCallback(async () => {
    if (!activeProject || !isPdfProject) return;
    const requestId = ++loadRequestIdRef.current;

    setLoading(true);
    setError(null);
    setPdfDoc(null);
    setSearchMatches([]);
    setActiveMatchIdx(0);
    pageTextCacheRef.current.clear();
    rawPageTextCacheRef.current.clear();

    const prevTask = loadingTaskRef.current;
    loadingTaskRef.current = null;
    if (prevTask) {
      queueMicrotask(() => {
        prevTask.destroy().catch(() => {});
      });
    }

    try {
      let bytes: Uint8Array;
      if (activeProject.mode === 'pdf-imported') {
        const stored = await loadBinaryBlob<Uint8Array>(`pdf-${activeProject.id}`);
        if (!stored) {
          throw new Error('Fichier PDF local introuvable. Réimportez le document.');
        }
        bytes = stored;
      } else {
        const targetUrl =
          docVersion === 'soutenance'
            ? PDF_SOUTENANCE_URL
            : docVersion === 'corrected'
              ? PDF_SOURCE_URL
              : PDF_ORIGINAL_URL;
        bytes = await buildCurrentPdfBytes(targetUrl);
      }

      if (requestId !== loadRequestIdRef.current) return;
      setPdfBytes(bytes);

      const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(bytes) });
      loadingTaskRef.current = loadingTask;
      const loadedDoc = await loadingTask.promise;

      if (requestId !== loadRequestIdRef.current) {
        loadingTask.destroy().catch(() => {});
        return;
      }

      setPdfDoc(loadedDoc);
      setTotalPages(loadedDoc.numPages);
      setCurrentPage((prev) => Math.max(1, Math.min(prev, loadedDoc.numPages)));
      setLoading(false);
    } catch (err: unknown) {
      if (requestId !== loadRequestIdRef.current) return;
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('Transport destroyed') || msg.includes('Worker was destroyed')) return;
      setError(err instanceof Error ? err.message : 'Erreur lors du chargement du PDF.');
      setLoading(false);
    }
  }, [activeProject, isPdfProject, docVersion]);

  useEffect(() => {
    if (isPdfProject) {
      loadPdfDocument();
    }
    return () => {
      loadRequestIdRef.current += 1;
      const task = loadingTaskRef.current;
      loadingTaskRef.current = null;
      if (task) {
        queueMicrotask(() => {
          task.destroy().catch(() => {});
        });
      }
    };
  }, [isPdfProject, loadPdfDocument]);

  const goToPage = useCallback(
    (targetPage: number) => {
      if (isShowingCreativeView && activeEditableDocument) {
        const idx = Math.max(
          0,
          Math.min(activeEditableDocument.sections.length - 1, targetPage - 1)
        );
        setActiveCreativeSectionIdx(idx);
        return;
      }
      const clamped = Math.max(1, Math.min(totalPages, targetPage));
      setCurrentPage(clamped);

      if (viewMode === 'continuous') {
        const el = pageElementsRef.current.get(clamped);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (viewportRef.current) {
        viewportRef.current.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [isShowingCreativeView, activeEditableDocument, totalPages, viewMode]
  );

  const handleFitWidth = useCallback(() => {
    const container = viewportRef.current;
    if (!container) return;
    const availableWidth = Math.max(300, container.clientWidth - 56);
    const idealScale = Math.min(1.65, Math.max(0.55, availableWidth / basePageWidthRef.current));
    setScale(Number(idealScale.toFixed(2)));
  }, []);

  useEffect(() => {
    if (isPdfProject && !isShowingCreativeView && !loading && pdfDoc) {
      const timer = window.setTimeout(() => {
        const container = viewportRef.current;
        if (container) {
          const availableWidth = container.clientWidth - 56;
          if (availableWidth > 280) {
            const maxCap = expandStage === 2 ? 1.55 : expandStage === 1 ? 1.38 : 1.18;
            const initial = Math.min(maxCap, Math.max(0.62, availableWidth / basePageWidthRef.current));
            setScale(Number(initial.toFixed(2)));
          }
        }
      }, 70);
      return () => window.clearTimeout(timer);
    }
  }, [isPdfProject, isShowingCreativeView, loading, pdfDoc, assistantOpen, expandStage]);

  useEffect(() => {
    if (!isPdfProject || isShowingCreativeView) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        if (viewMode === 'single') {
          e.preventDefault();
          goToPage(currentPage + 1);
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        if (viewMode === 'single') {
          e.preventDefault();
          goToPage(currentPage - 1);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isPdfProject, isShowingCreativeView, currentPage, goToPage, viewMode]);

  // Extract context text for the AI assistant (handles both Creative/Custom Version & PDF modes)
  const getCurrentPageText = useCallback(async (): Promise<string> => {
    if (isShowingCreativeView && activeEditableDocument) {
      const doc = activeEditableDocument;
      const idx = Math.max(0, Math.min(activeCreativeSectionIdx, doc.sections.length - 1));
      const sec = doc.sections[idx];
      if (!sec) return `${doc.title}\n${doc.subtitle}`;
      const lines = [sec.title];
      for (const b of sec.blocks) {
        if (b.text) lines.push(b.speaker ? `${b.speaker}: ${b.text}` : b.text);
        if (b.items) lines.push(b.items.map((i) => `- ${i}`).join('\n'));
        if (b.table) {
          lines.push(b.table.headers.join(' | '));
          b.table.rows.forEach((r) => lines.push(r.join(' | ')));
        }
      }
      return lines.join('\n');
    }

    if (!pdfDoc) return '';
    const pageNum = Math.min(currentPage, pdfDoc.numPages);
    const cached = rawPageTextCacheRef.current.get(pageNum);
    if (cached !== undefined) return cached;

    try {
      const page = await pdfDoc.getPage(pageNum);
      const content = await page.getTextContent();
      const raw = content.items
        .map((item) => ('str' in item ? item.str : ''))
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();
      rawPageTextCacheRef.current.set(pageNum, raw);
      return raw;
    } catch {
      return '';
    }
  }, [isShowingCreativeView, activeEditableDocument, activeCreativeSectionIdx, pdfDoc, currentPage]);

  const captureCurrentPageImage = useCallback(async (): Promise<PendingImageAttachment | null> => {
    if (!pdfDoc) return null;
    const pageNum = Math.min(currentPage, pdfDoc.numPages);
    try {
      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1.4 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
      const commaIdx = dataUrl.indexOf(',');
      if (commaIdx === -1) return null;

      return {
        mimeType: 'image/jpeg',
        data: dataUrl.slice(commaIdx + 1),
        previewUrl: dataUrl,
        label: `Capture Page ${pageNum}`,
      };
    } catch {
      return null;
    }
  }, [pdfDoc, currentPage]);

  const runSearch = useCallback(
    async (query: string) => {
      const normalized = query.trim().toLowerCase();
      if (!normalized || !pdfDoc) {
        setSearchMatches([]);
        setActiveMatchIdx(0);
        return;
      }

      setSearching(true);
      const found: number[] = [];

      try {
        for (let p = 1; p <= pdfDoc.numPages; p++) {
          if (pdfDoc.loadingTask.destroyed) return;
          let text = pageTextCacheRef.current.get(p);
          if (text === undefined) {
            const page = await pdfDoc.getPage(p);
            if (pdfDoc.loadingTask.destroyed) return;
            const content = await page.getTextContent();
            text = content.items
              .map((item) => ('str' in item ? item.str : ''))
              .join(' ')
              .toLowerCase();
            pageTextCacheRef.current.set(p, text);
          }
          if (text.includes(normalized)) found.push(p);
        }

        if (pdfDoc.loadingTask.destroyed) return;
        setSearchMatches(found);
        setActiveMatchIdx(0);
        if (found.length > 0) goToPage(found[0]);
      } finally {
        setSearching(false);
      }
    },
    [pdfDoc, goToPage]
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch(searchQuery);
  };

  const stepSearchMatch = (delta: number) => {
    if (searchMatches.length === 0) return;
    const nextIdx = (activeMatchIdx + delta + searchMatches.length) % searchMatches.length;
    setActiveMatchIdx(nextIdx);
    goToPage(searchMatches[nextIdx]);
  };

  const handlePageInputSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(pageInput, 10);
    if (!Number.isNaN(parsed)) goToPage(parsed);
    else setPageInput(String(currentPage));
  };

  const handleAddNote = useCallback((page: number, text: string) => {
    setNotes((prev) => [
      {
        id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        pdfPage: page,
        text,
        createdAt: new Date().toISOString(),
        resolved: false,
      },
      ...prev,
    ]);
  }, []);

  const handleToggleResolveNote = useCallback((id: string) => {
    setNotes((prev) =>
      prev.map((note) => (note.id === id ? { ...note, resolved: !note.resolved } : note))
    );
  }, []);

  const handleDeleteNote = useCallback((id: string) => {
    setNotes((prev) => prev.filter((note) => note.id !== id));
  }, []);

  const handleQueueIssueAsNote = useCallback(
    (issue: DetectedIssue) => {
      const text = `${issue.excerpt} — ${issue.detail}`;
      setNotes((prev) => {
        if (prev.some((n) => n.pdfPage === issue.pdfPage && n.text === text)) return prev;
        return [
          {
            id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            pdfPage: issue.pdfPage,
            text,
            createdAt: new Date().toISOString(),
            resolved: false,
          },
          ...prev,
        ];
      });
      goToPage(issue.pdfPage);
    },
    [goToPage]
  );

  const handleDownloadPdf = () => {
    if (!pdfBytes || !activeProject) return;
    const filename =
      activeProject.mode === 'pdf-imported'
        ? activeProject.fileName || `${activeProject.title}.pdf`
        : docVersion === 'soutenance'
          ? PDF_SOUTENANCE_EXPORT_FILENAME
          : docVersion === 'corrected'
            ? PDF_EXPORT_FILENAME
            : 'Rapport_Stage_BTS_DIBI_Kouassi_Delmas_Original_80p.pdf';
    triggerPdfDownload(pdfBytes, filename);
  };

  const handleDownloadWord = async () => {
    if (!isBuiltinReport || docVersion === 'original' || downloadingWord) return;
    const url = docVersion === 'soutenance' ? DOCX_SOUTENANCE_URL : DOCX_CORRECTED_URL;
    const filename =
      docVersion === 'soutenance'
        ? DOCX_SOUTENANCE_EXPORT_FILENAME
        : DOCX_CORRECTED_EXPORT_FILENAME;

    setDownloadingWord(true);
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
    } catch {
      setError('Impossible de télécharger le fichier Word (.docx).');
    } finally {
      setDownloadingWord(false);
    }
  };

  const activeSections: ReportSection[] = useMemo(() => {
    if (!isBuiltinReport) {
      return Array.from({ length: totalPages }, (_, i) => ({
        id: `custom-p-${i + 1}`,
        title: `Page ${i + 1}`,
        pdfPage: i + 1,
        level: 0 as const,
      }));
    }
    return docVersion === 'soutenance' ? SOUTENANCE_SECTIONS : REPORT_SECTIONS;
  }, [isBuiltinReport, docVersion, totalPages]);

  const getSectionTitleForPdfPage = useCallback(
    (pageNum: number): string => {
      let matched = `Page ${pageNum}`;
      for (const sec of activeSections) {
        if (sec.pdfPage <= pageNum) {
          matched = sec.title;
        } else {
          break;
        }
      }
      return matched;
    },
    [activeSections]
  );

  const getDocumentOutline = useCallback(() => {
    if (!activeProject) return '';
    if (isShowingCreativeView && activeEditableDocument) {
      return activeEditableDocument.sections
        .map((s, idx) => `Page ${idx + 1} : ${s.title}`)
        .join('\n');
    }
    if (!isBuiltinReport) {
      return `${activeProject.title} (${totalPages} pages PDF)`;
    }
    return activeSections
      .slice(0, 40)
      .map((s) => `Page ${s.pdfPage} : ${s.title}`)
      .join('\n');
  }, [activeProject, isShowingCreativeView, activeEditableDocument, isBuiltinReport, totalPages, activeSections]);

  const activeRevisions = !isBuiltinReport
    ? []
    : docVersion === 'soutenance'
      ? SOUTENANCE_REVISIONS
      : docVersion === 'corrected'
        ? APPLIED_REVISIONS
        : [];

  const quickPages =
    docVersion === 'soutenance'
      ? { cover: 1, plan: 17, bilan: 22, devis: 36 }
      : { cover: 1, plan: 19, bilan: 55, devis: 75 };

  const handlePageDimensions = useCallback((dims: { width: number; height: number }) => {
    basePageWidthRef.current = dims.width;
  }, []);

  const handleVisibleInContinuous = useCallback(
    (pageNumber: number) => {
      if (viewMode === 'continuous') setCurrentPage(pageNumber);
    },
    [viewMode]
  );

  const openNotesCount = useMemo(() => notes.filter((n) => !n.resolved).length, [notes]);
  const pageNumbers = useMemo(
    () => Array.from({ length: totalPages }, (_, i) => i + 1),
    [totalPages]
  );

  // --- VIEW 1: PLUME STUDIO HOME HUB ---
  if (!activeProject) {
    return (
      <HomeScreen
        projects={projects}
        creating={creatingProject}
        importingFile={importingFile}
        creationError={creationError}
        onClearError={() => setCreationError(null)}
        onOpenProject={handleOpenProject}
        onCreateFromPrompt={handleCreateFromPrompt}
        onCreateFromTemplate={handleCreateFromTemplate}
        onImportPdfFile={handleImportPdfFile}
        onDeleteProject={handleDeleteProject}
        onDuplicateProject={handleDuplicateProject}
      />
    );
  }

  // --- VIEW 2: SPLIT-SCREEN STUDIO WORKSPACE ---
  const studioPageCount =
    isShowingCreativeView && activeEditableDocument
      ? activeEditableDocument.sections.length
      : totalPages;
  const studioCurrentPage = isShowingCreativeView
    ? Math.max(1, activeCreativeSectionIdx + 1)
    : currentPage;

  const customVersions = activeProject.customVersions ?? [];

  const versionTabActiveClass = isLight
    ? 'bg-white text-slate-900 border border-slate-200 shadow-xs'
    : 'bg-gradient-to-b from-[#1D2433] to-[#151A26] text-white border border-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]';

  const versionTabIdleClass = isLight
    ? 'text-slate-600 hover:text-slate-950'
    : 'text-zinc-400 hover:text-zinc-100';

  // Shared multi-version switcher + '+' creator popover (works on BTS PDF, imported PDF, and Creative docs)
  const versionStrip = (
    <div
      className={`flex flex-wrap items-center gap-0.5 p-0.5 rounded-lg border ${
        isLight
          ? 'bg-slate-200/75 border-slate-200'
          : 'bg-[#090C12] border-white/[0.08]'
      }`}
    >
      {isBuiltinReport ? (
        <>
          <button
            type="button"
            onClick={() => {
              handleSelectCustomVersion(null);
              setDocVersion('soutenance');
              setCurrentPage(1);
            }}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all whitespace-nowrap ${
              !activeCustomVersion && docVersion === 'soutenance'
                ? isLight
                  ? 'bg-white text-sky-700 border border-slate-200 shadow-xs'
                  : 'bg-gradient-to-b from-[#1D2433] to-[#151A26] text-cyan-200 border border-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                : versionTabIdleClass
            }`}
          >
            Soutenance (40 p.)
          </button>
          <button
            type="button"
            onClick={() => {
              handleSelectCustomVersion(null);
              setDocVersion('corrected');
              setCurrentPage(1);
            }}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all whitespace-nowrap ${
              !activeCustomVersion && docVersion === 'corrected'
                ? isLight
                  ? 'bg-white text-emerald-700 border border-slate-200 shadow-xs'
                  : 'bg-gradient-to-b from-[#1D2433] to-[#151A26] text-emerald-300 border border-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                : versionTabIdleClass
            }`}
          >
            Complet (80 p.)
          </button>
          <button
            type="button"
            onClick={() => {
              handleSelectCustomVersion(null);
              setDocVersion('original');
              setCurrentPage(1);
            }}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all whitespace-nowrap ${
              !activeCustomVersion && docVersion === 'original'
                ? versionTabActiveClass
                : versionTabIdleClass
            }`}
          >
            Original
          </button>
        </>
      ) : (
        <button
          type="button"
          onClick={() => handleSelectCustomVersion(null)}
          className={`px-2.5 py-1 text-xs font-medium rounded-md transition-all whitespace-nowrap ${
            !activeCustomVersion ? versionTabActiveClass : versionTabIdleClass
          }`}
        >
          {activeProject.mode === 'creative' ? 'Originale' : 'Original'}
        </button>
      )}

      {customVersions.map((ver) => {
        const isActive = activeCustomVersion?.id === ver.id;
        return (
          <div
            key={ver.id}
            className={`group inline-flex items-center rounded-md transition-all ${
              isActive
                ? isLight
                  ? 'bg-white text-sky-700 border border-slate-200 shadow-xs'
                  : 'bg-gradient-to-b from-[#1D2433] to-[#151A26] text-cyan-200 border border-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                : versionTabIdleClass
            }`}
          >
            <button
              type="button"
              onClick={() => handleSelectCustomVersion(ver.id)}
              title={ver.description}
              className="pl-2.5 pr-1 py-1 text-xs font-medium whitespace-nowrap max-w-[140px] truncate"
            >
              {ver.label}
            </button>
            <button
              type="button"
              onClick={() => handleDeleteCustomVersion(ver.id)}
              title="Supprimer cette version"
              aria-label={`Supprimer la version ${ver.label}`}
              className={`pr-1.5 pl-0.5 py-1 opacity-60 hover:opacity-100 transition-opacity ${
                isLight ? 'hover:text-red-600' : 'hover:text-red-400'
              }`}
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        );
      })}

      <VersionCreatePopover
        theme={workspaceTheme}
        busy={versionCreating}
        onSubmitVersion={handleRequestNewVersionFromPopover}
      />
    </div>
  );

  const pdfPaperShadowClass = isLight
    ? 'shadow-[0_14px_38px_rgba(15,23,42,0.12),0_0_0_1px_rgba(15,23,42,0.08)]'
    : 'shadow-[0_24px_64px_rgba(0,0,0,0.8),0_0_0_1px_rgba(255,255,255,0.12)]';

  return (
    <div
      className={`h-screen w-screen p-2 sm:p-2.5 flex flex-col overflow-hidden transition-colors ${
        isLight ? 'bg-slate-200/80 text-slate-900' : 'bg-[#080A0F] text-[#E6E9F0]'
      }`}
    >
      <input
        ref={pdfUploadInputRef}
        type="file"
        accept="application/pdf,.pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) handleImportPdfFile(file);
        }}
        className="hidden"
      />

      {/* Sculpted Studio Outer Shell (Dark Obsidian by default, Crisp Light when toggled inside project) */}
      <div
        className={`flex-1 min-h-0 rounded-[22px] border flex flex-col overflow-hidden relative transition-colors ${
          isLight
            ? 'bg-slate-100 border-slate-300/80 shadow-[0_18px_48px_rgba(15,23,42,0.12)]'
            : 'bg-[#0E1118] border-white/[0.08] shadow-[0_28px_80px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.09)]'
        }`}
      >
        {/* Subtle Top Aurora Glow (Dark mode only) */}
        {!isLight && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[180px] z-0"
            style={{
              background:
                'radial-gradient(ellipse 62% 55% at 54% -25%, rgba(28, 178, 198, 0.22) 0%, rgba(16, 128, 154, 0.08) 45%, transparent 78%), radial-gradient(ellipse 46% 45% at 88% -20%, rgba(164, 158, 72, 0.14) 0%, rgba(112, 124, 58, 0.04) 48%, transparent 75%)',
            }}
          />
        )}

        {/* Top Studio Header Bar (always preserved even in Stage 2 expand!) */}
        <div
          className={`relative z-20 h-12 shrink-0 backdrop-blur-md border-b px-3.5 flex items-center justify-between gap-4 transition-colors ${
            isLight
              ? 'bg-white/95 border-slate-200'
              : 'bg-[#0C0F16]/85 border-white/[0.08]'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                setExpandStage(0);
                setActiveProjectId(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
                isLight
                  ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800 hover:text-slate-950 shadow-xs'
                  : 'bg-gradient-to-b from-[#1A202D] to-[#121620] hover:from-[#222939] hover:to-[#171C28] border-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_4px_12px_rgba(0,0,0,0.45)] text-zinc-100 hover:text-white'
              }`}
            >
              <ArrowLeft className={`w-3.5 h-3.5 ${isLight ? 'text-sky-600' : 'text-cyan-300'}`} />
              <span>Accueil</span>
            </button>

            <div
              className={`flex lg:hidden items-center p-0.5 rounded-xl border ml-1 ${
                isLight
                  ? 'bg-slate-100 border-slate-200'
                  : 'bg-[#090C12] border-white/[0.08]'
              }`}
            >
              <button
                type="button"
                onClick={() => setMobilePane('assistant')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg transition-all whitespace-nowrap ${
                  mobilePane === 'assistant'
                    ? isLight
                      ? 'bg-white text-slate-900 border border-slate-200 shadow-xs'
                      : 'bg-gradient-to-b from-[#1D2433] to-[#151A26] text-white border border-white/[0.10]'
                    : isLight
                      ? 'text-slate-600 hover:text-slate-900'
                      : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <MessageSquare className="w-3 h-3" />
                <span>Assistant</span>
              </button>
              <button
                type="button"
                onClick={() => setMobilePane('preview')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg transition-all whitespace-nowrap ${
                  mobilePane === 'preview'
                    ? isLight
                      ? 'bg-white text-slate-900 border border-slate-200 shadow-xs'
                      : 'bg-gradient-to-b from-[#1D2433] to-[#151A26] text-white border border-white/[0.10]'
                    : isLight
                      ? 'text-slate-600 hover:text-slate-900'
                      : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Eye className="w-3 h-3" />
                <span>Aperçu</span>
              </button>
            </div>
          </div>

          <div className="hidden sm:flex items-center justify-center min-w-0 flex-1">
            <span
              className={`text-[13.5px] font-semibold tracking-tight truncate ${
                isLight ? 'text-slate-900' : 'text-white'
              }`}
            >
              {activeProject.title}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={importingFile}
              onClick={() => pdfUploadInputRef.current?.click()}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-all whitespace-nowrap shrink-0 disabled:opacity-50 ${
                isLight
                  ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800 hover:text-slate-950 shadow-xs'
                  : 'bg-gradient-to-b from-[#1A202D] to-[#121620] hover:from-[#222939] hover:to-[#171C28] border-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_4px_12px_rgba(0,0,0,0.45)] text-zinc-100 hover:text-white'
              }`}
            >
              {importingFile ? (
                <Loader2 className={`w-3.5 h-3.5 animate-spin ${isLight ? 'text-sky-600' : 'text-cyan-300'}`} />
              ) : (
                <Upload className={`w-3.5 h-3.5 ${isLight ? 'text-slate-600' : 'text-zinc-300'}`} />
              )}
              <span>{importingFile ? 'Traitement…' : 'Importer PDF / Word'}</span>
            </button>
            <button
              type="button"
              onClick={handleToggleTopFullscreen}
              className={`hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                isLight
                  ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700 hover:text-slate-950'
                  : 'bg-white/[0.05] hover:bg-white/[0.10] border-white/[0.09] text-zinc-300 hover:text-white'
              }`}
            >
              {isAssistantVisible ? (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Plein écran</span>
                </>
              ) : (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Assistant</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Main Split-Screen Body */}
        <div className="relative z-10 flex-1 flex min-h-0 overflow-hidden">
          {/* LEFT PANE — Single Mounted Assistant Rail (hidden in Stage 2 expand) */}
          {isAssistantVisible && (
            <div
              data-assistant-panel="true"
              style={{ '--assistant-w': `${assistantWidth}px` } as CSSProperties}
              className={`${
                mobilePane === 'assistant' ? 'flex w-full' : 'hidden'
              } lg:flex lg:w-[var(--assistant-w)] lg:shrink-0 flex-col h-full min-h-0 border-r transition-colors ${
                isLight
                  ? 'bg-white border-slate-200'
                  : 'bg-[#0B0E14]/90 border-white/[0.08]'
              }`}
            >
              <AssistantPanel
                mode={isShowingCreativeView ? 'creative' : 'pdf'}
                theme={workspaceTheme}
                documentId={activeProject.id}
                documentTitle={activeProject.title}
                currentPage={studioCurrentPage}
                totalPages={studioPageCount}
                getCurrentPageText={getCurrentPageText}
                getDocumentOutline={getDocumentOutline}
                captureCurrentPageImage={
                  isPdfProject && !isShowingCreativeView ? captureCurrentPageImage : undefined
                }
                onJumpToPage={(page) => {
                  goToPage(page);
                  setMobilePane('preview');
                }}
                onAddNoteFromAssistant={
                  isPdfProject && !isShowingCreativeView
                    ? (page, text) => {
                        handleAddNote(page, text);
                        setNotesDrawerOpen(true);
                      }
                    : undefined
                }
                creativeDocument={activeEditableDocument}
                onApplyCreativeDocument={updateActiveCreativeDocument}
                onSaveGeneratedAsset={handleAddAssetToActiveProject}
                onApplyVisualToCover={handleApplyAssetToCover}
                onInsertVisualInCurrentSection={(dataUrl, caption) =>
                  handleInsertAssetInSection(
                    Math.max(0, activeCreativeSectionIdx),
                    dataUrl,
                    caption
                  )
                }
                pendingVersionRequest={pendingVersionRequest}
                onConsumePendingVersionRequest={() => setPendingVersionRequest(null)}
                onCreateVersionReady={handleVersionCreated}
                onVersionCreatingChange={setVersionCreating}
                pendingSelection={pendingSelection}
                onConsumePendingSelection={() => setPendingSelection(null)}
              />
            </div>
          )}

          {/* Drag-Resizable Vertical Splitter */}
          {isAssistantVisible && (
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Redimensionner le panneau assistant"
              onMouseDown={startResize}
              className={`hidden lg:flex w-1.5 shrink-0 cursor-col-resize items-center justify-center group transition-colors ${
                isLight
                  ? 'bg-slate-200/80 hover:bg-sky-200'
                  : 'bg-[#0A0D13] hover:bg-cyan-400/20'
              }`}
            >
              <div
                className={`w-[2px] h-10 rounded-full transition-colors ${
                  isLight
                    ? 'bg-slate-400/50 group-hover:bg-sky-600'
                    : 'bg-white/15 group-hover:bg-cyan-300'
                }`}
              />
            </div>
          )}

          {/* RIGHT PANE — Preview Chrome + Document Workspace Shell */}
          <div
            className={`${
              mobilePane === 'preview' ? 'flex' : 'hidden'
            } lg:flex flex-1 flex-col min-w-0 min-h-0 p-2 sm:p-2.5 transition-colors ${
              isLight ? 'bg-slate-100' : 'bg-[#0A0D13]/70'
            }`}
          >
            {/* Slim Preview Control Row: Aperçu | Notes | Moon/Sun Toggle  <--->  Page count | Reload | 2-Stage Expand */}
            <div className="h-9 px-1 mb-2 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2">
                <div
                  className={`flex items-center gap-1 p-0.5 rounded-xl border ${
                    isLight
                      ? 'bg-slate-200/75 border-slate-200'
                      : 'bg-[#090C12] border-white/[0.08]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setNotesDrawerOpen(false)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
                      !notesDrawerOpen
                        ? isLight
                          ? 'bg-white text-slate-900 border border-slate-200 shadow-xs'
                          : 'bg-gradient-to-b from-[#1D2433] to-[#151A26] text-white border border-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                        : isLight
                          ? 'text-slate-600 hover:text-slate-900'
                          : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    <Eye className={`w-3.5 h-3.5 ${isLight ? 'text-sky-600' : 'text-cyan-300'}`} />
                    <span>Aperçu</span>
                  </button>
                  {isPdfProject && !isShowingCreativeView && (
                    <button
                      type="button"
                      onClick={() => setNotesDrawerOpen((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-all whitespace-nowrap shrink-0 ${
                        notesDrawerOpen
                          ? isLight
                            ? 'bg-white text-slate-900 border border-slate-200 shadow-xs'
                            : 'bg-gradient-to-b from-[#1D2433] to-[#151A26] text-white border border-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                          : isLight
                            ? 'text-slate-600 hover:text-slate-900'
                            : 'text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5" />
                      <span>Notes{openNotesCount > 0 ? ` (${openNotesCount})` : ''}</span>
                    </button>
                  )}
                </div>

                {/* In-Project Light / Dark Toggle (Moon + Sun, strictly inside Project Workspace) */}
                <button
                  type="button"
                  onClick={() =>
                    setWorkspaceTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
                  }
                  title={isLight ? 'Passer en mode sombre' : 'Passer en mode clair'}
                  aria-label={isLight ? 'Passer en mode sombre' : 'Passer en mode clair'}
                  className={`inline-flex items-center gap-1 p-1 rounded-xl border transition-all shrink-0 ${
                    isLight
                      ? 'bg-white border-slate-200 shadow-xs hover:border-slate-300'
                      : 'bg-[#090C12] border-white/[0.09] hover:border-white/[0.18]'
                  }`}
                >
                  <span
                    className={`p-1 rounded-lg transition-all ${
                      !isLight
                        ? 'bg-gradient-to-b from-[#1D2433] to-[#151A26] text-cyan-300 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                        : 'text-slate-400'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5" />
                  </span>
                  <span
                    className={`p-1 rounded-lg transition-all ${
                      isLight
                        ? 'bg-amber-100 text-amber-600 shadow-xs'
                        : 'text-zinc-500'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5" />
                  </span>
                </button>
              </div>

              <div
                className={`flex items-center gap-1.5 shrink-0 ${
                  isLight ? 'text-slate-600' : 'text-zinc-400'
                }`}
              >
                <span
                  className={`hidden sm:inline text-[11px] font-mono tabular-nums pr-1.5 ${
                    isLight ? 'text-slate-500' : 'text-zinc-400'
                  }`}
                >
                  {isShowingCreativeView && activeEditableDocument
                    ? `${activeEditableDocument.sections.length + (activeEditableDocument.showCover && activeEditableDocument.category !== 'certificat' ? 1 : 0)} p.`
                    : `${totalPages} pages`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (isPdfProject && !isShowingCreativeView) {
                      loadPdfDocument();
                    }
                  }}
                  title="Recharger l’aperçu"
                  aria-label="Recharger l’aperçu"
                  className={`p-1.5 rounded-full border transition-colors ${
                    isLight
                      ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900 shadow-xs'
                      : 'bg-white/[0.04] hover:bg-white/[0.10] border-white/[0.08] text-zinc-300 hover:text-white'
                  }`}
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
                {/* Two-Stage Expand Button behind Reload: Click 1 = hide doc nav, Click 2 = hide doc nav + Assistant, Click 3 = restore */}
                <button
                  type="button"
                  onClick={handleCycleExpandStage}
                  title={
                    expandStage === 0
                      ? 'Agrandir le document (1/2 : masque la navigation)'
                      : expandStage === 1
                        ? 'Agrandir au maximum (2/2 : masque aussi l’assistant)'
                        : 'Revenir à l’affichage normal'
                  }
                  aria-label={
                    expandStage === 0
                      ? 'Agrandir le document'
                      : expandStage === 1
                        ? 'Agrandir sur tout l’espace de travail'
                        : 'Réduire à l’affichage normal'
                  }
                  className={`inline-flex items-center gap-1 p-1.5 rounded-lg border transition-all ${
                    expandStage > 0
                      ? isLight
                        ? 'bg-sky-50 border-sky-300 text-sky-700 shadow-xs'
                        : 'bg-cyan-400/15 border-cyan-300/35 text-cyan-200'
                      : isLight
                        ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900 shadow-xs'
                        : 'bg-white/[0.04] hover:bg-white/[0.10] border-white/[0.08] text-zinc-300 hover:text-white'
                  }`}
                >
                  {expandStage === 2 ? (
                    <Minimize2 className="w-3.5 h-3.5" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5" />
                  )}
                  {expandStage > 0 && (
                    <span className="text-[10px] font-mono font-semibold leading-none pr-0.5">
                      {expandStage}/2
                    </span>
                  )}
                </button>
              </div>
            </div>

            {/* Rounded Document Workspace Shell */}
            <div
              ref={documentStageRef}
              className={`flex-1 min-h-0 rounded-[18px] overflow-hidden border flex flex-col relative transition-colors ${
                isLight
                  ? 'bg-white text-slate-900 border-slate-200 shadow-[0_12px_32px_rgba(15,23,42,0.08)]'
                  : 'bg-[#0F131B] text-[#E6E9F0] border-white/[0.10] shadow-[inset_0_1px_0_rgba(255,255,255,0.09),0_20px_50px_rgba(0,0,0,0.65)]'
              }`}
            >
              <DocumentSelectionPopover
                theme={workspaceTheme}
                containerRef={documentStageRef}
                fallbackPageNumber={studioCurrentPage}
                onSendSelection={handleSendDocumentSelection}
                onQuickFormat={isShowingCreativeView ? handleQuickFormatFromPopover : undefined}
              />
              {isShowingCreativeView && activeEditableDocument ? (
                <CreativeDocumentWorkspace
                  theme={workspaceTheme}
                  hideNavigation={hideInternalNavigation}
                  versionBar={versionStrip}
                  canUndo={canUndoCreative}
                  canRedo={canRedoCreative}
                  onUndo={handleUndoCreative}
                  onRedo={handleRedoCreative}
                  document={activeEditableDocument}
                  assets={activeProject.assets ?? []}
                  activeSectionIndex={activeCreativeSectionIdx}
                  onSelectSection={setActiveCreativeSectionIdx}
                  onChangeDocument={updateActiveCreativeDocument}
                  onUploadAsset={handleAddAssetToActiveProject}
                  onApplyAssetToCover={handleApplyAssetToCover}
                  onInsertAssetInSection={handleInsertAssetInSection}
                />
              ) : (
                <>
                  {/* PDF Document Header */}
                  <header
                    className={`h-13 shrink-0 border-b px-3.5 lg:px-4 flex items-center justify-between gap-3 transition-colors ${
                      isLight
                        ? 'bg-white border-slate-200'
                        : 'bg-[#121722]/95 border-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`text-sm font-bold tracking-tight whitespace-nowrap shrink-0 truncate max-w-[200px] ${
                          isLight ? 'text-slate-900' : 'text-white'
                        }`}
                      >
                        {isBuiltinReport ? 'Atelier Rapport BTS' : activeProject.title}
                      </span>
                      {isBuiltinReport && (
                        <>
                          <span
                            className={`hidden 2xl:inline ${
                              isLight ? 'text-slate-300' : 'text-zinc-600'
                            }`}
                            aria-hidden="true"
                          >
                            /
                          </span>
                          <span
                            className={`text-xs font-medium truncate hidden 2xl:inline ${
                              isLight ? 'text-slate-500' : 'text-zinc-400'
                            }`}
                          >
                            Remise en état des coffrets sur poteaux — Usine 1 (UNICI)
                          </span>
                        </>
                      )}
                    </div>

                    {isBuiltinReport && (
                      <nav
                        className={`hidden xl:flex items-center gap-4 text-xs font-medium ${
                          isLight ? 'text-slate-500' : 'text-zinc-400'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setSidebarTab('sommaire');
                            goToPage(quickPages.cover);
                          }}
                          className={`transition-colors whitespace-nowrap shrink-0 ${
                            isLight ? 'hover:text-slate-900' : 'hover:text-white'
                          }`}
                        >
                          Couverture
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSidebarTab('sommaire');
                            goToPage(quickPages.plan);
                          }}
                          className={`transition-colors whitespace-nowrap shrink-0 ${
                            isLight ? 'hover:text-slate-900' : 'hover:text-white'
                          }`}
                        >
                          Plan Usine 1
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSidebarTab('sommaire');
                            goToPage(quickPages.bilan);
                          }}
                          className={`transition-colors whitespace-nowrap shrink-0 ${
                            isLight ? 'hover:text-slate-900' : 'hover:text-white'
                          }`}
                        >
                          Bilan 22 coffrets
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setSidebarTab('sommaire');
                            goToPage(quickPages.devis);
                          }}
                          className={`transition-colors whitespace-nowrap shrink-0 ${
                            isLight ? 'hover:text-slate-900' : 'hover:text-white'
                          }`}
                        >
                          Devis estimatif
                        </button>
                      </nav>
                    )}

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleConvertCurrentPdfToEditable}
                        disabled={!pdfDoc || convertingPdfToEditable}
                        title="Ouvrir une version légère modifiable (souligner, couleurs, édition directe) tout en gardant l’original"
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border disabled:opacity-45 transition-all whitespace-nowrap shrink-0 ${
                          isLight
                            ? 'text-sky-800 bg-sky-50 hover:bg-sky-100 border-sky-200 shadow-xs'
                            : 'text-cyan-100 bg-cyan-400/15 hover:bg-cyan-400/25 border-cyan-300/35'
                        }`}
                      >
                        {convertingPdfToEditable ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                        ) : (
                          <PenLine className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>
                          {convertingPdfToEditable ? 'Conversion…' : 'Modifier le texte'}
                        </span>
                      </button>
                      {isBuiltinReport && (
                        <button
                          type="button"
                          onClick={handleDownloadWord}
                          disabled={docVersion === 'original' || downloadingWord}
                          title={
                            docVersion === 'original'
                              ? 'Téléchargement Word disponible sur Soutenance (40 p.) et Complet (80 p.)'
                              : 'Télécharger le rapport au format Word (.docx) sans décalage'
                          }
                          className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded-xl border disabled:opacity-40 disabled:cursor-not-allowed transition-all whitespace-nowrap shrink-0 ${
                            isLight
                              ? 'text-slate-800 bg-white hover:bg-slate-50 border-slate-200 shadow-xs'
                              : 'text-zinc-100 bg-gradient-to-b from-[#1D2433] to-[#141924] hover:from-[#252E42] hover:to-[#19202F] border-white/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_4px_12px_rgba(0,0,0,0.45)]'
                          }`}
                        >
                          {downloadingWord ? (
                            <Loader2
                              className={`w-4 h-4 animate-spin ${
                                isLight ? 'text-blue-600' : 'text-cyan-300'
                              }`}
                            />
                          ) : (
                            <WordFileIcon className="w-4 h-4 shrink-0" />
                          )}
                          <span>{downloadingWord ? 'Préparation…' : 'Télécharger en Word'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleDownloadPdf}
                        disabled={!pdfBytes}
                        className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold rounded-xl disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 ${
                          isLight
                            ? 'text-slate-900 bg-slate-100 hover:bg-slate-200 border border-slate-300 shadow-xs'
                            : 'text-[#0B0E14] bg-white hover:bg-zinc-100 shadow-[0_6px_18px_rgba(255,255,255,0.16)]'
                        }`}
                      >
                        <PdfFileIcon className="w-4 h-4 shrink-0" />
                        <span>Télécharger le PDF</span>
                      </button>
                    </div>
                  </header>

                  <div className="flex-1 flex min-h-0 relative">
                    {!hideInternalNavigation && (
                      <div className="hidden md:flex h-full">
                        <NavigationSidebar
                          theme={workspaceTheme}
                          pdfDoc={loading ? null : pdfDoc}
                          totalPages={totalPages}
                          currentPage={currentPage}
                          sections={activeSections}
                          docVersion={docVersion}
                          onSelectPage={goToPage}
                          notes={notes}
                          onQueueIssueAsNote={handleQueueIssueAsNote}
                          activeTab={sidebarTab}
                          onTabChange={setSidebarTab}
                        />
                      </div>
                    )}

                    {mobileNavOpen && (
                      <div
                        className={`absolute inset-0 z-40 ${
                          hideInternalNavigation ? 'flex' : 'md:hidden flex'
                        }`}
                      >
                        <div className="relative z-10 h-full shadow-2xl">
                          <NavigationSidebar
                            theme={workspaceTheme}
                            pdfDoc={loading ? null : pdfDoc}
                            totalPages={totalPages}
                            currentPage={currentPage}
                            sections={activeSections}
                            docVersion={docVersion}
                            onSelectPage={goToPage}
                            notes={notes}
                            onQueueIssueAsNote={handleQueueIssueAsNote}
                            activeTab={sidebarTab}
                            onTabChange={setSidebarTab}
                            onCloseMobile={() => setMobileNavOpen(false)}
                          />
                        </div>
                        <button
                          type="button"
                          aria-label="Fermer le panneau"
                          onClick={() => setMobileNavOpen(false)}
                          className={`flex-1 backdrop-blur-xs ${
                            isLight ? 'bg-slate-900/25' : 'bg-black/60'
                          }`}
                        />
                      </div>
                    )}

                    <main
                      className={`flex-1 flex flex-col min-w-0 min-h-0 ${
                        isLight ? 'bg-slate-100' : 'bg-[#0A0D13]'
                      }`}
                    >
                      {/* PDF Toolbar */}
                      <div
                        className={`shrink-0 border-b px-3 py-2 flex flex-wrap items-center justify-between gap-2 transition-colors ${
                          isLight
                            ? 'bg-slate-50 border-slate-200'
                            : 'bg-[#0F141E] border-white/[0.07]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setMobileNavOpen(true)}
                            aria-label="Ouvrir le sommaire"
                            className={`${
                              hideInternalNavigation ? 'inline-flex' : 'md:hidden inline-flex'
                            } items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                              isLight
                                ? 'text-slate-700 bg-white border-slate-200 hover:bg-slate-100'
                                : 'text-zinc-200 bg-white/[0.06] border-white/[0.09] hover:bg-white/[0.11]'
                            }`}
                          >
                            <PanelLeft className="w-3.5 h-3.5" />
                            <span>Sommaire</span>
                          </button>

                          <div
                            className={`flex items-center border rounded-lg ${
                              isLight
                                ? 'border-slate-200 bg-white'
                                : 'border-white/[0.10] bg-[#141924] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => goToPage(currentPage - 1)}
                              disabled={currentPage <= 1}
                              aria-label="Page précédente"
                              className={`p-1.5 disabled:opacity-30 transition-colors ${
                                isLight
                                  ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
                              }`}
                            >
                              <ChevronLeft className="w-4 h-4" />
                            </button>
                            <form
                              onSubmit={handlePageInputSubmit}
                              className={`flex items-center px-1.5 border-x text-xs ${
                                isLight ? 'border-slate-200' : 'border-white/[0.08]'
                              }`}
                            >
                              <input
                                type="text"
                                inputMode="numeric"
                                aria-label="Numéro de page PDF"
                                value={pageInput}
                                onChange={(e) => setPageInput(e.target.value)}
                                onBlur={() => {
                                  const parsed = parseInt(pageInput, 10);
                                  if (!Number.isNaN(parsed) && parsed !== currentPage) {
                                    goToPage(parsed);
                                  } else {
                                    setPageInput(String(currentPage));
                                  }
                                }}
                                className={`w-9 text-center font-mono font-medium tabular-nums bg-transparent focus:outline-none ${
                                  isLight ? 'text-slate-900' : 'text-white'
                                }`}
                              />
                              <span
                                className={`font-mono tabular-nums pr-1 ${
                                  isLight ? 'text-slate-400' : 'text-zinc-500'
                                }`}
                              >
                                / {totalPages}
                              </span>
                            </form>
                            <button
                              type="button"
                              onClick={() => goToPage(currentPage + 1)}
                              disabled={currentPage >= totalPages}
                              aria-label="Page suivante"
                              className={`p-1.5 disabled:opacity-30 transition-colors ${
                                isLight
                                  ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
                              }`}
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>

                          {isBuiltinReport && currentPage > 1 && (
                            <span
                              className={`hidden xl:inline text-xs font-mono tabular-nums pl-1 whitespace-nowrap ${
                                isLight ? 'text-slate-500' : 'text-zinc-500'
                              }`}
                            >
                              Page rapport {currentPage - 1}
                            </span>
                          )}
                        </div>

                        <form
                          onSubmit={handleSearchSubmit}
                          className="flex items-center gap-1 flex-1 max-w-[230px] min-w-[150px]"
                        >
                          <div className="relative flex-1">
                            <Search
                              className={`w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none ${
                                isLight ? 'text-slate-400' : 'text-zinc-500'
                              }`}
                            />
                            <input
                              type="text"
                              value={searchQuery}
                              onChange={(e) => {
                                setSearchQuery(e.target.value);
                                if (e.target.value.trim() === '') setSearchMatches([]);
                              }}
                              placeholder="Chercher dans le PDF…"
                              className={`w-full pl-8 pr-7 py-1.5 text-xs border rounded-lg focus:outline-none transition-colors ${
                                isLight
                                  ? 'bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-sky-500'
                                  : 'bg-[#141924] border-white/[0.10] text-zinc-100 placeholder:text-zinc-500 focus:border-cyan-400/50'
                              }`}
                            />
                            {searchQuery && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSearchQuery('');
                                  setSearchMatches([]);
                                }}
                                aria-label="Effacer la recherche"
                                className={`absolute right-2 top-1/2 -translate-y-1/2 ${
                                  isLight
                                    ? 'text-slate-400 hover:text-slate-700'
                                    : 'text-zinc-400 hover:text-white'
                                }`}
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          {searching ? (
                            <span
                              className={`text-[11px] font-mono px-1 ${
                                isLight ? 'text-slate-500' : 'text-zinc-400'
                              }`}
                            >
                              …
                            </span>
                          ) : searchMatches.length > 0 ? (
                            <div
                              className={`flex items-center gap-0.5 text-[11px] font-mono tabular-nums shrink-0 ${
                                isLight ? 'text-slate-700' : 'text-zinc-300'
                              }`}
                            >
                              <span className="px-1">
                                {activeMatchIdx + 1}/{searchMatches.length}
                              </span>
                              <button
                                type="button"
                                onClick={() => stepSearchMatch(-1)}
                                aria-label="Résultat précédent"
                                className={`p-1 rounded ${
                                  isLight ? 'hover:bg-slate-200' : 'hover:bg-white/[0.08]'
                                }`}
                              >
                                <ChevronLeft className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => stepSearchMatch(1)}
                                aria-label="Résultat suivant"
                                className={`p-1 rounded ${
                                  isLight ? 'hover:bg-slate-200' : 'hover:bg-white/[0.08]'
                                }`}
                              >
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : null}
                        </form>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {versionStrip}

                          <div
                            className={`flex items-center border rounded-lg ${
                              isLight
                                ? 'border-slate-200 bg-white'
                                : 'border-white/[0.10] bg-[#141924]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setScale((s) => Math.max(0.55, Number((s - 0.15).toFixed(2))))
                              }
                              aria-label="Zoom arrière"
                              className={`p-1.5 transition-colors ${
                                isLight
                                  ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
                              }`}
                            >
                              <ZoomOut className="w-3.5 h-3.5" />
                            </button>
                            <span
                              className={`px-1.5 text-xs font-mono tabular-nums border-x select-none ${
                                isLight
                                  ? 'text-slate-800 border-slate-200'
                                  : 'text-zinc-200 border-white/[0.08]'
                              }`}
                            >
                              {Math.round(scale * 100)}%
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setScale((s) => Math.min(2.2, Number((s + 0.15).toFixed(2))))
                              }
                              aria-label="Zoom avant"
                              className={`p-1.5 transition-colors ${
                                isLight
                                  ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.06]'
                              }`}
                            >
                              <ZoomIn className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={handleFitWidth}
                              title="Ajuster à la largeur"
                              aria-label="Ajuster à la largeur"
                              className={`p-1.5 border-l transition-colors ${
                                isLight
                                  ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100 border-slate-200'
                                  : 'text-zinc-400 hover:text-white hover:bg-white/[0.06] border-white/[0.08]'
                              }`}
                            >
                              <Maximize2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div
                            className={`hidden sm:flex items-center p-0.5 rounded-lg border ${
                              isLight
                                ? 'bg-slate-200/75 border-slate-200'
                                : 'bg-[#090C12] border-white/[0.08]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setViewMode('single')}
                              className={`px-2 py-1 text-xs font-medium rounded-md transition-all whitespace-nowrap ${
                                viewMode === 'single'
                                  ? isLight
                                    ? 'bg-white text-slate-900 border border-slate-200 shadow-xs'
                                    : 'bg-gradient-to-b from-[#1D2433] to-[#151A26] text-white border border-white/[0.11]'
                                  : isLight
                                    ? 'text-slate-600 hover:text-slate-900'
                                    : 'text-zinc-400 hover:text-zinc-100'
                              }`}
                            >
                              Page
                            </button>
                            <button
                              type="button"
                              onClick={() => setViewMode('continuous')}
                              className={`px-2 py-1 text-xs font-medium rounded-md transition-all whitespace-nowrap ${
                                viewMode === 'continuous'
                                  ? isLight
                                    ? 'bg-white text-slate-900 border border-slate-200 shadow-xs'
                                    : 'bg-gradient-to-b from-[#1D2433] to-[#151A26] text-white border border-white/[0.11]'
                                  : isLight
                                    ? 'text-slate-600 hover:text-slate-900'
                                    : 'text-zinc-400 hover:text-zinc-100'
                              }`}
                            >
                              Continu
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => setNotesDrawerOpen((v) => !v)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-all whitespace-nowrap ${
                              notesDrawerOpen
                                ? isLight
                                  ? 'bg-sky-50 text-sky-800 border-sky-300'
                                  : 'bg-cyan-400/15 text-cyan-100 border-cyan-300/35'
                                : isLight
                                  ? 'text-slate-700 bg-white border-slate-200 hover:text-slate-900 hover:bg-slate-100'
                                  : 'text-zinc-300 bg-[#141924] border-white/[0.10] hover:text-white hover:bg-[#1B2230]'
                            }`}
                          >
                            <MessageSquarePlus className="w-3.5 h-3.5" />
                            <span>Notes{openNotesCount > 0 ? ` (${openNotesCount})` : ''}</span>
                          </button>
                        </div>
                      </div>

                      {/* Drafting Stage — Crisp White A4 Paper Sheet */}
                      <div
                        ref={viewportRef}
                        className={`flex-1 overflow-auto px-4 py-5 lg:px-6 lg:py-6 ${
                          isLight ? 'bg-[#ECEFF4]' : 'dark-scroll bg-[#090C12]'
                        }`}
                        style={
                          isLight
                            ? undefined
                            : {
                                backgroundImage:
                                  'radial-gradient(ellipse 65% 40% at 50% 0%, rgba(28, 178, 198, 0.08) 0%, transparent 72%)',
                              }
                        }
                      >
                        {loading && (
                          <div
                            className={`max-w-[640px] mx-auto rounded-xl border shadow-2xl p-10 space-y-5 ${
                              isLight
                                ? 'bg-white border-slate-200'
                                : 'bg-[#121722] border-white/[0.09]'
                            }`}
                          >
                            <div
                              className={`h-4 w-44 rounded animate-pulse mx-auto ${
                                isLight ? 'bg-slate-200' : 'bg-white/[0.08]'
                              }`}
                            />
                            <div
                              className={`h-28 w-full rounded animate-pulse ${
                                isLight ? 'bg-slate-100' : 'bg-white/[0.05]'
                              }`}
                            />
                            <div className="space-y-3 pt-4">
                              <div
                                className={`h-3 rounded w-full animate-pulse ${
                                  isLight ? 'bg-slate-100' : 'bg-white/[0.05]'
                                }`}
                              />
                              <div
                                className={`h-3 rounded w-11/12 animate-pulse ${
                                  isLight ? 'bg-slate-100' : 'bg-white/[0.05]'
                                }`}
                              />
                              <div
                                className={`h-3 rounded w-4/5 animate-pulse ${
                                  isLight ? 'bg-slate-100' : 'bg-white/[0.05]'
                                }`}
                              />
                            </div>
                            <p
                              className={`text-center text-xs pt-6 ${
                                isLight ? 'text-slate-500' : 'text-zinc-400'
                              }`}
                            >
                              Chargement du document PDF…
                            </p>
                          </div>
                        )}

                        {error && !loading && (
                          <div
                            className={`max-w-md mx-auto border rounded-2xl p-6 text-center space-y-3 shadow-2xl ${
                              isLight
                                ? 'bg-white border-slate-200'
                                : 'bg-[#141924] border-white/[0.11]'
                            }`}
                          >
                            <p
                              className={`text-sm font-semibold ${
                                isLight ? 'text-red-600' : 'text-red-300'
                              }`}
                            >
                              Impossible d’afficher le PDF
                            </p>
                            <p
                              className={`text-xs leading-relaxed ${
                                isLight ? 'text-slate-600' : 'text-zinc-400'
                              }`}
                            >
                              {error}
                            </p>
                            <button
                              type="button"
                              onClick={loadPdfDocument}
                              className={`px-4 py-2 text-xs font-semibold rounded-xl transition-colors ${
                                isLight
                                  ? 'bg-slate-900 text-white hover:bg-slate-800'
                                  : 'bg-white text-[#0B0E14] hover:bg-zinc-100'
                              }`}
                            >
                              Réessayer
                            </button>
                          </div>
                        )}

                        {!loading && !error && pdfDoc && viewMode === 'single' && (
                          <div className="flex flex-col items-center">
                            <div
                              className={`mb-3 flex items-center gap-3 text-xs ${
                                isLight ? 'text-slate-500' : 'text-zinc-400'
                              }`}
                            >
                              <span
                                className={`font-mono tabular-nums font-medium ${
                                  isLight ? 'text-slate-800' : 'text-zinc-200'
                                }`}
                              >
                                Page PDF {currentPage} / {totalPages}
                              </span>
                              {isBuiltinReport && currentPage > 1 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span
                                    className={`font-mono tabular-nums ${
                                      isLight ? 'text-slate-500' : 'text-zinc-400'
                                    }`}
                                  >
                                    Numérotation pied de page : {currentPage - 1}
                                  </span>
                                </>
                              )}
                            </div>

                            <div className={`${pdfPaperShadowClass} rounded-xs overflow-hidden`}>
                              <PdfPageCanvas
                                key={`${activeProject.id}-${docVersion}-single-${Math.min(currentPage, pdfDoc.numPages)}`}
                                pdfDoc={pdfDoc}
                                pageNumber={Math.min(currentPage, pdfDoc.numPages)}
                                sectionTitle={getSectionTitleForPdfPage(
                                  Math.min(currentPage, pdfDoc.numPages)
                                )}
                                scale={scale}
                                onPageDimensions={handlePageDimensions}
                              />
                            </div>

                            <div className="mt-6 flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => goToPage(currentPage - 1)}
                                disabled={currentPage <= 1}
                                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border rounded-xl disabled:opacity-35 transition-all ${
                                  isLight
                                    ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800 shadow-xs'
                                    : 'bg-gradient-to-b from-[#1B2230] to-[#131823] hover:from-[#232B3D] hover:to-[#181E2C] border-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.10),0_6px_16px_rgba(0,0,0,0.45)] text-zinc-100'
                                }`}
                              >
                                <ChevronLeft className="w-3.5 h-3.5" />
                                <span>Page précédente</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => goToPage(currentPage + 1)}
                                disabled={currentPage >= totalPages}
                                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium border rounded-xl disabled:opacity-35 transition-all ${
                                  isLight
                                    ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800 shadow-xs'
                                    : 'bg-gradient-to-b from-[#1B2230] to-[#131823] hover:from-[#232B3D] hover:to-[#181E2C] border-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.10),0_6px_16px_rgba(0,0,0,0.45)] text-zinc-100'
                                }`}
                              >
                                <span>Page suivante</span>
                                <ChevronRight className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        )}

                        {!loading && !error && pdfDoc && viewMode === 'continuous' && (
                          <div className="flex flex-col items-center gap-7">
                            {pageNumbers.map((pageNum) => (
                              <div
                                key={`${activeProject.id}-${docVersion}-${pageNum}`}
                                ref={(el) => {
                                  if (el) pageElementsRef.current.set(pageNum, el);
                                  else pageElementsRef.current.delete(pageNum);
                                }}
                                className="flex flex-col items-center scroll-mt-4"
                              >
                                <div
                                  className={`mb-2 flex items-center gap-2 text-[11px] font-mono tabular-nums ${
                                    isLight ? 'text-slate-500' : 'text-zinc-400'
                                  }`}
                                >
                                  <span>Page PDF {pageNum}</span>
                                  {isBuiltinReport && pageNum > 1 && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>Rapport p.{pageNum - 1}</span>
                                    </>
                                  )}
                                </div>
                                <div className={`${pdfPaperShadowClass} rounded-xs overflow-hidden`}>
                                  <PdfPageCanvas
                                    pdfDoc={pdfDoc}
                                    pageNumber={pageNum}
                                    sectionTitle={getSectionTitleForPdfPage(pageNum)}
                                    scale={scale}
                                    lazy
                                    onVisible={handleVisibleInContinuous}
                                    onPageDimensions={
                                      pageNum === 1 ? handlePageDimensions : undefined
                                    }
                                  />
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </main>

                    {notesDrawerOpen && (
                      <div className="absolute inset-0 z-30 flex justify-end">
                        <button
                          type="button"
                          aria-label="Fermer le panneau de révision"
                          onClick={() => setNotesDrawerOpen(false)}
                          className={`flex-1 backdrop-blur-[1px] ${
                            isLight ? 'bg-slate-900/20' : 'bg-black/50'
                          }`}
                        />
                        <div className="relative z-10 h-full">
                          <ReviewPanel
                            theme={workspaceTheme}
                            currentPage={currentPage}
                            sections={activeSections}
                            revisions={activeRevisions}
                            docVersion={docVersion}
                            notes={notes}
                            onAddNote={handleAddNote}
                            onToggleResolveNote={handleToggleResolveNote}
                            onDeleteNote={handleDeleteNote}
                            onSelectPage={(p) => {
                              goToPage(p);
                              setNotesDrawerOpen(false);
                            }}
                            onCloseMobile={() => setNotesDrawerOpen(false)}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
