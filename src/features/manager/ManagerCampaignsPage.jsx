/** Manager page for managing the restaurant's campaigns. */

import ManagerLayout from "../../components/manager/ManagerLayout.jsx";
import CampaignManager from "../../components/campaigns/CampaignManager.jsx";

/** Manager campaigns page. */
export default function ManagerCampaignsPage() {
  return (
    <ManagerLayout title="Campaigns">
      <CampaignManager scope="manager" />
    </ManagerLayout>
  );
}
