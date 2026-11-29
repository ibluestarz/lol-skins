import { useEffect, useId, useMemo, useState } from 'react';
import { Dialog, DialogHeader } from '../components/Dialog.tsx';
import type { Catalog, Draft } from '../domain/index.ts';
import { exportModel } from '../export/model.ts';
import { useToast } from '../feedback/context.ts';

interface ExportDialogProps {
  open: boolean;
  /** Brouillon au moment de l'ouverture : l'image ne change pas pendant que le dialogue est ouvert. */
  draft: Draft;
  catalog: Catalog;
  onClose: () => void;
}

type State =
  | { readonly kind: 'loading'; readonly done: number; readonly total: number }
  | { readonly kind: 'ready'; readonly png: Blob; readonly url: string; readonly failed: number; readonly canvas: HTMLCanvasElement; readonly size: { width: number; height: number } }
  | { readonly kind: 'error'; readonly message: string };

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10_000);
}

const canCopy = (): boolean => typeof ClipboardItem !== 'undefined' && 'clipboard' in navigator && typeof navigator.clipboard.write === 'function';
const canShare = (file: File): boolean => typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

/**
 * Remonté à chaque ouverture (`key` dans EditorDialogs) : l'état part toujours de « Preparing your image… ».
 * « Export » (T16) : aperçu de l'image de la tier list, puis PNG, PDF, copie dans le presse-papiers et, sur mobile,
 * partage natif (enregistrer dans Photos sur iPhone). Le rendu (canvas) est chargé à la demande.
 */
export function ExportDialog({ open, draft, catalog, onClose }: ExportDialogProps) {
  const titleId = useId();
  const toast = useToast();
  const [state, setState] = useState<State>({ kind: 'loading', done: 0, total: 0 });
  const model = useMemo(() => exportModel(catalog, draft, window.location.host), [catalog, draft]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    let url: string | null = null;
    void (async () => {
      try {
        const { renderExport, canvasBlob } = await import('../export/render.ts');
        const result = await renderExport(model, {
          signal: controller.signal,
          onProgress: (done, total) => {
            setState({ kind: 'loading', done, total });
          },
        });
        const png = await canvasBlob(result.canvas, 'image/png');
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(png);
        setState({ kind: 'ready', png, url, failed: result.failed, canvas: result.canvas, size: { width: result.width, height: result.height } });
      } catch (err) {
        if (controller.signal.aborted) return;
        setState({ kind: 'error', message: err instanceof Error ? err.message : 'The image could not be created.' });
      }
    })();
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [open, model]);

  const name = model.fileStem;
  const ready = state.kind === 'ready' ? state : null;
  const file = ready ? new File([ready.png], `${name}.png`, { type: 'image/png' }) : null;

  const savePng = () => {
    if (!ready) return;
    download(ready.png, `${name}.png`);
    toast({ id: 'export', message: 'PNG downloaded.' });
  };

  const savePdf = async () => {
    if (!ready) return;
    try {
      const [{ canvasBlob }, { jpegToPdf }] = await Promise.all([import('../export/render.ts'), import('../export/pdf.ts')]);
      const jpeg = new Uint8Array(await (await canvasBlob(ready.canvas, 'image/jpeg', 0.92)).arrayBuffer());
      const pdf = jpegToPdf(jpeg, { width: ready.canvas.width, height: ready.canvas.height }, ready.size, `${model.heading} — League of Skins`);
      download(new Blob([pdf], { type: 'application/pdf' }), `${name}.pdf`);
      toast({ id: 'export', message: 'PDF downloaded.' });
    } catch {
      toast({ id: 'export', message: 'The PDF could not be created. Download the PNG instead.' });
    }
  };

  const copy = async () => {
    if (!ready) return;
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': ready.png })]);
      toast({ id: 'export', message: 'Image copied. Paste it anywhere.' });
    } catch {
      toast({ id: 'export', message: 'Copy was blocked by the browser. Download the PNG instead.' });
    }
  };

  const share = async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file], title: model.heading });
    } catch (err) {
      // Annulation par le joueur : rien à dire.
      if ((err as DOMException | null)?.name !== 'AbortError') toast({ id: 'export', message: 'Sharing failed. Download the PNG instead.' });
    }
  };

  const status =
    state.kind === 'loading'
      ? state.total > 0
        ? `Preparing your image… ${state.done} of ${state.total} artworks`
        : 'Preparing your image…'
      : state.kind === 'error'
        ? `The image could not be created. ${state.message}`
        : state.failed > 0
          ? `Image ready. ${state.failed} ${state.failed === 1 ? 'artwork was' : 'artworks were'} unavailable and shows initials instead.`
          : 'Image ready.';

  return (
    <Dialog open={open} onClose={onClose} labelledBy={titleId} className="is-export">
      <DialogHeader titleId={titleId} title="Export tier list" onClose={onClose}>
        <p className="los-muted los-export-sub">
          {model.ranked} ranked {model.ranked === 1 ? 'card' : 'cards'} · Unranked cards are not included
        </p>
      </DialogHeader>
      <div className={ready ? 'los-export-preview is-ready' : 'los-export-preview'} aria-busy={state.kind === 'loading'}>
        {ready ? (
          <img src={ready.url} alt={`Preview of the exported image: ${model.heading}${model.subheading ? `, ${model.subheading}` : ''}`} />
        ) : (
          <span className="los-export-wait" aria-hidden="true">
            {state.kind === 'loading' && state.total > 0 && <span style={{ width: `${Math.round((state.done / state.total) * 100)}%` }} />}
          </span>
        )}
      </div>
      <p className={state.kind === 'error' ? 'los-note los-export-status is-error' : 'los-note los-export-status'} role="status">
        {status}
      </p>
      <div className="los-actions">
        <button type="button" className="los-btn los-btn-primary" data-autofocus aria-disabled={!ready || undefined} onClick={savePng}>
          Download PNG
        </button>
        <button type="button" className="los-btn" aria-disabled={!ready || undefined} onClick={() => void savePdf()}>
          Download PDF
        </button>
        {canCopy() && (
          <button type="button" className="los-btn" aria-disabled={!ready || undefined} onClick={() => void copy()}>
            Copy image
          </button>
        )}
        {file && canShare(file) && (
          <button type="button" className="los-btn" onClick={() => void share()}>
            Share…
          </button>
        )}
      </div>
    </Dialog>
  );
}
