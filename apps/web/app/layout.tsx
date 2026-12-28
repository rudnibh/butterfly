import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'BUTTERFLY — A lab for possible futures', description: 'One decision. A thousand possible futures. Explore a transparent, synthetic transport simulation.' };
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="en"><body>{children}</body></html>; }
