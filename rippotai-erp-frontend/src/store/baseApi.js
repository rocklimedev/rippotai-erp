import { getSessionToken, clearStoredSession } from '../lib/session';
import { exportAwareFetch } from '../lib/export-fetch';
import { withSessionExpiry } from '../lib/authenticated-fetch';
import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { API_URL } from "../lib/config";

const rawBaseQuery = fetchBaseQuery({
  baseUrl: API_URL,
  fetchFn: exportAwareFetch,
  credentials: "omit",
  prepareHeaders: (headers) => {
    const cdnToken = import.meta.env.VITE_CDN_TOKEN;
    if (cdnToken) {
      headers.set("x-cdn-secret", cdnToken);
    }

    return headers;
  },
});

export const baseQueryWithReauth = withSessionExpiry(rawBaseQuery, {
  getToken: getSessionToken,
  clearSession: clearStoredSession,
});

// -------------------------------
// SINGLE BASE API
// -------------------------------
// Every feature file (auth, boq, brief, calendar, etc.) should use
// `baseApi.injectEndpoints({...})` instead of calling `createApi` again.
// This keeps one shared reducer/cache/middleware instead of one per feature.
export const baseApi = createApi({
  reducerPath: "baseApi",
  baseQuery: async (args, api, extraOptions) => {
    const result = await baseQueryWithReauth(args, api, extraOptions);
    const method = typeof args === 'object' ? args.method?.toUpperCase() : undefined;
    if (!result.error && api.type === 'mutation' && method && method !== 'GET') {
      api.dispatch(baseApi.util.invalidateTags([{ type: 'Dashboard', id: 'FEED' }]));
    }
    return result;
  },
  tagTypes: [
    "AdminDpr",
    "MaterialProcurement",
    "VisitStages",
    "QualityChecklists",
    "SnagLists",
    "DocumentWorkspace",
    // auth
    "AuthUser",
    "AuthTokens",
    "VerificationTokens",
    "AuthConnectors",
    // rbac
    "Rbac",
    "Roles",
    "Permissions",
    "RolePermissions",
    "Apps",
    "RoleApps",
    "MaterialRequirement",
    // users
    "Users",
    // vendors
    "Vendors",
    "VendorCategories",
    "BusinessTypes",
    "VendorSummary",
    "ProjectPlanner",
    "SavedSearches",
    "ProjectLocation",
    "VendorDashboard",
    // notifications
    "Notifications",
    // activity logs
    "ActivityLogs",
    // projects
    "Projects",
    "ProjectStatus",
    "ProjectPhases",
    "Milestones",
    "Activity",
    // settings
    "Settings",
    "ContractTemplates",
    "Automation",
    "ProjectBriefs",
    // reports
    "Reports",
    // user signatures
    "UserSignature",
    // unit
    "Unit",
    // project types
    "ProjectTypes",
    // clients
    "Clients",
    // boq
    "BOQ",
    "BOQ_TEMPLATE",
    "BOQ_ACTIVITY",
    "LIBRARY",
    "BOQ_CATALOG",
    "BOQ_VERSION",
    "PlanOfActions",
    "TeamMembers",
    "SiteRecces",
    // documents
    "Document",
    // drawing
    "Drawing",
    // cdn
    "Cdn",
    // reki
    "Reki",
    "SiteRecce",
    // brief
    "ProjectBrief",
    "PaymentSchedule",
    // tasks
    "Tasks",
    // calendar
    "CalendarEvents",
    "CalendarStats",
    // dashboard
    "Dashboard",
    "DocumentType",
    // leads
    "Leads",
    "Board",
    "Review",
    "LeadActivity",
    // search
    "Search",
    // terms
    "Terms",
    "TermsTemplates",
    "TermsVersions",
    "DailySiteReports",
    "SiteOpsDashboard",
    "Mockups",
    "PurchaseOrders",
    "ProcurementQuotations",
    "DeliveryChallans",
    "ChecklistTemplates",
    "QcSignOffs",
    "Rfis",
    "SiteVisits",
    "ScopeCategories",
    "ProjectSpaces",
    "ProjectScopeCategories",
    "ScopeItems",
    "ScopeOfWork",
    "MaterialRequirement",
    "SampleBoard",
    "MaterialRateSheet",
    "MaterialMaster",
    "MaterialEstimate",
    "BudgetEstimates",
    "PurchaseOrder",
    "DeliveryChallan",
    "SiteInventory",
    "InventoryTransaction",
    // Zoho Bigin
    "ZohoBiginModules",
    "ZohoBiginFields",
    "ZohoBiginUsers",
    "ZohoBiginOrg",
    "ZohoBiginRecords",
    "ZohoBiginSearch",
    "CliqStatus",
    "CliqChannels",
    "CliqMessages",
    "CliqChats",
    "OneDrive",
    "OneDriveFiles",
    // tags used by injected endpoints but previously undeclared (console errors)
    "Boq",
    "CliqChannel",
    "CliqChannelMembers",
    "CliqChat",
    "CliqFiles",
    "CliqPeople",
    "CliqPins",
    "CliqThreads",
    "DeliveryChallanHistory",
    "DeliveryChallanItemHistory",
    "DocumentAttachment",
    "DocumentDashboard",
    "DocumentRegister",
    "DocumentRequirement",
    "DocumentVersion",
    "DrawingRevision",
    "Inventory",
    "InventoryStock",
    "InventorySummary",
    "PlannerItem",
    "PlannerItemLocation",
    "ProcurementItem",
    "ProjectDocumentPhase",
    "ProjectPlannerOverview",
    "ProjectTeam",
    "TeamAccess",
    "TeamMember",
    "TeamSectionAccess",
    "TeamSections",
    "Teams",
    "UserSectionAccess",
    "UserTeams",
    "WorkOrders",
    "ZohoBiginCompanies",
    "ZohoBiginContacts",
    "ZohoBiginEvents",
    "ZohoBiginPipelines",
    "ZohoBiginTasks",
    "ZohoMyTaskViews",
    "ZohoPortals",
    "ZohoProjects",
    "ZohoSubtasks",
    "ZohoTaskActivities",
    "ZohoTaskLayouts",
    "ZohoTaskViews",
    "ZohoTasklistTasks",
    "ZohoTasklists",
    "ZohoTasks",
  ],
  endpoints: () => ({}), // each feature file injects its own endpoints
});
