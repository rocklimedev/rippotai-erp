import React, { useEffect, useMemo, useState } from 'react';
import { EditorHeader, EditorHero, ActionRow, inputCls, labelCls, thCls } from '@/components/commerce-documents/EditorShell';
import { PrefillNotice } from '@/components/PrefillNotice';
import { useSearchParams } from 'react-router-dom';
import { useSharedProjectData } from '../hooks/use-shared-project-data';
import { toast } from 'sonner';
import {
  Plus,
  Copy,
  Trash2,
  Save,
  ShoppingCart,
  Calculator,
  FileText,
  Building2,
  Package,
  ChevronsUpDown,
  Check,
  AlertCircle,
  Loader2,
  X,
  RefreshCw,
} from 'lucide-react';

import { inr, todayISO } from '@/components/forms/commerce-form-ui';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

import { cn } from '@/lib/utils';

import {
  useCreatePurchaseOrderMutation,
  useUpdatePurchaseOrderMutation,
} from '../api/procuerment/purchase-order.api';

import { useGetProjectsQuery } from '../api/projects/project.api';
import { useGetVendorsQuery } from '../api/vendors/vendor.api';
import { useGetMaterialsQuery } from '../api/procuerment/material-master.api';

/*
 * IMPORTANT:
 *
 * Your material-master.api.js needs to export:
 *
 * useUpdateMaterialMutation
 *
 * Example:
 *
 * updateMaterial: builder.mutation({
 *   query: ({ id, ...data }) => ({
 *     url: `/material-master/${id}`,
 *     method: "PATCH",
 *     body: data,
 *   }),
 *   invalidatesTags: ["Material"],
 * })
 *
 * If your actual Material Master PATCH route is different,
 * change it inside material-master.api.js.
 */
import { useUpdateMaterialMutation } from '../api/procuerment/material-master.api';

const normalizeArray = (response) => {
  if (Array.isArray(response)) return response;

  if (Array.isArray(response?.data)) return response.data;
  if (Array.isArray(response?.items)) return response.items;
  if (Array.isArray(response?.results)) return response.results;
  if (Array.isArray(response?.rows)) return response.rows;

  if (Array.isArray(response?.data?.items)) return response.data.items;
  if (Array.isArray(response?.data?.results)) return response.data.results;
  if (Array.isArray(response?.data?.rows)) return response.data.rows;

  if (Array.isArray(response?.payload)) return response.payload;
  if (Array.isArray(response?.payload?.data)) return response.payload.data;
  if (Array.isArray(response?.payload?.items)) return response.payload.items;

  return [];
};

const getId = (item) => item?.id || item?._id || item?.value || '';

const toNumber = (value) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

const money = (value) =>
  toNumber(value).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/* =========================================================
   MATERIAL MASTER HELPERS
   ========================================================= */

const getMaterialName = (material) =>
  material?.name || material?.material_name || material?.materialName || '';

const getMaterialCode = (material) =>
  material?.material_code || material?.materialCode || material?.code || '';

const getMaterialDescription = (material) =>
  material?.description || material?.material_description || material?.materialDescription || '';

const getMaterialBrand = (material) => material?.brand || '';

const getMaterialSpecification = (material) =>
  material?.specification || material?.specifications || '';

const getMaterialPrice = (material) =>
  toNumber(
    material?.price ??
      material?.default_rate ??
      material?.rate ??
      material?.unit_rate ??
      material?.current_rate ??
      0,
  );

const getMaterialUnitId = (material) =>
  material?.unit_id || material?.unitId || material?.unit?.id || '';

const getMaterialUnitCode = (material) =>
  material?.unit?.code ||
  material?.unit_code ||
  material?.unitCode ||
  material?.unit?.name ||
  material?.uom ||
  material?.unit_of_measure ||
  '';

const getMaterialHsn = (material) => material?.hsn_code || material?.hsnCode || '';

const getMaterialVendorId = (material) =>
  material?.vendor_id || material?.vendorId || material?.vendor?.id || '';

const getMaterialVendor = (material) => material?.vendor || null;

/* =========================================================
   PROJECT / SITE HELPERS
   ========================================================= */

const getProjectName = (project) =>
  project?.name || project?.project_name || project?.projectName || project?.title || '';

const getSiteName = (site) => site?.name || site?.site_name || site?.siteName || site?.title || '';

const getVendorName = (vendor) =>
  vendor?.company_name ||
  vendor?.companyName ||
  vendor?.name ||
  vendor?.vendor_name ||
  vendor?.vendorName ||
  '';

const getVendorValue = (vendor, ...keys) => {
  for (const key of keys) {
    const value = vendor?.[key];

    if (value !== undefined && value !== null && String(value).trim() !== '') {
      return value;
    }
  }

  return '';
};

const getSourceLabel = (value) => {
  const labels = {
    ESTIMATE: 'Estimate',
    BOQ: 'BOQ',
    MANUAL: 'Manual',
  };

  return labels[value] || value || '';
};

/* =========================================================
   EMPTY STATE
   ========================================================= */

const createEmptyItem = (lineNumber = 1) => ({
  id: '',
  line_number: lineNumber,

  material_id: '',

  description: '',
  brand: '',
  specification: '',

  unit: '',
  unit_id: '',
  hsn_code: '',

  ordered_quantity: 1,
  rate: '',
  amount: 0,

  remarks: '',
  source_reference_id: '',

  /*
   * UI-only flag.
   *
   * When true:
   * edited master fields will be PATCHed
   * back into Material Master when PO is saved.
   */
  update_master: false,
});

const emptyForm = {
  project_id: '',
  site_id: '',
  vendor_id: '',

  po_number: '',

  po_date: '',
  expected_delivery_date: '',

  agency_name: '',
  contact_person: '',
  phone: '',
  email: '',
  address: '',

  discount: 0,
  gst_percentage: 18,
  cartage: 0,

  status: 'DRAFT',

  source_type: 'MANUAL',
  source_reference_id: '',

  notes: '',
  terms_and_conditions: '',

  items: [createEmptyItem(1)],
};

/* =========================================================
   COMPONENT
   ========================================================= */

export default function PurchaseOrderForm({
  initialData = null,
  onBack: onBackProp,
  onCancel,
  onSuccess,
}) {
  const isEdit = Boolean(initialData?.id);
  const [searchParams] = useSearchParams();
  const onBack = onBackProp || onCancel;

  const [form, setForm] = useState(() => {
    if (!initialData)
      return {
        ...emptyForm,
        po_date: todayISO(),
        project_id: searchParams.get('projectId') || searchParams.get('project_id') || '',
      };

    return {
      ...emptyForm,
      ...initialData,

      items:
        Array.isArray(initialData?.items) && initialData.items.length > 0
          ? initialData.items.map((item, index) => ({
              ...createEmptyItem(index + 1),
              ...item,
              line_number: item?.line_number || index + 1,
              update_master: false,
            }))
          : [createEmptyItem(1)],
    };
  });

  const [materialSearch, setMaterialSearch] = useState({});
  const [materialOpen, setMaterialOpen] = useState({});
  const [savingMasterIds, setSavingMasterIds] = useState([]);

  const [createPurchaseOrder, { isLoading: isCreating }] = useCreatePurchaseOrderMutation();

  const [updatePurchaseOrder, { isLoading: isUpdating }] = useUpdatePurchaseOrderMutation();

  const [updateMaterial] = useUpdateMaterialMutation();

  const { data: projectsResponse, isLoading: projectsLoading } = useGetProjectsQuery({});

  const { data: vendorsResponse, isLoading: vendorsLoading } = useGetVendorsQuery({});

  const { data: materialsResponse, isLoading: materialsLoading } = useGetMaterialsQuery({
    isActive: true,
  });

  const projects = useMemo(() => normalizeArray(projectsResponse), [projectsResponse]);

  const vendors = useMemo(() => normalizeArray(vendorsResponse), [vendorsResponse]);

  const materials = useMemo(() => normalizeArray(materialsResponse), [materialsResponse]);
  const prefill = useSharedProjectData(
    form.project_id,
    'purchaseOrder',
    form,
    setForm,
    !isEdit && !materialsLoading,
    materials,
  );

  const selectedProject = useMemo(
    () => projects.find((project) => String(getId(project)) === String(form.project_id)),
    [projects, form.project_id],
  );

  const selectedVendor = useMemo(
    () => vendors.find((vendor) => String(getId(vendor)) === String(form.vendor_id)),
    [vendors, form.vendor_id],
  );

  /* =========================================================
     TOTALS
     ========================================================= */

  const calculatedItems = useMemo(() => {
    return (form.items || []).map((item) => {
      const quantity = toNumber(item.ordered_quantity);
      const rate = toNumber(item.rate);

      return {
        ...item,
        amount: quantity * rate,
      };
    });
  }, [form.items]);

  const subtotal = useMemo(
    () => calculatedItems.reduce((sum, item) => sum + toNumber(item.amount), 0),
    [calculatedItems],
  );

  const discount = Math.min(Math.max(toNumber(form.discount), 0), subtotal);

  const taxableAmount = Math.max(subtotal - discount, 0);

  const gstPercentage = Math.max(toNumber(form.gst_percentage), 0);

  const gstAmount = (taxableAmount * gstPercentage) / 100;

  const cartage = Math.max(toNumber(form.cartage), 0);

  const grandTotal = taxableAmount + gstAmount + cartage;

  /* =========================================================
     FORM HELPERS
     ========================================================= */

  const updateForm = (field, value) => {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const updateItem = (index, field, value) => {
    setForm((previous) => {
      const items = [...previous.items];

      items[index] = {
        ...items[index],
        [field]: value,
      };

      return {
        ...previous,
        items,
      };
    });
  };

  const addItem = () => {
    setForm((previous) => ({
      ...previous,
      items: [...previous.items, createEmptyItem(previous.items.length + 1)],
    }));
  };

  const duplicateItem = (index) => {
    setForm((previous) => {
      const source = previous.items[index];

      const duplicated = {
        ...source,
        id: '',
        line_number: previous.items.length + 1,
        update_master: false,
      };

      return {
        ...previous,
        items: [...previous.items, duplicated],
      };
    });

    toast.success('Material line duplicated');
  };

  const removeItem = (index) => {
    setForm((previous) => {
      if (previous.items.length === 1) {
        return {
          ...previous,
          items: [createEmptyItem(1)],
        };
      }

      const items = previous.items
        .filter((_, itemIndex) => itemIndex !== index)
        .map((item, itemIndex) => ({
          ...item,
          line_number: itemIndex + 1,
        }));

      return {
        ...previous,
        items,
      };
    });
  };

  /* =========================================================
     MATERIAL POPULATION
     ========================================================= */

  const populateMaterial = (index, materialId) => {
    const material = materials.find((item) => String(getId(item)) === String(materialId));

    if (!material) {
      updateItem(index, 'material_id', materialId);
      return;
    }

    const currentItem = form.items[index] || {};

    const materialVendorId = getMaterialVendorId(material);

    setForm((previous) => {
      const items = [...previous.items];

      items[index] = {
        ...items[index],

        material_id: getId(material),

        /*
         * IMPORTANT:
         * These values come from the actual Material Master API.
         */

        description: getMaterialDescription(material) || currentItem.description || '',

        brand: getMaterialBrand(material) || currentItem.brand || '',

        specification: getMaterialSpecification(material) || currentItem.specification || '',

        unit: getMaterialUnitCode(material) || currentItem.unit || '',

        unit_id: getMaterialUnitId(material) || currentItem.unit_id || '',

        hsn_code: getMaterialHsn(material) || currentItem.hsn_code || '',

        /*
         * IMPORTANT:
         * Material Master uses `price`, not `rate`.
         */
        rate: getMaterialPrice(material),

        /*
         * Every time a material is selected,
         * master synchronization starts unchecked.
         */
        update_master: false,
      };

      return {
        ...previous,
        items,
      };
    });

    /*
     * If material has an associated vendor,
     * automatically select it for the PO.
     */
    if (materialVendorId && !form.vendor_id) {
      updateForm('vendor_id', materialVendorId);
    }

    /*
     * If material contains nested vendor information,
     * auto-fill vendor details as well.
     */
    const materialVendor = getMaterialVendor(material);

    if (materialVendor) {
      setForm((previous) => ({
        ...previous,

        vendor_id: previous.vendor_id || materialVendorId || '',

        agency_name: previous.agency_name || getVendorName(materialVendor),

        contact_person:
          previous.contact_person ||
          getVendorValue(materialVendor, 'contact_person', 'contactPerson', 'contact_name', 'name'),

        phone:
          previous.phone ||
          getVendorValue(
            materialVendor,
            'contact_number',
            'contactNumber',
            'phone',
            'mobile',
            'phone_number',
          ),

        email: previous.email || getVendorValue(materialVendor, 'email', 'email_address'),

        address: previous.address || getVendorValue(materialVendor, 'address'),
      }));
    }

    setMaterialOpen((previous) => ({
      ...previous,
      [index]: false,
    }));

    setMaterialSearch((previous) => ({
      ...previous,
      [index]: '',
    }));
  };

  /* =========================================================
     VENDOR AUTO FILL
     ========================================================= */

  useEffect(() => {
    if (!selectedVendor) return;

    setForm((previous) => ({
      ...previous,

      agency_name: getVendorName(selectedVendor),

      contact_person: getVendorValue(
        selectedVendor,
        'contact_person',
        'contactPerson',
        'contact_name',
        'name',
      ),

      phone: getVendorValue(
        selectedVendor,
        'contact_number',
        'contactNumber',
        'phone',
        'mobile',
        'phone_number',
      ),

      email: getVendorValue(selectedVendor, 'email', 'email_address'),

      address: getVendorValue(selectedVendor, 'address'),
    }));
  }, [selectedVendor]);

  /* =========================================================
     BUILD PO PAYLOAD
     ========================================================= */

  const buildPayload = (overrides = {}) => {
    return {
      project_id: form.project_id || null,
      site_id: form.site_id || null,
      vendor_id: form.vendor_id || null,

      po_number: form.po_number || null,

      po_date: form.po_date || null,
      expected_delivery_date: form.expected_delivery_date || null,

      agency_name: form.agency_name || null,

      contact_person: form.contact_person || null,

      phone: form.phone || null,

      email: form.email || null,

      address: form.address || null,

      discount: Number(discount.toFixed(2)),

      gst_percentage: Number(gstPercentage.toFixed(2)),

      cartage: Number(cartage.toFixed(2)),

      status: overrides.status || form.status || 'DRAFT',

      source_type: form.source_type || 'MANUAL',

      source_reference_id: form.source_reference_id || null,

      notes: form.notes || null,

      terms_and_conditions: form.terms_and_conditions || null,

      /*
       * IMPORTANT:
       *
       * Do NOT send:
       * - update_master
       * - unit_id
       * - hsn_code
       *
       * unless your Purchase Order Item DTO explicitly supports them.
       *
       * Your PO item model uses:
       * material_id
       * description
       * specification
       * brand
       * unit
       * ordered_quantity
       * rate
       * remarks
       * source_reference_id
       */

      items: calculatedItems.map((item, index) => ({
        ...(item.id ? { id: item.id } : {}),

        line_number: item.line_number || index + 1,

        material_id: item.material_id || null,

        description: item.description || null,

        specification: item.specification || null,

        brand: item.brand || null,

        unit: item.unit || null,

        ordered_quantity: Number(toNumber(item.ordered_quantity).toFixed(3)),

        rate: Number(toNumber(item.rate).toFixed(2)),

        remarks: item.remarks || null,

        source_reference_id: item.source_reference_id || form.source_reference_id || null,
      })),
    };
  };

  /* =========================================================
     MATERIAL MASTER SYNC
     ========================================================= */

  const getMasterUpdatePayload = (item) => {
    const payload = {};

    /*
     * Only send fields that belong to Material Master.
     *
     * DO NOT update Material Master `name` because the PO
     * description is not the material name.
     */

    if (item.description !== undefined && item.description !== null) {
      payload.description = String(item.description).trim();
    }

    if (item.brand !== undefined && item.brand !== null) {
      payload.brand = String(item.brand).trim();
    }

    if (item.specification !== undefined && item.specification !== null) {
      payload.specification = String(item.specification).trim();
    }

    if (item.rate !== undefined && item.rate !== null && item.rate !== '') {
      payload.price = Number(toNumber(item.rate).toFixed(2));
    }

    if (item.unit_id !== undefined && item.unit_id !== null && item.unit_id !== '') {
      payload.unit_id = item.unit_id;
    }

    if (item.hsn_code !== undefined && item.hsn_code !== null) {
      payload.hsn_code = String(item.hsn_code).trim();
    }

    return payload;
  };

  const syncMaterialMasters = async () => {
    const masterItems = calculatedItems.filter((item) => item.update_master && item.material_id);

    if (!masterItems.length) {
      return {
        total: 0,
        failed: [],
      };
    }

    setSavingMasterIds(masterItems.map((item) => item.material_id));

    try {
      const results = await Promise.allSettled(
        masterItems.map(async (item) => {
          const payload = getMasterUpdatePayload(item);

          if (Object.keys(payload).length === 0) {
            return {
              materialId: item.material_id,
              skipped: true,
            };
          }

          await updateMaterial({
            id: item.material_id,
            ...payload,
          }).unwrap();

          return {
            materialId: item.material_id,
            success: true,
          };
        }),
      );

      const failed = results
        .map((result, index) => ({
          result,
          item: masterItems[index],
        }))
        .filter(({ result }) => result.status === 'rejected');

      return {
        total: masterItems.length,
        failed,
      };
    } finally {
      setSavingMasterIds([]);
    }
  };

  /* =========================================================
     SAVE
     ========================================================= */

  const handleSave = async (overrides = {}) => {
    try {
      if (!form.project_id) {
        toast.error('Please select a project');
        return;
      }

      if (!form.vendor_id) {
        toast.error('Please select a vendor');
        return;
      }

      const validItems = calculatedItems.filter(
        (item) => item.material_id && toNumber(item.ordered_quantity) > 0,
      );

      if (!validItems.length) {
        toast.error('Please add at least one valid material');
        return;
      }

      const payload = buildPayload(overrides);

      let savedPO;

      if (isEdit) {
        savedPO = await updatePurchaseOrder({
          id: initialData.id,
          ...payload,
        }).unwrap();
      } else {
        savedPO = await createPurchaseOrder(payload).unwrap();
      }

      toast.success(
        isEdit ? 'Purchase Order updated successfully' : 'Purchase Order created successfully',
      );

      /*
       * PO is already safely saved.
       *
       * Now synchronize checked Material Master
       * records.
       */
      let masterResult;

      try {
        masterResult = await syncMaterialMasters();
      } catch (masterError) {
        console.error('Material Master synchronization failed:', masterError);

        toast.warning('PO saved, but material master synchronization failed.');
      }

      if (masterResult && masterResult.failed?.length) {
        toast.warning(
          `PO saved, but ${masterResult.failed.length} Material Master ${
            masterResult.failed.length === 1 ? 'record was' : 'records were'
          } not updated.`,
        );
      } else if (masterResult?.total > 0) {
        toast.success(
          `${masterResult.total} Material Master ${
            masterResult.total === 1 ? 'record' : 'records'
          } updated successfully`,
        );
      }

      if (onSuccess) {
        onSuccess(savedPO);
      }
    } catch (error) {
      console.error('Purchase Order save error:', error);

      toast.error(error?.data?.message || error?.message || 'Failed to save Purchase Order');
    }
  };

  const isSaving = isCreating || isUpdating || savingMasterIds.length > 0;

  /* =========================================================
     MATERIAL FILTER
     ========================================================= */

  const getFilteredMaterials = (index) => {
    const search = materialSearch[index]?.trim().toLowerCase() || '';

    const validMaterials = materials.filter((material) => {
      const id = getId(material);

      return id !== undefined && id !== null && String(id).trim() !== '';
    });

    if (!search) {
      return validMaterials;
    }

    return validMaterials.filter((material) => {
      const searchable = [
        getMaterialName(material),
        getMaterialCode(material),
        getMaterialDescription(material),
        getMaterialBrand(material),
        getMaterialSpecification(material),
        getMaterialUnitCode(material),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchable.includes(search);
    });
  };

  /* =========================================================
     RENDER
     ========================================================= */

  const findMaterial = (materialId) =>
    materials.find((material) => String(getId(material)) === String(materialId));

  const hasMasterUpdates = calculatedItems.some((item) => item.update_master && item.material_id);

  const missing = [
    !form.project_id && 'project',
    !form.vendor_id && 'vendor',
    calculatedItems.every((item) => !item.material_id) && 'at least one material',
  ].filter(Boolean);

  const lineCount = calculatedItems.filter((item) => item.material_id).length;


  const projectLabel = selectedProject ? getProjectName(selectedProject) : '';
  const vendorLabel = selectedVendor
    ? selectedVendor.name || selectedVendor.agency_name || '—'
    : form.agency_name || '—';

  return (
    <div className="min-h-screen bc-page-bg">
      <EditorHeader back="Purchase Orders" onBack={onBack} busy={isSaving} crumb={isEdit ? 'Edit' : 'New'}>
            <button
              type="button"
              onClick={onBack}
              disabled={isSaving}
              className="h-9 px-3 rounded-lg border border-[#B5C4B6] hover:bg-[#EAEEF0] text-[12.5px] font-semibold text-[#6B7B7C]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleSave({ status: 'DRAFT' })}
              disabled={isSaving}
              className="h-9 px-3 rounded-lg border border-[#B5C4B6] hover:bg-[#EAEEF0] text-[12.5px] font-semibold text-[#6B7B7C] flex items-center gap-1.5"
            >
              <Save size={13} /> Save draft
            </button>
            <button
              type="submit"
              form="po-workspace-form"
              disabled={isSaving}
              className="h-9 px-3 rounded-lg bg-[#1F453B] hover:opacity-90 text-white text-[12.5px] font-semibold flex items-center gap-1.5 disabled:opacity-60"
            >
              {isSaving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
              {isEdit ? 'Update PO' : 'Create PO'}
            </button>
          </EditorHeader>

      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <form
          id="po-workspace-form"
          className="space-y-6"
          onSubmit={(e) => {
            e.preventDefault();
            handleSave();
          }}
        >
          {/* Vendor & project */}
          <EditorHero
            kind="Purchase order"
            status={String(form.status || 'DRAFT').toLowerCase()}
            number={form.po_number}
            title={vendorLabel === '—' ? 'Select a vendor' : vendorLabel}
            totalLabel="Order total"
            total={inr(grandTotal)}
            sub={`${projectLabel || 'No project'} · Subtotal ${inr(subtotal)} · GST ${inr(gstAmount)}`}
          >
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              <div>
                <div className={labelCls}>
                  Project <span className="text-[#333333]">*</span>
                </div>
                <select
                  className={inputCls}
                  value={form.project_id || ''}
                  onChange={(e) => updateForm('project_id', e.target.value)}
                  disabled={projectsLoading}
                >
                  <option value="">{projectsLoading ? 'Loading…' : 'Select project'}</option>
                  {projects.map((p) => {
                    const id = getId(p);
                    if (!id) return null;
                    return (
                      <option key={id} value={String(id)}>
                        {getProjectName(p)}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <div className={labelCls}>Site</div>
                <select
                  className={inputCls}
                  value={form.site_id || ''}
                  onChange={(e) => updateForm('site_id', e.target.value)}
                  disabled={!form.project_id}
                >
                  <option value="">
                    {form.project_id ? 'Select site' : 'Pick a project first'}
                  </option>
                  {Array.isArray(selectedProject?.sites) &&
                    selectedProject.sites.map((site) => {
                      const id = getId(site);
                      if (!id) return null;
                      return (
                        <option key={id} value={String(id)}>
                          {site.name || site.site_name || id}
                        </option>
                      );
                    })}
                </select>
              </div>
              <div>
                <div className={labelCls}>
                  Vendor <span className="text-[#333333]">*</span>
                </div>
                <select
                  className={inputCls}
                  value={form.vendor_id || ''}
                  onChange={(e) => updateForm('vendor_id', e.target.value)}
                  disabled={vendorsLoading}
                >
                  <option value="">{vendorsLoading ? 'Loading…' : 'Select vendor'}</option>
                  {vendors.map((v) => {
                    const id = getId(v);
                    if (!id) return null;
                    return (
                      <option key={id} value={String(id)}>
                        {v.name || v.agency_name || id}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div>
                <div className={labelCls}>PO number</div>
                <input
                  className={inputCls}
                  value={form.po_number || ''}
                  onChange={(e) => updateForm('po_number', e.target.value)}
                  placeholder="Auto or enter"
                />
              </div>
              <div>
                <div className={labelCls}>PO date</div>
                <input
                  type="date"
                  className={inputCls}
                  value={form.po_date || ''}
                  onChange={(e) => updateForm('po_date', e.target.value)}
                />
              </div>
              <div>
                <div className={labelCls}>Status</div>
                <select
                  className={inputCls}
                  value={form.status || 'DRAFT'}
                  onChange={(e) => updateForm('status', e.target.value)}
                >
                  <option value="DRAFT">Draft</option>
                  <option value="ISSUED">Issued</option>
                  <option value="PARTIAL">Partial</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="CANCELLED">Cancelled</option>
                </select>
              </div>
              <div>
                <div className={labelCls}>Expected delivery</div>
                <input
                  type="date"
                  className={inputCls}
                  value={form.expected_delivery_date || ''}
                  onChange={(e) => updateForm('expected_delivery_date', e.target.value)}
                />
              </div>
            </div>
          </EditorHero>

          <ActionRow onAdd={addItem} hint="Materials, quantities, rates and tax." count={lineCount} />

          {/* Line items */}
          <section className="bc-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] min-w-[900px]">
                <thead className="bg-[#EAEEF0] border-b border-[#B5C4B6]">
                  <tr>
                    <th className={cn(thCls, 'w-16 text-center whitespace-nowrap')}>S. No.</th>
                    <th className={cn(thCls, 'min-w-[200px]')}>Material</th>
                    <th className={cn(thCls, 'w-[72px]')}>Unit</th>
                    <th className={cn(thCls, 'w-[100px] text-right')}>Qty</th>
                    <th className={cn(thCls, 'w-[110px] text-right')}>Rate</th>
                    <th className={cn(thCls, 'w-[90px] text-right')}>Tax %</th>
                    <th className={cn(thCls, 'w-[120px] text-right')}>Amount</th>
                    <th className={cn(thCls, 'w-11')} />
                  </tr>
                </thead>
                <tbody>
                  {calculatedItems.map((item, index) => (
                    <tr
                      key={index}
                      className="border-b border-[#B5C4B6]/60 hover:bg-[#EAEEF0]/40 align-top"
                    >
                      <td className="p-2 text-center text-[#6B7B7C] tabular-nums">{index + 1}</td>
                      <td className="p-2">
                        <select
                          className={inputCls}
                          value={item.material_id || ''}
                          onChange={(e) => populateMaterial(index, e.target.value)}
                        >
                          <option value="">Select material</option>
                          {materials.map((m) => {
                            const id = getId(m);
                            if (!id) return null;
                            return (
                              <option key={id} value={String(id)}>
                                {m.name || m.material_name || id}
                              </option>
                            );
                          })}
                        </select>
                      </td>
                      <td className="p-2">
                        <input
                          className={inputCls}
                          value={item.unit || ''}
                          onChange={(e) => updateItem(index, 'unit', e.target.value)}
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          className={cn(inputCls, 'text-right tabular-nums')}
                          value={item.ordered_quantity ?? ''}
                          onChange={(e) => updateItem(index, 'ordered_quantity', e.target.value)}
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          className={cn(inputCls, 'text-right tabular-nums')}
                          value={item.rate ?? ''}
                          onChange={(e) => updateItem(index, 'rate', e.target.value)}
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          className={cn(inputCls, 'text-right tabular-nums')}
                          value={item.tax_percent ?? item.gst_percentage ?? ''}
                          onChange={(e) => updateItem(index, 'tax_percent', e.target.value)}
                        />
                      </td>
                      <td className="p-2 text-right tabular-nums text-[#333333] font-medium py-3">
                        {inr(item.amount)}
                      </td>
                      <td className="p-2">
                        <button
                          type="button"
                          onClick={() => removeItem(index)}
                          disabled={calculatedItems.length <= 1}
                          className="h-9 w-9 rounded-lg border border-[#B5C4B6] hover:bg-[#EAEEF0] flex items-center justify-center text-[#6B7B7C] disabled:opacity-40"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Totals & terms */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-6">
            <section className="bc-card p-5 md:p-6 space-y-4">
              <div className="text-[10.5px] normal-case tracking-widest text-[#B5C4B6]">
                Notes & terms
              </div>
              <div>
                <div className={labelCls}>Notes</div>
                <textarea
                  rows={3}
                  className={cn(inputCls, 'h-auto py-2')}
                  value={form.notes || ''}
                  onChange={(e) => updateForm('notes', e.target.value)}
                  placeholder="Internal notes"
                />
              </div>
              <div>
                <div className={labelCls}>Terms & conditions</div>
                <textarea
                  rows={4}
                  className={cn(inputCls, 'h-auto py-2')}
                  value={form.terms_and_conditions || ''}
                  onChange={(e) => updateForm('terms_and_conditions', e.target.value)}
                  placeholder="Payment terms, warranty, delivery conditions…"
                />
              </div>
            </section>
            <section className="bc-card p-5 md:p-6 space-y-3 h-fit">
              <div className="text-[10.5px] normal-case tracking-widest text-[#B5C4B6]">
                Cost summary
              </div>
              <div className="flex justify-between text-[13px] text-[#6B7B7C]">
                <span>Subtotal</span>
                <span className="tabular-nums text-[#333333]">{inr(subtotal)}</span>
              </div>
              <div className="flex items-center justify-between gap-3 text-[13px]">
                <span className="text-[#6B7B7C]">Discount</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  className={cn(inputCls, 'w-28 text-right tabular-nums')}
                  value={form.discount ?? ''}
                  onChange={(e) => updateForm('discount', e.target.value)}
                />
              </div>
              <div className="flex items-center justify-between gap-3 text-[13px]">
                <span className="text-[#6B7B7C]">GST %</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  className={cn(inputCls, 'w-28 text-right tabular-nums')}
                  value={form.gst_percentage ?? ''}
                  onChange={(e) => updateForm('gst_percentage', e.target.value)}
                />
              </div>
              <div className="flex justify-between text-[13px] text-[#6B7B7C]">
                <span>GST amount</span>
                <span className="tabular-nums text-[#333333]">{inr(gstAmount)}</span>
              </div>
              <div className="flex items-center justify-between gap-3 text-[13px]">
                <span className="text-[#6B7B7C]">Cartage</span>
                <input
                  type="number"
                  min="0"
                  step="any"
                  className={cn(inputCls, 'w-28 text-right tabular-nums')}
                  value={form.cartage ?? ''}
                  onChange={(e) => updateForm('cartage', e.target.value)}
                />
              </div>
              <div className="border-t border-[#B5C4B6] pt-3 flex justify-between items-baseline">
                <span className="text-[13px] font-semibold text-[#333333]">Grand total</span>
                <span className="text-[22px] font-bold text-[#333333] tabular-nums">
                  {inr(grandTotal)}
                </span>
              </div>
            </section>
          </div>
        </form>
      </main>
    </div>
  );
}
