import { Toaster } from 'sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import Home from '@/pages/Home';

export default function App() {
  return (
    <TooltipProvider delayDuration={180}>
      <Toaster
        theme="light"
        position="bottom-right"
        toastOptions={{
          style: {
            borderRadius: 'var(--radius-control)',
            border: '1px solid var(--color-hairline-strong)',
            background: 'var(--color-surface)',
            color: 'var(--color-ink-primary)',
            boxShadow: 'none',
            fontFamily: 'var(--font-heading)',
            fontSize: '13px',
          },
        }}
      />
      <Home />
    </TooltipProvider>
  );
}
