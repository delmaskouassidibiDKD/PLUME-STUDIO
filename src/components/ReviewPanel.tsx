import { useState } from 'react';
import { Check, ClipboardCopy, Plus, Trash2, X } from 'lucide-react';
import {
  type AppliedRevision,
  type DocVersion,
  type ReportSection,
  type UserNote,
} from '../data/reportData';

import type { WorkspaceTheme } from '../types/studio';

interface ReviewPanelProps {
  theme?: WorkspaceTheme;
  currentPage: number;
  sections: ReportSection[];
  revisions: AppliedRevision[];
  docVersion: DocVersion;
  notes: UserNote[];
  onAddNote: (page: number, text: string) => void;
  onToggleResolveNote: (id: string) => void;
  onDeleteNote: (id: string) => void;
  onSelectPage: (page: number) => void;
  onCloseMobile?: () => void;
}

function getSectionLabelForPage(page: number, sections: ReportSection[]): string {
  let label = 'Page de garde';
  for (const section of sections) {
    if (section.pdfPage <= page) {
      label = section.title;
    } else {
      break;
    }
  }
  return label;
}

export function ReviewPanel({
  theme = 'dark',
  currentPage,
  sections,
  revisions,
  docVersion,
  notes,
  onAddNote,
  onToggleResolveNote,
  onDeleteNote,
  onSelectPage,
  onCloseMobile,
}: ReviewPanelProps) {
  const isLight = theme === 'light';
  const [draft, setDraft] = useState('');
  const [activeTab, setActiveTab] = useState<'demandes' | 'historique'>('historique');
  const [copied, setCopied] = useState(false);

  const openNotes = notes.filter((n) => !n.resolved);
  const currentSection = getSectionLabelForPage(currentPage, sections);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    onAddNote(currentPage, cleaned);
    setDraft('');
  };

  const handleCopyForChat = async () => {
    const targetNotes = openNotes.length > 0 ? openNotes : notes;
    if (targetNotes.length === 0) return;

    const sorted = [...targetNotes].sort((a, b) => a.pdfPage - b.pdfPage);
    const lines = [
      'Voici les modifications à appliquer sur mon rapport de stage :',
      ...sorted.map((item) => {
        const docPage = item.pdfPage > 1 ? ` (page rapport ${item.pdfPage - 1})` : '';
        return `- Page PDF ${item.pdfPage}${docPage} : ${item.text}`;
      }),
    ];

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback textarea selection if clipboard permission is blocked in sandbox
      const textarea = document.createElement('textarea');
      textarea.value = lines.join('\n');
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <aside
      className={`flex flex-col h-full w-[308px] shrink-0 transition-colors ${
        isLight
          ? 'bg-white border-l border-slate-200 text-slate-900 shadow-[-12px_0_32px_rgba(15,23,42,0.10)]'
          : 'bg-[#0D1119] border-l border-white/[0.09] text-[#E6E9F0] shadow-[-18px_0_42px_rgba(0,0,0,0.65)]'
      }`}
    >
      <div
        className={`p-3 border-b space-y-2.5 ${
          isLight ? 'border-slate-200' : 'border-white/[0.07]'
        }`}
      >
        <div className="flex items-center justify-between">
          <span
            className={`text-[11px] font-semibold uppercase tracking-[0.12em] ${
              isLight ? 'text-slate-500' : 'text-zinc-400'
            }`}
          >
            Révision en direct
          </span>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Fermer le panneau de révision"
              className={`p-1.5 rounded-lg transition-colors ${
                isLight
                  ? 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                  : 'text-zinc-400 hover:bg-white/[0.07] hover:text-white'
              }`}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div
          className={`grid grid-cols-2 gap-1 p-1 rounded-xl border ${
            isLight
              ? 'bg-slate-100 border-slate-200/80'
              : 'bg-[#090C12] border-white/[0.08]'
          }`}
        >
          <button
            type="button"
            onClick={() => setActiveTab('demandes')}
            className={`px-2 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap ${
              activeTab === 'demandes'
                ? isLight
                  ? 'bg-white text-slate-900 border border-slate-200 shadow-xs'
                  : 'bg-gradient-to-b from-[#1D2433] to-[#151A26] text-white border border-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            À modifier ({openNotes.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('historique')}
            className={`px-2 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap ${
              activeTab === 'historique'
                ? isLight
                  ? 'bg-white text-slate-900 border border-slate-200 shadow-xs'
                  : 'bg-gradient-to-b from-[#1D2433] to-[#151A26] text-white border border-white/[0.11] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                : isLight
                  ? 'text-slate-600 hover:text-slate-900'
                  : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Appliquées ({revisions.length})
          </button>
        </div>
      </div>

      {activeTab === 'demandes' ? (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Quick note form anchored to the current page */}
          <form
            onSubmit={handleSubmit}
            className={`p-3.5 border-b space-y-2.5 ${
              isLight ? 'border-slate-200' : 'border-white/[0.07]'
            }`}
          >
            <div className="flex items-baseline justify-between gap-2">
              <span
                className={`text-xs font-semibold ${
                  isLight ? 'text-slate-900' : 'text-white'
                }`}
              >
                Noter la page PDF{' '}
                <span
                  className={`font-mono tabular-nums ${
                    isLight ? 'text-sky-700' : 'text-cyan-300'
                  }`}
                >
                  {currentPage}
                </span>
              </span>
              {currentPage > 1 && (
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    isLight ? 'text-slate-400' : 'text-zinc-500'
                  }`}
                >
                  rap. p.{currentPage - 1}
                </span>
              )}
            </div>
            <p
              className={`text-[11px] truncate ${
                isLight ? 'text-slate-500' : 'text-zinc-400'
              }`}
              title={currentSection}
            >
              {currentSection}
            </p>
            <textarea
              rows={3}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Décrivez la correction souhaitée sur cette page (ex. corriger la date, changer le prix unitaire…)"
              className={`w-full px-3 py-2 text-xs rounded-xl resize-none focus:outline-none transition-colors border ${
                isLight
                  ? 'bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-sky-500'
                  : 'bg-[#121722] border-white/[0.10] text-zinc-100 placeholder:text-zinc-500 focus:border-cyan-400/50'
              }`}
            />
            <button
              type="submit"
              disabled={draft.trim().length === 0}
              className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl disabled:opacity-40 disabled:cursor-not-allowed transition-colors ${
                isLight
                  ? 'bg-slate-900 text-white hover:bg-slate-800 shadow-xs'
                  : 'bg-white text-[#0B0E14] hover:bg-zinc-100 shadow-[0_6px_16px_rgba(255,255,255,0.14)]'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter cette modification</span>
            </button>
          </form>

          {/* Saved notes list */}
          <div
            className={`flex-1 overflow-y-auto divide-y ${
              isLight ? 'divide-slate-100' : 'dark-scroll divide-white/[0.06]'
            }`}
          >
            {notes.length === 0 ? (
              <div className="p-5 text-center space-y-2">
                <p
                  className={`text-xs font-medium ${
                    isLight ? 'text-slate-800' : 'text-zinc-200'
                  }`}
                >
                  Aucune remarque enregistrée
                </p>
                <p
                  className={`text-xs leading-relaxed ${
                    isLight ? 'text-slate-500' : 'text-zinc-500'
                  }`}
                >
                  Parcourez le rapport, notez chaque passage à corriger ici ou piochez dans l’onglet « À vérifier ».
                </p>
              </div>
            ) : (
              notes.map((note) => {
                const isCurrent = note.pdfPage === currentPage;
                return (
                  <div
                    key={note.id}
                    className={`p-3 transition-colors ${
                      isCurrent
                        ? isLight
                          ? 'bg-sky-50'
                          : 'bg-cyan-400/10'
                        : isLight
                          ? 'hover:bg-slate-50'
                          : 'hover:bg-white/[0.04]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectPage(note.pdfPage)}
                        className={`font-mono text-[11px] font-semibold tabular-nums hover:underline ${
                          isLight ? 'text-sky-700' : 'text-cyan-300'
                        }`}
                      >
                        Page PDF {note.pdfPage}
                        {note.pdfPage > 1 ? ` · rap. ${note.pdfPage - 1}` : ''}
                      </button>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onToggleResolveNote(note.id)}
                          aria-label={note.resolved ? 'Rouvrir la note' : 'Marquer comme traitée'}
                          className={`px-2 py-0.5 text-[11px] font-medium rounded-md transition-colors ${
                            note.resolved
                              ? isLight
                                ? 'text-emerald-700 bg-emerald-100'
                                : 'text-emerald-300 bg-emerald-500/15'
                              : isLight
                                ? 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                                : 'text-zinc-400 hover:text-white hover:bg-white/[0.08]'
                          }`}
                        >
                          {note.resolved ? 'Fait' : 'Valider'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteNote(note.id)}
                          aria-label="Supprimer cette note"
                          className={`p-1 rounded-md transition-colors ${
                            isLight
                              ? 'text-slate-400 hover:text-red-600'
                              : 'text-zinc-500 hover:text-red-400'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <p
                      className={`mt-1.5 text-xs leading-relaxed ${
                        note.resolved
                          ? isLight
                            ? 'text-slate-400 line-through'
                            : 'text-zinc-500 line-through'
                          : isLight
                            ? 'text-slate-800'
                            : 'text-zinc-200'
                      }`}
                    >
                      {note.text}
                    </p>
                  </div>
                );
              })
            )}
          </div>

          {/* Copy summary footer */}
          {notes.length > 0 && (
            <div
              className={`p-3 border-t ${
                isLight
                  ? 'border-slate-200 bg-slate-50'
                  : 'border-white/[0.07] bg-[#0B0E16]'
              }`}
            >
              <button
                type="button"
                onClick={handleCopyForChat}
                className={`w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-xl border transition-all ${
                  isLight
                    ? 'bg-white hover:bg-slate-100 border-slate-200 text-slate-800'
                    : 'bg-gradient-to-b from-[#1A202D] to-[#121620] hover:from-[#222939] hover:to-[#171C28] border-white/[0.11] text-zinc-100'
                }`}
              >
                {copied ? (
                  <>
                    <Check
                      className={`w-3.5 h-3.5 ${
                        isLight ? 'text-emerald-600' : 'text-emerald-400'
                      }`}
                    />
                    <span className={isLight ? 'text-emerald-700' : 'text-emerald-300'}>
                      Liste copiée
                    </span>
                  </>
                ) : (
                  <>
                    <ClipboardCopy
                      className={`w-3.5 h-3.5 ${
                        isLight ? 'text-slate-500' : 'text-zinc-400'
                      }`}
                    />
                    <span>Copier mes demandes ({openNotes.length || notes.length})</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className={`flex-1 overflow-y-auto ${isLight ? '' : 'dark-scroll'}`}>
          {revisions.length === 0 ? (
            <div className="p-5 text-center space-y-2">
              <p
                className={`text-xs font-medium ${
                  isLight ? 'text-slate-800' : 'text-zinc-200'
                }`}
              >
                Document original (non modifié)
              </p>
              <p
                className={`text-xs leading-relaxed ${
                  isLight ? 'text-slate-500' : 'text-zinc-500'
                }`}
              >
                Basculez sur « Soutenance (40 p.) » ou « Complet (80 p.) » dans la barre d’outils pour consulter les versions modifiées et leur historique cliquable.
              </p>
            </div>
          ) : (
            <div className={`divide-y ${isLight ? 'divide-slate-100' : 'divide-white/[0.06]'}`}>
              {revisions.map((rev) => (
                <button
                  key={rev.id}
                  type="button"
                  onClick={() => onSelectPage(rev.pdfPage)}
                  className={`w-full p-3.5 text-left transition-colors ${
                    rev.pdfPage === currentPage
                      ? isLight
                        ? 'bg-sky-50'
                        : 'bg-cyan-400/10'
                      : isLight
                        ? 'hover:bg-slate-50'
                        : 'hover:bg-white/[0.04]'
                  }`}
                >
                  <div
                    className={`flex items-center justify-between text-[11px] ${
                      isLight ? 'text-slate-500' : 'text-zinc-400'
                    }`}
                  >
                    <span
                      className={`font-medium ${
                        docVersion === 'soutenance'
                          ? isLight
                            ? 'text-sky-700'
                            : 'text-cyan-300'
                          : isLight
                            ? 'text-emerald-700'
                            : 'text-emerald-300'
                      }`}
                    >
                      {rev.appliedAt}
                    </span>
                    <span
                      className={`font-mono tabular-nums ${
                        isLight ? 'text-slate-400' : 'text-zinc-500'
                      }`}
                    >
                      Page PDF {rev.pdfPage}
                    </span>
                  </div>
                  <p
                    className={`mt-1 text-xs font-semibold ${
                      isLight ? 'text-slate-900' : 'text-zinc-100'
                    }`}
                  >
                    {rev.title}
                  </p>
                  <p
                    className={`mt-1 text-xs leading-relaxed ${
                      isLight ? 'text-slate-600' : 'text-zinc-400'
                    }`}
                  >
                    {rev.description}
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </aside>
  );
}
