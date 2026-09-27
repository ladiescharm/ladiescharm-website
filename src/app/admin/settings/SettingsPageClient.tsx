"use client";

import { Tabs, TabsContent } from "@/components/ui/tabs";
import { GeneralSettingsClient } from "./GeneralSettingsClient";
import { ShippingSettingsClient } from "./ShippingSettingsClient";
import { AnnouncementSettingsClient } from "./AnnouncementSettingsClient";
import { IntegrationsClient } from "./IntegrationsClient";
import type { ShippingConfig } from "@/lib/shipping";
import type { AnnouncementConfig } from "@/lib/announcement";
import type { EmailToggles } from "@/lib/email/categories";
import type { DarazAskChannel } from "../actions";

const TABS = ["general", "shipping", "announcements", "integrations"] as const;
type SettingsTab = (typeof TABS)[number];

export function SettingsPageClient({
  tab,
  initialAutoBook,
  initialEmailToggles,
  initialShippingConfig,
  initialAnnouncementConfig,
  initialDarazAskChannel,
  initialPackingCharge,
}: {
  tab?: string;
  initialAutoBook: boolean;
  initialEmailToggles: EmailToggles;
  initialShippingConfig: ShippingConfig;
  initialAnnouncementConfig: AnnouncementConfig;
  initialDarazAskChannel: DarazAskChannel;
  initialPackingCharge: number;
}) {
  // Sub-entry lives in the sidebar now; unknown/absent values fall back to General.
  const active = (TABS as readonly string[]).includes(tab ?? "") ? (tab as SettingsTab) : "general";

  return (
    <Tabs value={active}>
      <TabsContent value="general">
        <GeneralSettingsClient initialAutoBook={initialAutoBook} initialEmailToggles={initialEmailToggles} initialDarazAskChannel={initialDarazAskChannel} initialPackingCharge={initialPackingCharge} />
      </TabsContent>

      <TabsContent value="shipping">
        <ShippingSettingsClient initialConfig={initialShippingConfig} />
      </TabsContent>

      <TabsContent value="announcements">
        <AnnouncementSettingsClient initialConfig={initialAnnouncementConfig} />
      </TabsContent>

      <TabsContent value="integrations">
        <IntegrationsClient />
      </TabsContent>
    </Tabs>
  );
}
