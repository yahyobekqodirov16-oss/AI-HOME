import { Download, Send, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { errorText } from '../api/client.js';
import { setInnerBack } from '../lib/panel.js';
import { loadPdf, openPdf, sendToBot, type PdfSource } from '../lib/pdf.js';
import { onWeb } from '../lib/web.js';
import { Button, Spinner } from './Button.js';
import { Problem } from './ui.js';

const MOST_WIDE = 1000;
/** Draws the pages itself: the browser inside Telegram cannot show a PDF. */
export function PdfView({ source }: { source: PdfSource }) {
  const [file, setFile] = useState<Blob | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [shape, setShape] = useState<[number, number][]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [sending, setSending] = useState<'no' | 'busy' | 'sent'>('no');
  const [round, setRound] = useState(0);
  const frame = useRef<HTMLElement>(null);
  const pages = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    let over = false;
    let made: PDFDocumentProxy | null = null;
    setProblem(null);
    (async () => {
      const blob = await loadPdf(source);
      const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist/legacy/build/pdf.mjs');
      GlobalWorkerOptions.workerSrc = worker;
      made = await getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
      if (over) return void made.destroy();
      const sizes: [number, number][] = [];
      for (let i = 1; i <= made.numPages; i++) {
        const { width: w, height: h } = (await made.getPage(i)).getViewport({ scale: 1 });
        sizes.push([w, h]);
      }
      if (over) return;
      setFile(blob);
      setShape(sizes);
      setPdf(made);
    })().catch((e: unknown) => !over && setProblem(errorText(e)));
    return () => {
      over = true;
      void made?.destroy();
    };
  }, [source, round]);
  useEffect(() => {
    const measure = () => setWidth(Math.min(MOST_WIDE, (pages.current?.clientWidth ?? 360) - 24));
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  useEffect(() => {
    const before = document.activeElement;
    frame.current?.focus({ preventScroll: true });
    const restore = setInnerBack(() => openPdf(null));
    return () => {
      restore();
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, []);

  function save() {
    if (!file) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = `${source.name}.pdf`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  }
  async function send() {
    setSending('busy');
    try {
      await sendToBot(source);
      setSending('sent');
    } catch (e) {
      setProblem(errorText(e));
      setSending('no');
    }
  }
  return (
    <section ref={frame} className="pdf-view" tabIndex={-1} role="dialog" aria-label={source.name} onKeyDown={(e) => e.key === 'Escape' && openPdf(null)}>
      <header className="pdf-top">
        <b>{source.name}</b>
        {pdf && <span className="muted">{pdf.numPages} bet</span>}
        <button type="button" className="round-button" aria-label="Yopish" onClick={() => openPdf(null)}>
          <X size={22} aria-hidden="true" />
        </button>
      </header>
      <div className="pdf-pages" ref={pages}>
        {problem && !pdf && (
          <div className="stack">
            <Problem text={problem} />
            <Button mode="soft" onClick={() => setRound(round + 1)}>
              Qayta urinish
            </Button>
          </div>
        )}
        {!problem && !pdf && (
          <div className="center" role="status">
            <div className="stack narrow centered">
              <Spinner />
              <p className="muted">PDF tayyorlanmoqda, bir daqiqagacha vaqt olishi mumkin.</p>
            </div>
          </div>
        )}
        {pdf && width > 0 && shape.map(([w, h], i) => <PdfPage key={i} pdf={pdf} number={i + 1} width={width} height={(width * h) / w} scale={width / w} />)}
      </div>
      {pdf && (
        <footer className="pdf-foot">
          {source.kind === 'buyurtma' ? (
            <span className="muted">Botda ham bor</span>
          ) : sending === 'sent' ? (
            <span className="muted">Botga yuborildi</span>
          ) : (
            <button type="button" className="chip with-icon" disabled={sending === 'busy'} onClick={() => void send()}>
              <Send size={16} aria-hidden="true" /> Botga yuborish
            </button>
          )}
          {problem && <span className="error">{problem}</span>}
          {/* Telegram's own window cannot save a file. */}
          {onWeb() && (
            <button type="button" className="chip with-icon" onClick={save}>
              <Download size={16} aria-hidden="true" /> Yuklab olish
            </button>
          )}
        </footer>
      )}
    </section>
  );
}

/** Drawn when it comes near and dropped when it is far: a phone has no memory for fifty pages. */
function PdfPage({ pdf, number, width, height, scale }: { pdf: PDFDocumentProxy; number: number; width: number; height: number; scale: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const eye = new IntersectionObserver(([seen]) => setNear(Boolean(seen?.isIntersecting)), { root: box.current?.parentElement ?? null, rootMargin: '900px 0px' });
    if (box.current) eye.observe(box.current);
    return () => eye.disconnect();
  }, []);
  useEffect(() => {
    if (!near || !box.current) return;
    const canvas = document.createElement('canvas');
    const sharp = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * sharp);
    canvas.height = Math.round(height * sharp);
    box.current.replaceChildren(canvas);
    let task: { cancel: () => void; promise: Promise<unknown> } | null = null;
    let over = false;
    void pdf
      .getPage(number)
      .then((page) => {
        if (over) return;
        task = page.render({ canvas, viewport: page.getViewport({ scale: scale * sharp }) });
        return task.promise;
      })
      .catch((e: unknown) => !over && console.error('PDF page failed:', number, e));
    return () => {
      over = true;
      task?.cancel();
      canvas.width = 0;
      canvas.remove();
    };
  }, [near, pdf, number, width, height, scale]);
  return <div ref={box} className="pdf-page" style={{ width, height }} role="img" aria-label={`${number}-bet`} />;
}
