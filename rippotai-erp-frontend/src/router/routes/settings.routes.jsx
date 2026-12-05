import SettingsLayout from "@/layouts/SettingsLayout";
import ProfileSettings from "@/pages/settings/ProfileSettings";
import SecuritySettings from "@/pages/settings/SecuritySettings";
import MyApprovals from '@/pages/approvals/MyApprovals';
import EstimateSignature from '@/pages/settings/EstimateSignature';
import IntegrationSettings from "../../pages/settings/IntegrationSettings";

export const settingsRoutes = [
  {
    type: "layout",
    path: "/settings",
    layout: SettingsLayout,
    children: [
      { index: true, element: <ProfileSettings /> },
      { path: "security", element: <SecuritySettings /> },
      { path: 'my-approvals', element: <MyApprovals /> },
      { path: 'my-approvals/estimate-signature', element: <EstimateSignature /> },
      { path: "connectors", element: <IntegrationSettings /> },
    ],
  },
];
