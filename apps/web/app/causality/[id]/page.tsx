import RippleExplorer from '@/components/graphs/ripple-explorer';

export default async function CausalityPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <RippleExplorer experimentId={id} />;
}
