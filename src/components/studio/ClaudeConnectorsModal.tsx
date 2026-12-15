import { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import {
  STUDIO_CONNECTORS,
  type ConnectorId,
  type CustomConnectorSpec,
} from '../../shared/models';
import {
  CLAUDE_DIRECTORY_CONNECTORS,
  filterClaudeDirectoryConnectors,
} from '../../shared/claudeData';

interface ClaudeConnectorsModalProps {
  open: boolean;
  onClose: () => void;
  directoryState: Record<string, boolean>;
  onToggleDirectoryConnector: (id: string, name: string) => void;
  activeConnectorIds: ConnectorId[];
  onToggleStudioConnector: (id: ConnectorId) => void;
  customConnectors: CustomConnectorSpec[];
  onToggleCustomConnector: (id: string) => void;
  onAddCustomConnector: (item: Omit<CustomConnectorSpec, 'id' | 'enabled'>) => void;
  onDeleteCustomConnector: (id: string) => void;
}

const CATEGORIES = [
  'Tous',
  ...Array.from(new Set(CLAUDE_DIRECTORY_CONNECTORS.map((c) => c.category))),
];

export function ClaudeConnectorsModal({
  open,
  onClose,
  directoryState,
  onToggleDirectoryConnector,
  activeConnectorIds,
  onToggleStudioConnector,
  customConnectors,
  onToggleCustomConnector,
  onAddCustomConnector,
  onDeleteCustomConnector,
}: ClaudeConnectorsModalProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [category, setCategory] = useState<string>('Tous');
  const [showCustomForm, setShowCustomForm] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customKind, setCustomKind] = useState<'url' | 'context'>('url');
  const [customValue, setCustomValue] = useState('');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 40);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const filteredDirectory = filterClaudeDirectoryConnectors(
    CLAUDE_DIRECTORY_CONNECTORS,
    category,
    searchQuery,
  );
  const connectedDirCount = Object.values(directoryState).filter(Boolean).length;
  const connectedCustomCount = customConnectors.filter((c) => c.enabled).length;
  const totalConnected = connectedDirCount + activeConnectorIds.length + connectedCustomCount;

  const handleSaveCustom = () => {
    const name = customName.trim();
    const val = customValue.trim();
    if (!name || !val) return;
    onAddCustomConnector({
      name,
      kind: customKind,
      targetUrl: customKind === 'url' ? val : undefined,
      instructions: customKind === 'context' ? val : undefined,
    });
    setCustomName('');
    setCustomValue('');
    setShowCustomForm(false);
  };

  return (
    <div
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Connecteurs"
        style={{
          backgroundColor: 'var(--cl-card)',
          color: 'var(--cl-text)',
          border: '1px solid var(--cl-line)',
        }}
        className="flex max-h-[86vh] w-full max-w-[560px] flex-col rounded-[18px] shadow-2xl"
      >
        <div className="flex items-center justify-between px-[18px] pt-4 pb-2">
          <h2 className="font-editorial text-[22px] font-normal">Connecteurs</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            style={{ color: 'var(--cl-muted)' }}
            className="grid h-[34px] w-[34px] place-items-center rounded-lg transition-colors hover:bg-[var(--cl-hover)] hover:text-[var(--cl-text)] cursor-pointer"
          >
            <X className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        </div>

        <div className="px-[18px] pt-1 pb-2">
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher un connecteur"
            aria-label="Rechercher un connecteur"
            style={{
              backgroundColor: 'var(--cl-bg)',
              borderColor: 'var(--cl-line)',
              color: 'var(--cl-text)',
            }}
            className="w-full rounded-[10px] border px-3 py-2 text-sm focus:border-[var(--cl-accent)] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5 px-[18px] pb-2">
          {CATEGORIES.map((cat) => {
            const active = cat === category;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                style={
                  active
                    ? {
                        backgroundColor: 'var(--cl-accent)',
                        borderColor: 'var(--cl-accent)',
                        color: '#ffffff',
                      }
                    : {
                        borderColor: 'var(--cl-line)',
                        color: 'var(--cl-muted)',
                      }
                }
                className="rounded-full border px-3 py-1 text-[13px] transition-colors hover:opacity-90 cursor-pointer whitespace-nowrap"
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto px-2.5 pb-3">
          {/* Active Studio Engine Connectors */}
          <div className="mb-2 border-b pb-2" style={{ borderColor: 'var(--cl-line)' }}>
            <p
              className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--cl-muted)' }}
            >
              Outils Claude & Workspace en direct
            </p>
            {STUDIO_CONNECTORS.map((sc) => {
              const isOn = activeConnectorIds.includes(sc.id);
              return (
                <div
                  key={sc.id}
                  className="flex items-center gap-3 rounded-[10px] p-2.5 transition-colors hover:bg-[var(--cl-hover)]"
                >
                  <div
                    style={{ backgroundColor: 'var(--cl-accent)' }}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-[9px] text-xs font-bold text-white"
                  >
                    {sc.label.slice(0, 1)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{sc.label}</p>
                    <p className="truncate text-[12.5px]" style={{ color: 'var(--cl-muted)' }}>
                      {sc.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-pressed={isOn}
                    aria-label={`${isOn ? 'Déconnecter' : 'Connecter'} ${sc.label}`}
                    onClick={() => onToggleStudioConnector(sc.id)}
                    style={
                      isOn
                        ? {
                            borderColor: 'var(--cl-line)',
                            color: 'var(--cl-text)',
                          }
                        : {
                            backgroundColor: 'var(--cl-accent)',
                            color: '#ffffff',
                          }
                    }
                    className={`rounded-[9px] px-3 py-1.5 text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      isOn ? 'border bg-transparent hover:bg-[var(--cl-hover)]' : 'hover:opacity-90'
                    }`}
                  >
                    {isOn ? 'Déconnecter' : 'Connecter'}
                  </button>
                </div>
              );
            })}
          </div>

          {/* 12 Directory Connectors from Reference HTML */}
          {filteredDirectory.length === 0 ? (
            <p className="p-5 text-sm" style={{ color: 'var(--cl-muted)' }}>
              Aucun résultat.
            </p>
          ) : (
            filteredDirectory.map((conn) => {
              const isOn = Boolean(directoryState[conn.id]);
              return (
                <div
                  key={conn.id}
                  className="flex items-center gap-3 rounded-[10px] p-2.5 transition-colors hover:bg-[var(--cl-hover)]"
                >
                  <div
                    style={{ backgroundColor: conn.colorHex }}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-[9px] text-sm font-bold text-white"
                  >
                    {conn.name[0]}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{conn.name}</p>
                    <p className="truncate text-[12.5px]" style={{ color: 'var(--cl-muted)' }}>
                      {conn.description}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-pressed={isOn}
                    aria-label={`${isOn ? 'Déconnecter' : 'Connecter'} ${conn.name}`}
                    onClick={() => onToggleDirectoryConnector(conn.id, conn.name)}
                    style={
                      isOn
                        ? {
                            borderColor: 'var(--cl-line)',
                            color: 'var(--cl-text)',
                          }
                        : {
                            backgroundColor: 'var(--cl-accent)',
                            color: '#ffffff',
                          }
                    }
                    className={`rounded-[9px] px-3 py-1.5 text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      isOn ? 'border bg-transparent hover:bg-[var(--cl-hover)]' : 'hover:opacity-90'
                    }`}
                  >
                    {isOn ? 'Déconnecter' : 'Connecter'}
                  </button>
                </div>
              );
            })
          )}

          {/* Custom URL / GitHub / Context Connectors */}
          <div className="mt-2 border-t pt-2.5" style={{ borderColor: 'var(--cl-line)' }}>
            <div className="flex items-center justify-between px-2.5 pb-1.5">
              <span
                className="text-[11px] font-semibold uppercase tracking-wider"
                style={{ color: 'var(--cl-muted)' }}
              >
                Connecteurs personnalisés ({customConnectors.length})
              </span>
              <button
                type="button"
                onClick={() => setShowCustomForm((prev) => !prev)}
                style={{ color: 'var(--cl-accent)' }}
                className="inline-flex items-center gap-1 text-xs font-semibold hover:underline cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{showCustomForm ? 'Annuler' : 'Ajouter un connecteur'}</span>
              </button>
            </div>

            {showCustomForm && (
              <div
                className="mx-2 mb-2 space-y-2 rounded-xl border p-3"
                style={{ borderColor: 'var(--cl-line)', backgroundColor: 'var(--cl-bg)' }}
              >
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Nom (ex: Mon dépôt GitHub)"
                    aria-label="Nom du connecteur personnalisé"
                    style={{
                      borderColor: 'var(--cl-line)',
                      backgroundColor: 'var(--cl-card)',
                      color: 'var(--cl-text)',
                    }}
                    className="h-9 rounded-lg border px-2.5 text-xs focus:outline-none"
                  />
                  <select
                    value={customKind}
                    onChange={(e) => setCustomKind(e.target.value as 'url' | 'context')}
                    aria-label="Type du connecteur personnalisé"
                    style={{
                      borderColor: 'var(--cl-line)',
                      backgroundColor: 'var(--cl-card)',
                      color: 'var(--cl-text)',
                    }}
                    className="h-9 rounded-lg border px-2.5 text-xs focus:outline-none"
                  >
                    <option value="url">URL / GitHub / API</option>
                    <option value="context">Contexte / Règles</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={customValue}
                  onChange={(e) => setCustomValue(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSaveCustom();
                    }
                  }}
                  placeholder={
                    customKind === 'url'
                      ? 'https://github.com/... ou https://api...'
                      : 'Règles ou documentation persistante…'
                  }
                  aria-label="Cible ou instructions du connecteur personnalisé"
                  style={{
                    borderColor: 'var(--cl-line)',
                    backgroundColor: 'var(--cl-card)',
                    color: 'var(--cl-text)',
                  }}
                  className="h-9 w-full rounded-lg border px-2.5 text-xs focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!customName.trim() || !customValue.trim()}
                  onClick={handleSaveCustom}
                  style={{ backgroundColor: 'var(--cl-accent)', color: '#ffffff' }}
                  className="w-full rounded-lg py-2 text-xs font-semibold disabled:opacity-45 cursor-pointer"
                >
                  Enregistrer le connecteur
                </button>
              </div>
            )}

            {customConnectors.map((conn) => (
              <div
                key={conn.id}
                className="flex items-center gap-3 rounded-[10px] p-2.5 transition-colors hover:bg-[var(--cl-hover)]"
              >
                <div
                  style={{ backgroundColor: 'var(--cl-accent)' }}
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-[9px] text-sm font-bold text-white"
                >
                  {conn.name[0]?.toUpperCase() || 'C'}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{conn.name}</p>
                  <p className="truncate text-[12.5px]" style={{ color: 'var(--cl-muted)' }}>
                    {conn.kind === 'url' ? conn.targetUrl : conn.instructions}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onToggleCustomConnector(conn.id)}
                    style={
                      conn.enabled
                        ? { borderColor: 'var(--cl-line)', color: 'var(--cl-text)' }
                        : { backgroundColor: 'var(--cl-accent)', color: '#ffffff' }
                    }
                    className={`rounded-[9px] px-3 py-1.5 text-[13px] font-medium cursor-pointer ${
                      conn.enabled ? 'border bg-transparent' : ''
                    }`}
                  >
                    {conn.enabled ? 'Déconnecter' : 'Connecter'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteCustomConnector(conn.id)}
                    aria-label={`Supprimer ${conn.name}`}
                    style={{ color: 'var(--cl-muted)' }}
                    className="grid h-8 w-8 place-items-center rounded-lg hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div
          className="border-t px-[18px] py-3 text-xs"
          style={{ borderColor: 'var(--cl-line)', color: 'var(--cl-muted)' }}
        >
          {totalConnected} connecté(s) · {CLAUDE_DIRECTORY_CONNECTORS.length + STUDIO_CONNECTORS.length}{' '}
          connecteurs intégrés + {customConnectors.length} personnalisé(s)
        </div>
      </div>
    </div>
  );
}
