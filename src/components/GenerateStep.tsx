import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { GeneratedBundle } from '@/core/types';
import { scienceEngine } from '@/services/engine';
import { toast } from 'sonner';

interface GenerateStepProps {
  bundle: GeneratedBundle | null;
}

export function GenerateStep({ bundle }: GenerateStepProps) {
  const [selectedFile, setSelectedFile] = useState<string>('scf.in');
  const [copied, setCopied] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [zipping, setZipping] = useState(false);

  if (!bundle) {
    return (
      <section className="specimen-plate p-6 space-y-4">
        <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[var(--color-ink-primary)] leading-tight">
          Input Files
        </h2>
        <div className="py-10 px-6 text-center rounded-[var(--radius-control)] bg-[var(--color-surface-recessed)]">
          <p className="font-serif text-[14px] text-[var(--color-ink-secondary)]">
            Click{' '}
            <span className="font-sans font-semibold text-[var(--color-ink-primary)]">
              Generate QE Input Files
            </span>{' '}
            to assemble your runnable Quantum ESPRESSO bundle.
          </p>
        </div>
      </section>
    );
  }

  const activeFile = bundle.files.find((f) => f.filename === selectedFile) ?? bundle.files[0];
  const runCmd = `chmod +x *.sh && ./download_pp.sh && NP=4 ./run.sh`;

  const handleDownloadZip = async () => {
    setZipping(true);
    try {
      const blob = await scienceEngine.exportZip(bundle);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${bundle.prefix}_qe_bundle.zip`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Downloaded ${bundle.prefix}_qe_bundle.zip`);
    } finally {
      setZipping(false);
    }
  };

  const handleDownloadSingle = () => {
    if (!activeFile) return;
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopy = async () => {
    if (!activeFile) return;
    await navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleCopyCmd = async () => {
    await navigator.clipboard.writeText(runCmd);
    setCopiedCmd(true);
    toast.success('Copied run command');
    setTimeout(() => setCopiedCmd(false), 1500);
  };

  return (
    <section className="specimen-plate p-6 space-y-5">
      <div className="flex items-baseline justify-between gap-3 flex-wrap">
        <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[var(--color-ink-primary)] leading-tight">
          Input Files
        </h2>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            title="Copy active file"
            className="zurich-btn-secondary h-8 px-3 text-[12px] font-medium inline-flex items-center gap-1.5"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[var(--color-success)]" strokeWidth={1.8} />
            ) : (
              <Copy className="h-3.5 w-3.5 text-[var(--color-ink-secondary)]" strokeWidth={1.5} />
            )}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={handleDownloadSingle}
            title={`Download ${activeFile?.filename}`}
            aria-label={`Download ${activeFile?.filename}`}
            className="zurich-btn-secondary h-8 w-8 inline-flex items-center justify-center"
          >
            <Download className="h-3.5 w-3.5 text-[var(--color-ink-secondary)]" strokeWidth={1.5} />
          </button>
          <button
            type="button"
            onClick={handleDownloadZip}
            disabled={zipping}
            className="zurich-btn-primary h-8 px-4 text-[12px] font-semibold"
          >
            {zipping ? 'Zipping…' : 'Download .zip'}
          </button>
        </div>
      </div>

      {/* Crisp Architectural File Tabs */}
      <div
        role="tablist"
        aria-label="Generated QE files"
        className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--color-hairline)]"
      >
        {bundle.files.map((file) => {
          const active = activeFile?.filename === file.filename;
          return (
            <button
              key={file.filename}
              type="button"
              role="tab"
              aria-selected={active}
              data-active={active}
              onClick={() => setSelectedFile(file.filename)}
              className="zurich-tab pb-2 text-[12px] font-mono font-medium"
            >
              {file.filename}
            </button>
          );
        })}
      </div>

      {activeFile && (
        <pre className="rounded-[var(--radius-control)] bg-[var(--color-surface-recessed)] p-4 text-[12px] font-mono tabular-nums text-[var(--color-ink-primary)] overflow-x-auto max-h-64 overflow-y-auto leading-relaxed">
          {activeFile.content}
        </pre>
      )}

      {/* 1-Line Cluster Command */}
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-[var(--radius-control)] bg-[var(--color-surface-recessed)] border border-[var(--color-hairline)]">
        <code className="text-[12px] font-mono text-[var(--color-ink-primary)] truncate">$ {runCmd}</code>
        <button
          type="button"
          onClick={handleCopyCmd}
          className="text-[12px] font-medium text-[var(--color-accent)] hover:underline underline-offset-4 shrink-0"
        >
          {copiedCmd ? 'Copied' : 'Copy'}
        </button>
      </div>
    </section>
  );
}
