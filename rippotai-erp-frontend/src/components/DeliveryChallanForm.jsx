import React, { useEffect, useMemo, useState } from 'react';
import { EditorHeader, EditorHero, ActionRow, inputCls, labelCls, thCls } from '@/components/commerce-documents/EditorShell';
import { PrefillNotice } from '@/components/PrefillNotice';
import { useSearchParams } from 'react-router-dom';
import { useSharedProjectData } from '../hooks/use-shared-project-data';
import { toast } from 'sonner';
import {
  ArrowLeft,
  Check,
  ChevronsUpDown,
  ClipboardList,
  FileText,
  Loader2,
  Package,
  Plus,
  Save,
  Trash2,
  Truck,
  X,
} from 'lucide-react';

import { cn } from '@/lib/utils';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

import {
  useCreateDeliveryChallanMutation,
  useUpdateDeliveryChallanMutation,
} from '../api/procuerment/delivery-challan.api';

/* ------------------------------------------------------------------
 * Brand
 * ------------------------------------------------------------------ */

const NONE = '__none__';

/* ------------------------------------------------------------------
 * Empty structures
 * ------------------------------------------------------------------ */

const EMPTY_ITEM = {
  material_id: '',
  purchase_order_item_id: '',

  quantity: '',
  accepted_quantity: '',
  shortage_quantity: '',
  damaged_quantity: '',
  rejected_quantity: '',

  condition_status: 'GOOD',
  condition_notes: '',

  stored_at: '',

  description: '',
  brand: '',
  specification: '',
  unit: '',

  remarks: '',
};

const EMPTY_FORM = {
  project_id: '',
  site_id: '',
  purchase_order_id: '',
  vendor_id: '',

  challan_date: new Date().toISOString().split('T')[0],

  site_address: '',

  gate_pass_received: false,
  material_checked: false,

  general_remarks: '',
  discrepancy_notes: '',
  attachment_url: '',

  items: [{ ...EMPTY_ITEM }],
};

const CONDITION_OPTIONS = [
  { value: 'GOOD', label: 'Good' },
  { value: 'DAMAGED', label: 'Damaged' },
  { value: 'SHORT', label: 'Short' },
  { value: 'DAMAGED_AND_SHORT', label: 'Damaged & Short' },
  { value: 'REJECTED', label: 'Rejected' },
];

function normalizeNumber(value) {
  if (value === '' || value === null || value === undefined) return 0;

  const number = Number(value);

  return Number.isFinite(number) ? number : 0;
}

function toStringValue(value) {
  if (value === null || value === undefined) return '';
  return String(value);
}

function getId(item) {
  return item?.id ?? '';
}

/**
 * Safely turn any value (string, number, or relation object) into a
 * display string. Prevents "Objects are not valid as a React child"
 * when material.unit / brand / etc. come back as full entities.
 */
function getDisplayString(value, fallback = '') {
  if (value == null || value === '') return fallback;
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value);
  }
  if (typeof value === 'object') {
    return (
      value.name ||
      value.code ||
      value.unit ||
      value.symbol ||
      value.label ||
      value.material_name ||
      fallback
    );
  }
  return fallback;
}

function normalizeUnit(unit) {
  return getDisplayString(unit);
}

/* ------------------------------------------------------------------
 * Existing challan mapping
 * ------------------------------------------------------------------ */

function mapExistingItem(item) {
  return {
    material_id: item?.material_id || item?.materialId || '',

    purchase_order_item_id: item?.purchase_order_item_id || item?.purchaseOrderItemId || '',

    quantity: item?.quantity !== undefined && item?.quantity !== null ? String(item.quantity) : '',

    accepted_quantity:
      item?.accepted_quantity !== undefined && item?.accepted_quantity !== null
        ? String(item.accepted_quantity)
        : '',

    shortage_quantity:
      item?.shortage_quantity !== undefined && item?.shortage_quantity !== null
        ? String(item.shortage_quantity)
        : '',

    damaged_quantity:
      item?.damaged_quantity !== undefined && item?.damaged_quantity !== null
        ? String(item.damaged_quantity)
        : '',

    rejected_quantity:
      item?.rejected_quantity !== undefined && item?.rejected_quantity !== null
        ? String(item.rejected_quantity)
        : '',

    condition_status: item?.condition_status || 'GOOD',

    condition_notes: getDisplayString(item?.condition_notes),

    stored_at: getDisplayString(item?.stored_at),

    description: getDisplayString(item?.description),

    brand: getDisplayString(item?.brand),

    specification: getDisplayString(item?.specification),

    unit: normalizeUnit(item?.unit),

    remarks: getDisplayString(item?.remarks),
  };
}

function buildInitialForm(initialData) {
  if (!initialData) {
    return {
      ...EMPTY_FORM,
      items: [{ ...EMPTY_ITEM }],
    };
  }

  return {
    project_id: initialData.project_id || initialData.projectId || '',

    site_id: initialData.site_id || initialData.siteId || '',

    purchase_order_id: initialData.purchase_order_id || initialData.purchaseOrderId || '',

    vendor_id: initialData.vendor_id || initialData.vendorId || '',

    challan_date:
      initialData.challan_date || initialData.challanDate || new Date().toISOString().split('T')[0],

    site_address: initialData.site_address || initialData.siteAddress || '',

    gate_pass_received: Boolean(
      initialData.gate_pass_received ?? initialData.gatePassReceived ?? false,
    ),

    material_checked: Boolean(initialData.material_checked ?? initialData.materialChecked ?? false),

    general_remarks: initialData.general_remarks || initialData.generalRemarks || '',

    discrepancy_notes: initialData.discrepancy_notes || initialData.discrepancyNotes || '',

    attachment_url: initialData.attachment_url || initialData.attachmentUrl || '',

    items:
      Array.isArray(initialData.items) && initialData.items.length > 0
        ? initialData.items.map(mapExistingItem)
        : [{ ...EMPTY_ITEM }],
  };
}

/* ------------------------------------------------------------------
 * PO item → Delivery Challan item
 *
 * IMPORTANT:
 * Your PO response looks like:
 *
 * {
 *   ordered_quantity: "1.000",
 *   pending_quantity: "1.000",
 *   material: {...}
 * }
 *
 * Therefore pending_quantity becomes the default quantity
 * to receive.
 * ------------------------------------------------------------------ */

function mapPurchaseOrderItem(item) {
  const material = item?.material || {};

  const pendingQuantity =
    item?.pending_quantity !== undefined && item?.pending_quantity !== null
      ? normalizeNumber(item.pending_quantity)
      : normalizeNumber(item?.ordered_quantity);

  const materialId = item?.material_id || item?.materialId || material?.id || '';

  return {
    ...EMPTY_ITEM,

    material_id: materialId,

    purchase_order_item_id: item?.id || '',

    /*
     * Default received quantity to PO pending quantity.
     *
     * Example:
     * ordered_quantity = 1
     * received_quantity = 0
     * pending_quantity = 1
     *
     * → quantity = 1
     */
    quantity: pendingQuantity > 0 ? pendingQuantity.toFixed(3) : '',

    /*
     * Do NOT mark it accepted automatically.
     * User confirms acceptance after physical inspection.
     */
    accepted_quantity: '',

    shortage_quantity: '',

    damaged_quantity: '',

    rejected_quantity: '',

    condition_status: 'GOOD',

    condition_notes: '',

    stored_at: '',

    description:
      getDisplayString(item?.description) ||
      getDisplayString(material?.description) ||
      getDisplayString(material?.name) ||
      getDisplayString(material?.material_name) ||
      '',

    brand: getDisplayString(item?.brand) || getDisplayString(material?.brand) || '',

    specification:
      getDisplayString(item?.specification) || getDisplayString(material?.specification) || '',

    unit: normalizeUnit(item?.unit) || normalizeUnit(material?.unit) || '',

    remarks: '',
  };
}

/* ------------------------------------------------------------------
 * UI helpers
 * ------------------------------------------------------------------ */

function FieldError({ message }) {
  if (!message) return null;

  return (
    <span className="inos-error" style={{ display: 'block', marginTop: 4 }}>
      {message}
    </span>
  );
}

const qty = (value) =>
  Number(value || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  });

/* ------------------------------------------------------------------
 * Combobox
 * ------------------------------------------------------------------ */

function Combobox({
  options,
  value,
  onChange,
  placeholder = 'Select',
  searchPlaceholder = 'Search...',
  emptyText = 'No results.',
  invalid,
  id,
}) {
  const [open, setOpen] = useState(false);

  const selected = options.find((option) => String(option.value) === String(value));

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          className="cf-combo"
          style={{
            minHeight: 40,
            borderRadius: 10,
            fontSize: 'var(--fs-body)',
            ...(invalid ? { borderColor: 'var(--bad-dot)' } : null),
          }}
        >
          <span className={cn('truncate', !selected && 'cf-combo__placeholder')}>
            {selected ? selected.label : placeholder}
          </span>

          <ChevronsUpDown aria-hidden />
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="start"
        className="w-[var(--radix-popover-trigger-width)] min-w-[240px] p-0"
      >
        <Command
          filter={(itemValue, search) =>
            itemValue.toLowerCase().includes(search.toLowerCase()) ? 1 : 0
          }
        >
          <CommandInput placeholder={searchPlaceholder} />

          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>

            <CommandGroup>
              {options.map((option) => (
                <CommandItem
                  key={option.value}
                  value={`${option.label} ${option.value}`}
                  onSelect={() => {
                    onChange(String(option.value) === String(value) ? '' : option.value);

                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      'mr-2 h-4 w-4',
                      String(option.value) === String(value) ? 'opacity-100' : 'opacity-0',
                    )}
                  />

                  <span className="truncate">{option.label}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

/* ------------------------------------------------------------------
 * Main form
 * ------------------------------------------------------------------ */

export default function DeliveryChallanForm({
  initialData = null,

  projects = [],
  sites = [],
  vendors = [],
  materials = [],
  purchaseOrders = [],

  purchaseOrderItems = [],

  onSuccess,
  onCancel,
}) {
  const isEditMode = Boolean(initialData?.id);
  const [searchParams] = useSearchParams();

  const [form, setForm] = useState(() =>
    buildInitialForm(
      initialData || {
        project_id: searchParams.get('projectId') || searchParams.get('project_id') || '',
      },
    ),
  );
  const prefill = useSharedProjectData(form.project_id, 'challan', form, setForm, !isEditMode);

  const [errors, setErrors] = useState({});

  const [createDeliveryChallan, createState] = useCreateDeliveryChallanMutation();

  const [updateDeliveryChallan, updateState] = useUpdateDeliveryChallanMutation();

  const isSubmitting = createState.isLoading || updateState.isLoading;

  /* ---------------------------------------------------------------
   * Reset form when edit data changes
   * --------------------------------------------------------------- */

  useEffect(() => {
    if (initialData) setForm(buildInitialForm(initialData));
    setErrors({});
  }, [initialData]);

  /* ---------------------------------------------------------------
   * Selected lookups
   * --------------------------------------------------------------- */

  const selectedProject = useMemo(
    () => projects.find((project) => String(project.id) === String(form.project_id)),
    [projects, form.project_id],
  );

  const selectedPurchaseOrder = useMemo(
    () => purchaseOrders.find((po) => String(po.id) === String(form.purchase_order_id)),
    [purchaseOrders, form.purchase_order_id],
  );

  const selectedVendor = useMemo(
    () => vendors.find((vendor) => String(vendor.id) === String(form.vendor_id)),
    [vendors, form.vendor_id],
  );

  /* ---------------------------------------------------------------
   * Sites
   * --------------------------------------------------------------- */

  const availableSites = useMemo(() => {
    if (!form.project_id) {
      return sites;
    }

    return sites.filter(
      (site) => !site.project_id || String(site.project_id) === String(form.project_id),
    );
  }, [sites, form.project_id]);

  /* ---------------------------------------------------------------
   * Options
   * --------------------------------------------------------------- */

  const projectOptions = useMemo(
    () =>
      projects.map((project) => ({
        value: getId(project),

        label:
          getDisplayString(project.name) ||
          getDisplayString(project.project_name) ||
          getId(project),
      })),
    [projects],
  );

  /*
   * Only show useful PO records.
   *
   * We do NOT remove APPROVED POs.
   * Your supplied PO is:
   *
   * status: APPROVED
   */
  const filteredPurchaseOrders = useMemo(() => {
    if (!form.project_id) {
      return purchaseOrders;
    }

    return purchaseOrders.filter(
      (po) => !po.project_id || String(po.project_id) === String(form.project_id),
    );
  }, [purchaseOrders, form.project_id]);

  const purchaseOrderOptions = useMemo(
    () =>
      filteredPurchaseOrders.map((po) => ({
        value: getId(po),

        label:
          getDisplayString(po.po_number) ||
          getDisplayString(po.poNumber) ||
          getDisplayString(po.number) ||
          getId(po),
      })),
    [filteredPurchaseOrders],
  );

  const vendorOptions = useMemo(
    () =>
      vendors.map((vendor) => ({
        value: getId(vendor),

        label:
          getDisplayString(vendor.name) ||
          getDisplayString(vendor.agency_name) ||
          getDisplayString(vendor.vendor_name) ||
          getId(vendor),
      })),
    [vendors],
  );

  const materialOptions = useMemo(
    () =>
      materials.map((material) => ({
        value: getId(material),

        label: material.material_code
          ? `${getDisplayString(material.material_code)} — ${
              getDisplayString(material.name) ||
              getDisplayString(material.material_name) ||
              getId(material)
            }`
          : getDisplayString(material.name) ||
            getDisplayString(material.material_name) ||
            getId(material),
      })),
    [materials],
  );

  /* ---------------------------------------------------------------
   * Totals
   * --------------------------------------------------------------- */

  const totals = useMemo(
    () =>
      form.items.reduce(
        (acc, item) => {
          acc.quantity += normalizeNumber(item.quantity);

          acc.accepted += normalizeNumber(item.accepted_quantity);

          acc.shortage += normalizeNumber(item.shortage_quantity);

          acc.damaged += normalizeNumber(item.damaged_quantity);

          acc.rejected += normalizeNumber(item.rejected_quantity);

          return acc;
        },
        {
          quantity: 0,
          accepted: 0,
          shortage: 0,
          damaged: 0,
          rejected: 0,
        },
      ),
    [form.items],
  );

  /* ---------------------------------------------------------------
   * Helpers
   * --------------------------------------------------------------- */

  const clearError = (key) =>
    setErrors((current) => {
      if (!current[key]) {
        return current;
      }

      const next = {
        ...current,
      };

      delete next[key];

      return next;
    });

  const updateField = (field, value) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));

    clearError(field);
  };

  const updateItem = (index, field, value) => {
    setForm((current) => {
      const items = [...current.items];

      items[index] = {
        ...items[index],
        [field]: value,
      };

      return {
        ...current,
        items,
      };
    });

    clearError(`items.${index}.${field}`);

    clearError(`items.${index}.quantity_breakdown`);
  };

  const addItem = () => {
    setForm((current) => ({
      ...current,

      items: [
        ...current.items,
        {
          ...EMPTY_ITEM,
        },
      ],
    }));
  };

  const removeItem = (index) => {
    if (form.items.length === 1) {
      toast.error('Keep at least one material line.');

      return;
    }

    setForm((current) => ({
      ...current,

      items: current.items.filter((_, itemIndex) => itemIndex !== index),
    }));
  };

  /* ---------------------------------------------------------------
   * Project change
   * --------------------------------------------------------------- */

  const handleProjectChange = (projectId) => {
    setForm((current) => ({
      ...current,

      project_id: projectId,

      /*
       * Clear site if it belongs to another project.
       */
      site_id:
        current.site_id &&
        sites.some(
          (site) =>
            String(site.id) === String(current.site_id) &&
            site.project_id &&
            String(site.project_id) !== String(projectId),
        )
          ? ''
          : current.site_id,
    }));

    clearError('project_id');
  };

  /* ---------------------------------------------------------------
   * PURCHASE ORDER CHANGE
   *
   * This is the important part.
   * --------------------------------------------------------------- */

  const handlePurchaseOrderChange = (purchaseOrderId) => {
    const po = purchaseOrders.find((item) => String(item.id) === String(purchaseOrderId));

    if (!po) {
      setForm((current) => ({
        ...current,

        purchase_order_id: '',

        /*
         * Do not destroy manually entered lines
         * when PO is cleared.
         */
      }));

      return;
    }

    /*
     * PO items can come directly from:
     *
     * po.items
     *
     * or, if the API ever supplies them separately,
     * purchaseOrderItems.
     */
    const poItems =
      Array.isArray(po.items) && po.items.length > 0
        ? po.items
        : purchaseOrderItems.filter(
            (item) => String(item.purchase_order_id || item.purchaseOrderId) === String(po.id),
          );

    const mappedItems = poItems.length > 0 ? poItems.map(mapPurchaseOrderItem) : [];

    setForm((current) => ({
      ...current,

      purchase_order_id: purchaseOrderId,

      /*
       * PO is the source of truth.
       */
      vendor_id: po.vendor_id || po.vendorId || current.vendor_id || '',

      project_id: po.project_id || po.projectId || current.project_id || '',

      site_id: po.site_id || po.siteId || current.site_id || '',

      /*
       * Use PO shipping address when available.
       */
      site_address: po.ship_to_address || po.shipToAddress || current.site_address || '',

      /*
       * Populate all PO material lines.
       */
      items: mappedItems.length > 0 ? mappedItems : current.items,
    }));

    setErrors({});

    if (mappedItems.length > 0) {
      toast.success(
        `${mappedItems.length} material ${
          mappedItems.length === 1 ? 'line' : 'lines'
        } loaded from ${po.po_number || 'purchase order'}.`,
      );
    } else {
      toast.warning('Purchase order selected, but it has no material items.');
    }
  };

  /* ---------------------------------------------------------------
   * Material change
   * --------------------------------------------------------------- */

  const handleMaterialChange = (index, materialId) => {
    const material = materials.find((item) => String(item.id) === String(materialId));

    setForm((current) => {
      const items = [...current.items];

      const existingItem = items[index];

      items[index] = {
        ...existingItem,

        material_id: materialId,

        description:
          existingItem.description ||
          getDisplayString(material?.description) ||
          getDisplayString(material?.name) ||
          getDisplayString(material?.material_name) ||
          '',

        brand: existingItem.brand || getDisplayString(material?.brand) || '',

        specification:
          existingItem.specification || getDisplayString(material?.specification) || '',

        unit: existingItem.unit || normalizeUnit(material?.unit) || '',
      };

      return {
        ...current,
        items,
      };
    });

    clearError(`items.${index}.material_id`);
  };

  /* ---------------------------------------------------------------
   * Validation
   * --------------------------------------------------------------- */

  const validate = () => {
    const nextErrors = {};

    if (!form.project_id) {
      nextErrors.project_id = 'Pick a project.';
    }

    if (!form.challan_date) {
      nextErrors.challan_date = 'Pick a challan date.';
    }

    if (!form.items.length) {
      nextErrors.items = 'Add at least one material.';
    }

    form.items.forEach((item, index) => {
      if (!item.material_id) {
        nextErrors[`items.${index}.material_id`] = 'Pick a material.';
      }

      const quantity = normalizeNumber(item.quantity);

      if (quantity <= 0) {
        nextErrors[`items.${index}.quantity`] = 'Quantity must be above 0.';
      }

      const accepted = normalizeNumber(item.accepted_quantity);

      const shortage = normalizeNumber(item.shortage_quantity);

      const damaged = normalizeNumber(item.damaged_quantity);

      const rejected = normalizeNumber(item.rejected_quantity);

      if (accepted < 0) {
        nextErrors[`items.${index}.accepted_quantity`] = "Can't be negative.";
      }

      if (shortage < 0) {
        nextErrors[`items.${index}.shortage_quantity`] = "Can't be negative.";
      }

      if (damaged < 0) {
        nextErrors[`items.${index}.damaged_quantity`] = "Can't be negative.";
      }

      if (rejected < 0) {
        nextErrors[`items.${index}.rejected_quantity`] = "Can't be negative.";
      }

      const accountedFor = accepted + shortage + damaged + rejected;

      if (accountedFor > quantity + 0.0001) {
        nextErrors[`items.${index}.quantity_breakdown`] =
          "Accepted + shortage + damaged + rejected can't exceed the delivered quantity.";
      }
    });

    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      toast.error(Object.values(nextErrors)[0]);

      return false;
    }

    return true;
  };

  /* ---------------------------------------------------------------
   * Payload
   * --------------------------------------------------------------- */

  const buildPayload = () => ({
    project_id: form.project_id,

    ...(form.site_id
      ? {
          site_id: form.site_id,
        }
      : {}),

    ...(form.purchase_order_id
      ? {
          purchase_order_id: form.purchase_order_id,
        }
      : {}),

    ...(form.vendor_id
      ? {
          vendor_id: form.vendor_id,
        }
      : {}),

    challan_date: form.challan_date,

    ...(form.site_address
      ? {
          site_address: form.site_address,
        }
      : {}),

    gate_pass_received: Boolean(form.gate_pass_received),

    material_checked: Boolean(form.material_checked),

    ...(form.general_remarks
      ? {
          general_remarks: form.general_remarks,
        }
      : {}),

    ...(form.discrepancy_notes
      ? {
          discrepancy_notes: form.discrepancy_notes,
        }
      : {}),

    ...(form.attachment_url
      ? {
          attachment_url: form.attachment_url,
        }
      : {}),

    items: form.items.map((item) => ({
      material_id: item.material_id,

      ...(item.purchase_order_item_id
        ? {
            purchase_order_item_id: item.purchase_order_item_id,
          }
        : {}),

      quantity: normalizeNumber(item.quantity),

      accepted_quantity: normalizeNumber(item.accepted_quantity),

      shortage_quantity: normalizeNumber(item.shortage_quantity),

      damaged_quantity: normalizeNumber(item.damaged_quantity),

      rejected_quantity: normalizeNumber(item.rejected_quantity),

      condition_status: item.condition_status || 'GOOD',

      ...(item.condition_notes
        ? {
            condition_notes: item.condition_notes,
          }
        : {}),

      ...(item.stored_at
        ? {
            stored_at: item.stored_at,
          }
        : {}),

      ...(item.description
        ? {
            description: item.description,
          }
        : {}),

      ...(item.brand
        ? {
            brand: item.brand,
          }
        : {}),

      ...(item.specification
        ? {
            specification: item.specification,
          }
        : {}),

      ...(item.unit
        ? {
            unit: item.unit,
          }
        : {}),

      ...(item.remarks
        ? {
            remarks: item.remarks,
          }
        : {}),
    })),
  });

  /* ---------------------------------------------------------------
   * Submit
   * --------------------------------------------------------------- */

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (isSubmitting) return;

    if (!validate()) return;

    try {
      const payload = buildPayload();

      let response;

      if (isEditMode) {
        response = await updateDeliveryChallan({
          id: initialData.id,
          ...payload,
        }).unwrap();
      } else {
        response = await createDeliveryChallan(payload).unwrap();
      }

      toast.success(isEditMode ? 'Delivery challan updated.' : 'Delivery challan created.');

      onSuccess?.(response);
    } catch (error) {
      const message =
        error?.data?.message || error?.error || 'The delivery challan could not be saved.';

      toast.error(Array.isArray(message) ? message.join(', ') : message);
    }
  };

  const getError = (key) => errors[key];

  const itemErrorCount = Object.keys(errors).filter((key) => key.startsWith('items.')).length;

  /* ---------------------------------------------------------------
   * Render
   * --------------------------------------------------------------- */

  const projectLabel =
    getDisplayString(selectedProject?.name) ||
    getDisplayString(selectedProject?.project_name) ||
    '';

  const vendorLabel =
    getDisplayString(selectedPurchaseOrder?.agency_name) ||
    getDisplayString(selectedVendor?.name) ||
    getDisplayString(selectedVendor?.agency_name) ||
    '';

  const accountedTotal = totals.accepted + totals.shortage + totals.damaged + totals.rejected;


  return (
    <div className="min-h-screen bc-page-bg">
      {/* ── Sticky workspace chrome (BOQ language) ── */}
      <EditorHeader back="Delivery Challans" onBack={onCancel} busy={isSubmitting} crumb={isEditMode ? 'Edit' : 'New'}>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                disabled={isSubmitting}
                className="h-9 px-3 rounded-lg border border-[#B5C4B6] hover:bg-[#EAEEF0] text-[12.5px] font-semibold text-[#6B7B7C]"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              form="dc-workspace-form"
              disabled={isSubmitting}
              className="h-9 px-3 rounded-lg bg-[#1F453B] hover:opacity-90 text-white text-[12.5px] font-semibold flex items-center gap-1.5 disabled:opacity-60"
            >
              {isSubmitting ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
              {isEditMode ? 'Update Challan' : 'Save Challan'}
            </button>
          </EditorHeader>

      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <form id="dc-workspace-form" onSubmit={handleSubmit} noValidate className="space-y-6">
          {/* ── Details strip ── */}
          <EditorHero
            kind="Delivery challan"
            status={isEditMode ? 'editing' : 'new'}
            number={initialData?.challan_number}
            title={vendorLabel || 'Select a vendor'}
            totalLabel="Delivered quantity"
            total={totals.quantity.toLocaleString('en-IN')}
            sub={`${projectLabel || 'No project'} · Accepted ${totals.accepted} · Accounted ${accountedTotal}`}
          >
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              <div>
                <div className={labelCls}>Purchase order</div>
                <Combobox
                  options={purchaseOrderOptions}
                  value={form.purchase_order_id}
                  onChange={handlePurchaseOrderChange}
                  placeholder="Search purchase orders"
                  searchPlaceholder="PO number…"
                  emptyText="No purchase orders found."
                />
              </div>
              <div>
                <div className={labelCls}>
                  Project <span className="text-[#333333]">*</span>
                </div>
                <Combobox
                  options={projectOptions}
                  value={form.project_id}
                  onChange={handleProjectChange}
                  invalid={Boolean(getError('project_id'))}
                  placeholder="Select project"
                  searchPlaceholder="Search projects…"
                  emptyText="No projects found."
                />
                {getError('project_id') && (
                  <p className="text-[11.5px] text-[#333333] mt-1">{getError('project_id')}</p>
                )}
              </div>
              <div>
                <div className={labelCls}>Vendor</div>
                <Combobox
                  options={vendorOptions}
                  value={form.vendor_id}
                  onChange={(value) => updateField('vendor_id', value)}
                  placeholder="Select vendor"
                  searchPlaceholder="Search vendors…"
                  emptyText="No vendors found."
                />
              </div>
              <div>
                <div className={labelCls}>
                  Challan date <span className="text-[#333333]">*</span>
                </div>
                <input
                  type="date"
                  className={cn(inputCls, getError('challan_date') && 'border-[#333333]')}
                  value={form.challan_date}
                  onChange={(e) => updateField('challan_date', e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <div className={labelCls}>Site address</div>
                <input
                  className={inputCls}
                  value={form.site_address}
                  onChange={(e) => updateField('site_address', e.target.value)}
                  placeholder="Delivery location on site"
                />
              </div>
            </div>
          </EditorHero>

          <ActionRow onAdd={addItem} hint="What arrived: quantities and condition per material." count={form.items.length} />

          {/* ── Line items table (BOQ table language) ── */}
          <section className="bc-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] min-w-[960px]">
                <thead className="bg-[#EAEEF0] border-b border-[#B5C4B6]">
                  <tr>
                    <th className={cn(thCls, 'w-16 text-center whitespace-nowrap')}>S. No.</th>
                    <th className={cn(thCls, 'min-w-[180px]')}>Material</th>
                    <th className={cn(thCls, 'w-[72px]')}>Unit</th>
                    <th className={cn(thCls, 'w-[88px] text-right')}>Delivered</th>
                    <th className={cn(thCls, 'w-[88px] text-right')}>Accepted</th>
                    <th className={cn(thCls, 'w-[80px] text-right')}>Short</th>
                    <th className={cn(thCls, 'w-[88px] text-right')}>Damaged</th>
                    <th className={cn(thCls, 'w-[88px] text-right')}>Rejected</th>
                    <th className={cn(thCls, 'w-[120px]')}>Condition</th>
                    <th className={cn(thCls, 'min-w-[120px]')}>Notes</th>
                    <th className={cn(thCls, 'w-11')} />
                  </tr>
                </thead>
                <tbody>
                  {form.items.map((item, index) => {
                    const breakdownError = getError(`items.${index}.quantity_breakdown`);
                    return (
                      <tr
                        key={index}
                        className="border-b border-[#B5C4B6]/60 hover:bg-[#EAEEF0]/40 align-top"
                      >
                        <td className="p-2 text-center text-[#6B7B7C] tabular-nums">{index + 1}</td>
                        <td className="p-2">
                          <Combobox
                            options={materialOptions}
                            value={item.material_id}
                            onChange={(value) => handleMaterialChange(index, value)}
                            invalid={Boolean(getError(`items.${index}.material_id`))}
                            placeholder="Select material"
                            searchPlaceholder="Search materials…"
                            emptyText="No materials found."
                          />
                          {item.description ? (
                            <div className="text-[11px] text-[#6B7B7C] mt-1 truncate max-w-[220px]">
                              {item.description}
                            </div>
                          ) : null}
                        </td>
                        <td className="p-2">
                          <input
                            className={inputCls}
                            value={item.unit}
                            onChange={(e) => updateItem(index, 'unit', e.target.value)}
                            placeholder="Unit"
                          />
                        </td>
                        {[
                          ['quantity', 'Delivered'],
                          ['accepted_quantity', 'Accepted'],
                          ['shortage_quantity', 'Short'],
                          ['damaged_quantity', 'Damaged'],
                          ['rejected_quantity', 'Rejected'],
                        ].map(([field]) => (
                          <td key={field} className="p-2">
                            <input
                              type="number"
                              min="0"
                              step="any"
                              className={cn(inputCls, 'text-right tabular-nums')}
                              value={item[field]}
                              onChange={(e) => updateItem(index, field, e.target.value)}
                              aria-label={field}
                            />
                          </td>
                        ))}
                        <td className="p-2">
                          <select
                            className={inputCls}
                            value={item.condition_status || 'GOOD'}
                            onChange={(e) => updateItem(index, 'condition_status', e.target.value)}
                          >
                            {CONDITION_OPTIONS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-2">
                          <input
                            className={inputCls}
                            value={item.condition_notes}
                            onChange={(e) => updateItem(index, 'condition_notes', e.target.value)}
                            placeholder="Condition notes"
                          />
                          {breakdownError ? (
                            <p className="text-[11px] text-[#333333] mt-1">{breakdownError}</p>
                          ) : null}
                        </td>
                        <td className="p-2">
                          <button
                            type="button"
                            onClick={() => removeItem(index)}
                            disabled={form.items.length <= 1}
                            className="h-9 w-9 rounded-lg border border-[#B5C4B6] hover:bg-[#EAEEF0] flex items-center justify-center text-[#6B7B7C] disabled:opacity-40"
                            aria-label="Remove line"
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {getError('items') && (
              <div className="px-5 py-3 text-[12.5px] text-[#333333] bg-[#EAEEF0] border-t border-[#B5C4B6]">
                {getError('items')}
              </div>
            )}
          </section>

          {/* ── Receiving checks & notes ── */}
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-6">
          <section className="bc-card p-5 md:p-6">
            <div className="text-[10.5px] normal-case tracking-widest text-[#B5C4B6] mb-4">
              Receiving checks & notes
            </div>
            <div className="flex flex-wrap gap-2 mb-5">
              {[
                ['gate_pass_received', 'Gate pass received'],
                ['material_checked', 'Material checked'],
              ].map(([key, label]) => {
                const on = Boolean(form[key]);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => updateField(key, !on)}
                    className={cn(
                      'h-9 px-3 rounded-lg text-[12.5px] font-semibold flex items-center gap-1.5 border',
                      on
                        ? 'bg-[#1F453B] text-white border-[#1F453B]'
                        : 'bg-white text-[#6B7B7C] border-[#B5C4B6] hover:bg-[#EAEEF0]',
                    )}
                  >
                    <Check size={14} style={{ opacity: on ? 1 : 0.35 }} />
                    {label}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <div className={labelCls}>General remarks</div>
                <textarea
                  rows={3}
                  className={cn(inputCls, 'h-auto py-2')}
                  value={form.general_remarks}
                  onChange={(e) => updateField('general_remarks', e.target.value)}
                  placeholder="e.g. Received by site supervisor"
                />
              </div>
              <div>
                <div className={labelCls}>Discrepancy notes</div>
                <textarea
                  rows={3}
                  className={cn(inputCls, 'h-auto py-2')}
                  value={form.discrepancy_notes}
                  onChange={(e) => updateField('discrepancy_notes', e.target.value)}
                  placeholder="Shortages, damages or rejections"
                />
              </div>
              <div className="md:col-span-2">
                <div className={labelCls}>Attachment link</div>
                <input
                  type="url"
                  className={inputCls}
                  value={form.attachment_url}
                  onChange={(e) => updateField('attachment_url', e.target.value)}
                  placeholder="https://…"
                />
              </div>
            </div>
          </section>
          <section className="bc-card p-5 md:p-6 h-fit">
            <div className={cn(labelCls, 'mb-4')}>Quantity summary</div>
            <div className="space-y-2.5 text-[13px] text-[#333333] tabular-nums">
              <div className="flex justify-between"><span>Delivered</span><span>{totals.quantity}</span></div>
              <div className="flex justify-between"><span>Accepted</span><span>{totals.accepted}</span></div>
              <div className="flex justify-between"><span>Short</span><span>{totals.shortage}</span></div>
              <div className="flex justify-between"><span>Damaged</span><span>{totals.damaged}</span></div>
              <div className="flex justify-between"><span>Rejected</span><span>{totals.rejected}</span></div>
            </div>
          </section>
          </div>
        </form>
      </main>
    </div>
  );
}
