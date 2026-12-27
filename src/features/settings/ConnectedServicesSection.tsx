import { useState } from 'react';
import { Button, Card, Modal } from '@/components/ui';
import { CONNECTED_SERVICES, type ConnectedServiceDefinition } from '@/data/demoSettings';

/**
 * Connected Services section: interface placeholders only. Neither external integration is
 * connected; activating Configure/Manage opens an honest explanation dialog.
 */
export function ConnectedServicesSection() {
  const [activeService, setActiveService] = useState<ConnectedServiceDefinition | null>(null);

  return (
    <Card
      as="section"
      id="sec-services"
      aria-labelledby="heading-services"
      padding="lg"
      className="flex scroll-mt-20 flex-col gap-5"
    >
      <div className="border-b border-outline-subtle pb-4">
        <h2
          id="heading-services"
          className="font-title text-title-md font-semibold text-on-surface"
        >
          Connected Services
        </h2>
        <p className="font-body text-body-sm text-on-surface-variant">
          External analysis and intelligence integrations (demonstration states only; no live
          external accounts connected).
        </p>
      </div>

      <div className="divide-y divide-outline-subtle rounded border border-outline">
        {CONNECTED_SERVICES.map((service) => (
          <div
            key={service.id}
            className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
          >
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-label text-label-md text-on-surface">{service.name}</span>
                <span className="rounded-sm border border-outline bg-surface-elevated px-2 py-0.5 font-label text-label-sm text-on-surface-variant">
                  {service.status}
                </span>
              </div>
              <p className="font-body text-body-sm text-on-surface-variant">{service.description}</p>
            </div>
            <Button
              id={`service-${service.id}-btn`}
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setActiveService(service)}
              className="shrink-0 max-lg:min-h-11"
            >
              {service.actionLabel}
            </Button>
          </div>
        ))}
      </div>

      <Modal
        open={activeService !== null}
        onClose={() => setActiveService(null)}
        title={activeService ? `${activeService.name} — Demonstration Preview` : undefined}
        description={activeService?.status}
        size="md"
        footer={
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => setActiveService(null)}
            className="max-lg:min-h-11"
          >
            Close
          </Button>
        }
      >
        <p className="font-body text-body-sm leading-relaxed text-on-surface">
          {activeService?.dialogBody}
        </p>
      </Modal>
    </Card>
  );
}
