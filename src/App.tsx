import { Toaster } from 'sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import Home from '@/pages/Home';

export default function App() {
  return (
    <TooltipProvider delayDuration={180}>
      <Toaster theme="light" position="bottom-right" richColors />
      <Home />
    </TooltipProvider>
  );
}
