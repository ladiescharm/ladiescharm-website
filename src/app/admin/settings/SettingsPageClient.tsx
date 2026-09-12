"use client";

import { Settings2, Truck, Megaphone, Plug } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { GeneralSettingsClient } from "./GeneralSettingsClient";
import { ShippingSettingsClient } from "./ShippingSettingsClient";
import { AnnouncementSettingsClient } from "./AnnouncementSettingsClient";
import { IntegrationsClient, type IntegrationStatuses } from "./IntegrationsClient";
import type { ShippingConfig } from "@/lib/shipping";
import type { AnnouncementConfig } from "@/lib/announcement";
import type { EmailToggles } from "@/lib/email/categories";
import type { DarazAskChannel } from "../actions";

export function SettingsPageClient({
  initialAutoBook,
  initialEmailToggles,
  initialShippingConfig,
  initialAnnouncementConfig,
  initialDarazAskChannel,
  initialIntegrations,
}: {
  initialAutoBook: boolean;
  initialEmailToggles: EmailToggles;
  initialShippingConfig: ShippingConfig;
  initialAnnouncementConfig: AnnouncementConfig;
  initialDarazAskChannel: DarazAskChannel;
  initialIntegrations: IntegrationStatuses;
}) {
  return (
    <Tabs defaultValue="general">
      <TabsList className="mb-2">
        <TabsTrigger value="general" className="gap-1.5">
          <Settings2 className="h-3.5 w-3.5" />
          General
        </TabsTrigger>
        <TabsTrigger value="shipping" className="gap-1.5">
          <Truck className="h-3.5 w-3.5" />
          Shipping
        </TabsTrigger>
        <TabsTrigger value="announcements" className="gap-1.5">
          <Megaphone className="h-3.5 w-3.5" />
          Announcements
        </TabsTrigger>
        <TabsTrigger value="integrations" className="gap-1.5">
          <Plug className="h-3.5 w-3.5" />
          Integrations
        </TabsTrigger>
      </TabsList>

      <TabsContent value="general">
        <GeneralSettingsClient initialAutoBook={initialAutoBook} initialEmailToggles={initialEmailToggles} initialDarazAskChannel={initialDarazAskChannel} />
      </TabsContent>

      <TabsContent value="shipping">
        <ShippingSettingsClient initialConfig={initialShippingConfig} />
      </TabsContent>

      <TabsContent value="announcements">
        <AnnouncementSettingsClient initialConfig={initialAnnouncementConfig} />
      </TabsContent>

      <TabsContent value="integrations">
        <IntegrationsClient initialStatuses={initialIntegrations} />
      </TabsContent>
    </Tabs>
  );
}
