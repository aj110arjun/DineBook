import AdminLayout from "../../components/admin/AdminLayout.jsx";
import CampaignManager from "../../components/campaigns/CampaignManager.jsx";

export default function AdminCampaignsPage() {
  return (
    <AdminLayout title="Campaigns" activePath="/admin/campaigns">
      <CampaignManager scope="admin" />
    </AdminLayout>
  );
}
