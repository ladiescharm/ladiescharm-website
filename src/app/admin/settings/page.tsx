import { getPostExShippingConfig, getAutoBookPostExSetting, getEmailTogglesSetting, getAnnouncementConfig, getDarazAskChannelSetting, getIntegrationStatuses } from "../actions";
import { SettingsPageClient } from "./SettingsPageClient";

export default async function AdminSettingsPage() {
  const [shippingConfig, autoBook, emailToggles, announcementConfig, darazAskChannel, integrations] = await Promise.all([
    getPostExShippingConfig(),
    getAutoBookPostExSetting(),
    getEmailTogglesSetting(),
    getAnnouncementConfig(),
    getDarazAskChannelSetting(),
    getIntegrationStatuses(),
  ]);

  return (
    <div className="px-6 py-8 md:px-10 md:py-10 max-w-4xl mx-auto space-y-8">
      <div className="pb-6 border-b border-border">
        <h1 className="text-xl font-semibold text-foreground">Settings</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Store-wide configuration — order fulfillment behavior, PostEx delivery
          zones, weight-based rates, fuel surcharge, packaging, and provincial tax.
        </p>
      </div>

      <SettingsPageClient
        initialAutoBook={autoBook}
        initialEmailToggles={emailToggles}
        initialShippingConfig={shippingConfig}
        initialAnnouncementConfig={announcementConfig}
        initialDarazAskChannel={darazAskChannel}
        initialIntegrations={integrations}
      />
    </div>
  );
}
