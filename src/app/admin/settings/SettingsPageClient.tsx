"use client";

import { Tabs, TabsContent } from "@/components/ui/tabs";
import { GeneralSettingsClient } from "./GeneralSettingsClient";
import { ShippingSettingsClient } from "./ShippingSettingsClient";
import { AnnouncementSettingsClient } from "./AnnouncementSettingsClient";
import { HeroSlidesSettingsClient } from "./HeroSlidesSettingsClient";
import { IntegrationsClient } from "./IntegrationsClient";
import type { ShippingConfig } from "@/lib/shipping";
import type { AnnouncementConfig } from "@/lib/announcement";
import type { EmailToggles } from "@/lib/email/categories";
import type { HeroSlideConfig } from "@/lib/hero-slides";
import type { DarazAskChannel, HeroProductOption } from "../actions";

const TABS = ["general", "shipping", "announcements", "hero", "integrations"] as const;
type SettingsTab = (typeof TABS)[number];

export function SettingsPageClient({
  tab,
  initialAutoBook,
  initialEmailToggles,
  initialShippingConfig,
  initialAnnouncementConfig,
  initialDarazAskChannel,
  initialPackingCharge,
  initialHeroSlides,
  heroProductOptions,
}: {
  tab?: string;
  initialAutoBook: boolean;
  initialEmailToggles: EmailToggles;
  initialShippingConfig: ShippingConfig;
  initialAnnouncementConfig: AnnouncementConfig;
  initialDarazAskChannel: DarazAskChannel;
  initialPackingCharge: number;
  initialHeroSlides: HeroSlideConfig[];
  heroProductOptions: HeroProductOption[];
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

      <TabsContent value="hero">
        <HeroSlidesSettingsClient initialSlides={initialHeroSlides} products={heroProductOptions} />
      </TabsContent>

      <TabsContent value="integrations">
        <IntegrationsClient />
      </TabsContent>
    </Tabs>
  );
}
