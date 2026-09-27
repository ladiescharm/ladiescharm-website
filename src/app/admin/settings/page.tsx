import { getPostExShippingConfig, getAutoBookPostExSetting, getEmailTogglesSetting, getAnnouncementConfig, getDarazAskChannelSetting, getPackingChargeSetting } from "../actions";
import { AdminPageHeader } from "@/components/admin/page-header";
import { SettingsPageClient } from "./SettingsPageClient";

export default async function AdminSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;

  const [shippingConfig, autoBook, emailToggles, announcementConfig, darazAskChannel, packingCharge] = await Promise.all([
    getPostExShippingConfig(),
    getAutoBookPostExSetting(),
    getEmailTogglesSetting(),
    getAnnouncementConfig(),
    getDarazAskChannelSetting(),
    getPackingChargeSetting(),
  ]);

  return (
    <div className="flex min-h-dvh flex-col">
      <AdminPageHeader
        title="Settings"
        subtitle="Store-wide configuration — order fulfillment behavior, PostEx delivery zones, weight-based rates, fuel surcharge, packaging, and provincial tax."
      />

      <div className="px-6 py-8 md:px-8">
      <SettingsPageClient
        tab={tab}
        initialAutoBook={autoBook}
        initialEmailToggles={emailToggles}
        initialShippingConfig={shippingConfig}
        initialAnnouncementConfig={announcementConfig}
        initialDarazAskChannel={darazAskChannel}
        initialPackingCharge={packingCharge}
      />
      </div>
    </div>
  );
}
