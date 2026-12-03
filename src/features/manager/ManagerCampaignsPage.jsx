import ManagerLayout from "../../components/manager/ManagerLayout.jsx";
import CampaignManager from "../../components/campaigns/CampaignManager.jsx";

export default function ManagerCampaignsPage() {
  return (
    <ManagerLayout title="Campaigns">
      <CampaignManager scope="manager" />
    </ManagerLayout>
  );
}
