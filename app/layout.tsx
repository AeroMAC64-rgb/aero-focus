import './globals.css';
export const metadata = { title: 'Study Tracker', description: 'Pomodoro study tracking' };
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };
export default function L({ children }: { children: React.ReactNode }) {
  return <html lang="en" data-theme="dark"><body>{children}</body></html>;
}
