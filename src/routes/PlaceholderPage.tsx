import { Card, PageHeader } from '@/components/ui';

export interface PlaceholderPageProps {
  title: string;
}

/**
 * Minimal temporary placeholder used to verify the shell in Phase 03.
 * Individual page content is built in later phases.
 */
export default function PlaceholderPage({ title }: PlaceholderPageProps) {
  return (
    <>
      <PageHeader
        title={title}
        description="Shell placeholder. Screen content will be implemented in a later phase."
      />
      <Card padding="lg" className="flex flex-col gap-gutter-sm">
        <p className="font-title text-title-sm text-on-surface">Application shell verification</p>
        <p className="font-body text-body-md text-on-surface-variant">
          This temporary route confirms the sidebar, top bar, and content frame. All data in this
          build is synthetic demonstration data. No backend services are connected.
        </p>
      </Card>
    </>
  );
}
