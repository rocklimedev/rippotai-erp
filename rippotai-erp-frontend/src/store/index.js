import { configureStore } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";

// Single shared RTK Query API
import { baseApi } from "./baseApi";
import { sharedDocumentCache } from './shared-document-cache';
// -------------------------------
// FEATURE API FILES
// -------------------------------
// These no longer export their own reducer/middleware — each one calls
// baseApi.injectEndpoints(...) under the hood, registering its endpoints
// on the single baseApi instance. We still need to import them here (even
// though nothing is used from them directly) purely for the side effect of
// running that injection before the store is created.
import "../api/auth/auth.api";
import "../api/users/rbac.api";
import "../api/users/user.api";
import "../api/vendors/vendor.api";
import "../api/engagement/notification.api";
import "../api/engagement/activity-logs.api";
import "../api/projects/project.api";
import "../api/meta/settings.api";
import "../api/users/user-signatures.api";
import "../api/meta/unit.api";
import "../api/projects/project-type.api";
import "../api/projects/client.api";
import "../api/boq/boq.api";
import "../api/documents/document.api";
import "../api/documents/drawing.api";
import "../api/meta/cdn.api";
import "../api/documents/brief.api";
import "../api/connectors/task.api";
import "../api/connectors/calendar.api";
import "../api/reports/dashboard.api";
import "../api/connectors/leads.api";
import "../api/meta/search.api";
import "../api/meta/terms.api";

// -------------------------------
// STORE
// -------------------------------
export const store = configureStore({
  reducer: {
    [baseApi.reducerPath]: baseApi.reducer,
  },

  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: false, // RTK Query safety (optional but common)
    }).concat(sharedDocumentCache, baseApi.middleware),

  devTools: process.env.NODE_ENV !== "production",
});

setupListeners(store.dispatch);

if (typeof window !== 'undefined') {
  window.addEventListener('bc:dashboard-refresh', ({ detail }) => {
    const tags = [{ type: 'Dashboard', id: 'FEED' }, { type: 'Dashboard', id: 'BADGES' }];
    if (detail?.manual) {
      if (['siteOperations', 'build'].includes(detail.app)) tags.push('SiteOpsDashboard');
      if (['inventory', 'build'].includes(detail.app)) tags.push('InventorySummary');
      if (['boq', 'build'].includes(detail.app)) tags.push('BOQ');
      if (['vendors', 'build'].includes(detail.app)) tags.push('Vendors', 'VendorSummary', 'VendorDashboard');
      if (detail.app === 'leads') tags.push({ type: 'Leads', id: 'BOARD' });
    }
    store.dispatch(baseApi.util.invalidateTags(tags));
  });
}
