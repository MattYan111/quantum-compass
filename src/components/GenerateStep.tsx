import { useState } from 'react';
import { Check, Copy, Download } from 'lucide-react';
import { GeneratedBundle } from '@/core/types';
import { scienceEngine } from '@/services/engine';
import { cn } from '@/lib/utils';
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
      <section className="apple-card p-6 space-y-4">
        <div>
          <span className="text-[11px] font-medium text-[#86868b] tracking-[0.04em] uppercase">Step 3</span>
          <h2 className="text-[20px] font-semibold tracking-[-0.022em] text-[#1d1d1f] leading-tight mt-0.5">
            Input Files
          </h2>
        </div>
        <div className="py-10 text-center text-[13px] text-[#86868b] rounded-2xl bg-[#f5f5f7]">
          Click <span className="text-[#1d1d1f] font-medium">Generate QE Input Files</span> to create your runnable bundle.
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
    <section className="apple-card p-6 space-y-4">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div>
          <span className="text-[11px] font-medium text-[#86868b] tracking-[0.04em] uppercase">Step 3</span>
          <h2 className="text-[20px] font-semibold tracking-[-0.022em] text-[#1d1d1f] leading-tight mt-0.5">
            Input Files
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            title="Copy active file"
            className="h-8 px-3 rounded-full border border-[#d2d2d7] bg-white hover:bg-[#f5f5f7] text-[12px] font-medium text-[#1d1d1f] inline-flex items-center gap-1.5 transition-colors"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#248a3d]" /> : <Copy className="h-3.5 w-3.5 text-[#6e6e73]" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
          <button
            type="button"
            onClick={handleDownloadSingle}
            title={`Download ${activeFile?.filename}`}
            className="h-8 w-8 rounded-full border border-[#d2d2d7] bg-white hover:bg-[#f5f5f7] text-[#1d1d1f] inline-flex items-center justify-center transition-colors"
          >
            <Download className="h-3.5 w-3.5 text-[#6e6e73]" />
          </button>
          <button
            type="button"
            onClick={handleDownloadZip}
            disabled={zipping}
            className="h-8 px-4 rounded-full bg-[#0071e3] hover:bg-[#0077ed] text-white text-[12px] font-medium transition-colors disabled:opacity-60"
          >
            {zipping ? 'Zipping…' : 'Download .zip'}
          </button>
        </div>
      </div>

      {/* Clean File Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {bundle.files.map((file) => {
          const active = activeFile?.filename === file.filename;
          return (
            <button
              key={file.filename}
              type="button"
              onClick={() => setSelectedFile(file.filename)}
              className={cn(
                'px-3 py-1 rounded-full text-[12px] font-mono transition-colors',
                active
                  ? 'bg-[#1d1d1f] text-white font-medium'
                  : 'bg-[#f5f5f7] text-[#6e6e73] hover:bg-[#e8e8ed] hover:text-[#1d1d1f]'
              )}
            >
              {file.filename}
            </button>
          );
        })}
      </div>

      {activeFile && (
        <pre className="rounded-2xl bg-[#f5f5f7] p-4 text-[12px] font-mono text-[#1d1d1f] overflow-x-auto max-h-60 overflow-y-auto leading-relaxed">
          {activeFile.content}
        </pre>
      )}

      {/* 1-Line Cluster Command */}
      <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-[#f5f5f7]">
        <code className="text-[11px] font-mono text-[#1d1d1f] truncate">$ {runCmd}</code>
        <button
          type="button"
          onClick={handleCopyCmd}
          className="text-[12px] font-medium text-[#0071e3] hover:underline shrink-0"
        >
          {copiedCmd ? 'Copied' : 'Copy'}
        </button>
      </div>
    </section>
  );
}
