import { getPostExShippingConfig, getAutoBookPostExSetting, getEmailTogglesSetting, getAnnouncementConfig, getDarazAskChannelSetting } from "../actions";
import { AdminPageHeader } from "@/components/admin/page-header";
import { SettingsPageClient } from "./SettingsPageClient";

export default async function AdminSettingsPage() {
  const [shippingConfig, autoBook, emailToggles, announcementConfig, darazAskChannel] = await Promise.all([
    getPostExShippingConfig(),
    getAutoBookPostExSetting(),
    getEmailTogglesSetting(),
    getAnnouncementConfig(),
    getDarazAskChannelSetting(),
  ]);

  return (
    <div className="px-6 py-8 md:px-10 md:py-10 max-w-4xl mx-auto space-y-8">
      <AdminPageHeader
        title="Settings"
        subtitle="Store-wide configuration — order fulfillment behavior, PostEx delivery zones, weight-based rates, fuel surcharge, packaging, and provincial tax."
      />

      <SettingsPageClient
        initialAutoBook={autoBook}
        initialEmailToggles={emailToggles}
        initialShippingConfig={shippingConfig}
        initialAnnouncementConfig={announcementConfig}
        initialDarazAskChannel={darazAskChannel}
      />
    </div>
  );
}
