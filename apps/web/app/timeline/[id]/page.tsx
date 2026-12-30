import TimelineExplorer from '@/components/timeline/timeline-explorer';

export default async function TimelinePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TimelineExplorer experimentId={id} />;
}
