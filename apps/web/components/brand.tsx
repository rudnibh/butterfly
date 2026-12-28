import Link from 'next/link';
export function Butterfly({ size = 32 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 44 44" fill="none" aria-hidden="true"><g stroke="currentColor" strokeWidth="1.4"><path d="M22 22C15 3 2 6 5 17c2 6 10 5 17 5Zm0 0C29 3 42 6 39 17c-2 6-10 5-17 5Zm0 0C11 21 4 29 11 34c5 3 9-5 11-12Zm0 0c11-1 18 7 11 12-5 3-9-5-11-12Z"/><path d="m12 12 10 10 10-10M11 30l11-8 11 8M22 16v16"/></g><g fill="currentColor"><circle cx="12" cy="12" r="2"/><circle cx="32" cy="12" r="2"/><circle cx="22" cy="22" r="2.5"/></g></svg>;
}
export function Nav({ active }: { active?: string }) {
  return <header className="nav"><Link className="brand" href="/"><Butterfly/><span>BUTTERFLY</span></Link><nav aria-label="Main navigation"><Link data-active={active === 'explore'} href="/explore">Explore</Link><Link data-active={active === 'simulator'} href="/simulator">Simulator</Link><Link data-active={active === 'methodology'} href="/methodology">Methodology</Link><Link data-active={active === 'library'} href="/library">My experiments</Link></nav><span className="nav-tag">A LAB FOR POSSIBLE FUTURES</span></header>;
}
