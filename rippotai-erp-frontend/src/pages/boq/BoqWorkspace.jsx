import { useGetDocCapabilitiesQuery } from '@/api/doc-flow/doc-flow.api';
import ShareDocument from '@/components/record-context/ShareDocument';
import BoqReview from '@/components/commerce-documents/BoqReview';
import BoqApprovalWorkflow from '@/components/boqs/BoqApprovalWorkflow';
import { appConfirm, appPrompt } from '@/lib/app-dialog';
import { useEffect, useState, useCallback, useRef } from 'react';
import BoqDocument, {
  BOQ_VARIANTS,
  boqFileName,
} from '@/components/commerce-documents/BoqDocument';
import { downloadWhenReady, OFFSCREEN_STYLE } from '@/components/print-document/commerce';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { getBoqAccess } from '@/lib/boq-access';
import { toast } from 'sonner';
import { useDebouncedCallback } from '@/hooks/useDebouncedCallback';
import {
  ArrowLeft,
  Plus,
  Copy,
  Download,
  MoreHorizontal,
  Send,
  CheckCircle2,
  Loader2,
  GitBranch,
  Sparkles,
  AlertCircle,
  Eye,
  Lock,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';

import {
  useGetBoqByIdQuery,
  useUpdateBoqMutation,
  useDeleteBoqMutation,
  useAddBoqCategoryMutation,
  useUpdateBoqCategoryMutation,
  useReorderBoqCategoriesMutation,
  useDeleteBoqCategoryMutation,
  useAddBoqItemMutation,
  useUpdateBoqItemMutation,
  useDeleteBoqItemMutation,
  useReorderBoqItemsMutation,
  useBulkUpdateBoqItemsMutation,
  useAddBoqMiscellaneousMutation,
  useUpdateBoqMiscellaneousMutation,
  useDeleteBoqMiscellaneousMutation,
  useSubmitBoqForApprovalMutation,
  useApproveBoqMutation,
  useDuplicateBoqVersionMutation,
  useCreateBoqNewVersionMutation,
  useExportBoqExcelMutation,
  useApplyBoqTermsMutation,
} from '../../api/boq/boq.api';
import { isBoqDisabled } from '../../hooks/constants';
import { useCreateDocumentMutation } from '../../api/documents/document.api';
import { SaveChip } from '../../components/boqs/StatusIndicators';
import { LockedEditModal } from '../../components/boqs/LockedEditModal';
import { AddCategoryPanel } from '../../components/boqs/AddCategoryPanel';
import { ItemDetailDrawer } from '../../components/boqs/ItemDetailDrawer';
import { CategoryBlock } from '../../components/boqs/CategoryBlock';
import { AddItemPicker } from '../../components/boqs/AddItemPicker';
import { BulkActionBar } from '../../components/boqs/BulkActionBar';
import { BoqSummaryHeader } from '../../components/boqs/BoqSummaryHeader';
import { CostSummaryPanel } from '../../components/boqs/CostSummaryPanel';
import { PreExportChecklistModal } from '../../components/boqs/PreExportCheckModal';

export default function BoqWorkspace() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();

  const { data: boq, isLoading, refetch } = useGetBoqByIdQuery(id);
  const [updateBoq] = useUpdateBoqMutation();
  const [deleteBoq] = useDeleteBoqMutation();
  const [addCategory] = useAddBoqCategoryMutation();
  const [updateCategory, { isLoading: renamingCategory }] = useUpdateBoqCategoryMutation();
  const [reorderCategories] = useReorderBoqCategoriesMutation();
  const [reorderingCategories, setReorderingCategories] = useState(false);
  const [deleteCategory] = useDeleteBoqCategoryMutation();
  const [addItem] = useAddBoqItemMutation();
  const [updateItem, { isLoading: isSavingItem }] = useUpdateBoqItemMutation();
  const [deleteItem] = useDeleteBoqItemMutation();
  const [reorderItems] = useReorderBoqItemsMutation();
  const [bulkUpdateItems] = useBulkUpdateBoqItemsMutation();
  const [addMiscellaneous] = useAddBoqMiscellaneousMutation();
  const [updateMiscellaneous] = useUpdateBoqMiscellaneousMutation();
  const [deleteMiscellaneous] = useDeleteBoqMiscellaneousMutation();
  const [submitForApproval] = useSubmitBoqForApprovalMutation();
  const [approveBoq, { isLoading: approving }] = useApproveBoqMutation();
  const [createDocument] = useCreateDocumentMutation();
  const [attaching, setAttaching] = useState(false);
  const [duplicateVersion] = useDuplicateBoqVersionMutation();
  const [createNewVersion, { isLoading: creatingVersion }] = useCreateBoqNewVersionMutation();
  const [exportExcel] = useExportBoqExcelMutation();
  // PDF copies are rendered with the shared print kit (off-screen) and captured page by page.
  const pdfRef = useRef(null);
  const [pdfVariant, setPdfVariant] = useState(null);
  const [applyBoqTerms, { isLoading: applyingTerms }] = useApplyBoqTermsMutation();

  const [saveState, setSaveState] = useState('idle');
  const [addCatOpen, setAddCatOpen] = useState(false);
  const [customCatOpen, setCustomCatOpen] = useState(false);
  const [customCatName, setCustomCatName] = useState('');
  const [detailItem, setDetailItem] = useState(null);
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [dupOpen, setDupOpen] = useState(false);
  const [dupReason, setDupReason] = useState('Revision');
  const [dupNote, setDupNote] = useState('');
  const [approvalOpen, setApprovalOpen] = useState(false);
  const [preExportVariant, setPreExportVariant] = useState(null);
  const [lockedOpen, setLockedOpen] = useState(false);
  const [pickerFor, setPickerFor] = useState(null);

  const disabled = isBoqDisabled(boq);
  const { canEdit, canCreate, canDelete, canSubmit, canApprove: hasNativeApproval } = getBoqAccess(boq, user);
  const canReorderCategories = !disabled && canEdit;
  const { data: approval } = useGetDocCapabilitiesQuery({ type: 'boq', id }, { skip: !id });
  const { data: uploadApproval } = useGetDocCapabilitiesQuery('document');
  const canApprove = hasNativeApproval && !!approval?.canReview;
  const onLockedEdit = useCallback(() => {
    if (canCreate) setLockedOpen(true);
    else toast.info('This BOQ revision is locked.');
  }, [canCreate]);

  const withSaveChip = async (promise) => {
    setSaveState('saving');
    try {
      const result = await promise;
      setSaveState('saved');
      setTimeout(() => setSaveState((s) => (s === 'saved' ? 'idle' : s)), 1500);
      return result;
    } catch (e) {
      if (e?.status === 423 || e?.originalStatus === 423) {
        toast.error('This BOQ is locked. Duplicate to edit.');
      } else {
        toast.error('Save failed');
      }
      setSaveState('error');
      return undefined;
    }
  };

  const debouncedUpdateBoq = useDebouncedCallback(
    (patch) => withSaveChip(updateBoq({ id, ...patch }).unwrap()),
    800,
  );

  const patchItem = (itemId, patch) =>
    withSaveChip(updateItem({ boqId: id, itemId, ...patch }).unwrap());

  const handleApplyTerms = (termsTemplateId, version) =>
    withSaveChip(
      applyBoqTerms({ id, terms_template_id: termsTemplateId, version })
        .unwrap()
        .then((updated) => {
          toast.success('Terms applied');
          return updated;
        }),
    );

  // ---- Miscellaneous entries (Contingency, Mobilization, etc.) ----

  const handleAddMisc = async (payload) => {
    if (!canCreate) return toast.error('You do not have permission to add BOQ charges.');
    try {
      await withSaveChip(addMiscellaneous({ boqId: id, ...payload }).unwrap());
      toast.success('Miscellaneous entry added');
    } catch {
      toast.error('Failed to add entry');
    }
  };

  const handleUpdateMisc = async (miscId, payload) => {
    try {
      await withSaveChip(updateMiscellaneous({ boqId: id, miscId, ...payload }).unwrap());
      toast.success('Miscellaneous entry updated');
    } catch {
      toast.error('Failed to update entry');
    }
  };

  const handleDeleteMisc = async (miscId) => {
    if (!canDelete) return toast.error('You do not have permission to delete BOQ charges.');
    try {
      await withSaveChip(deleteMiscellaneous({ boqId: id, miscId }).unwrap());
      toast.success('Miscellaneous entry removed');
    } catch {
      toast.error('Failed to remove entry');
    }
  };

  const toggleHide = async (itemId, hide) => {
    try {
      await updateItem({ boqId: id, itemId, hidden: hide }).unwrap();
      toast.success(hide ? 'Row hidden from client copy' : 'Row visible again');
    } catch {
      toast.error('Update failed');
    }
  };

  const createNewVersionFromLock = async () => {
    try {
      const data = await createNewVersion({ id }).unwrap();
      toast.success(`Created ${data.boq_number || 'new revision'}`);
      setLockedOpen(false);
      nav(`/ledger/boq/${data.id}`);
    } catch {
      toast.error('Failed to create new revision');
    }
  };

  const handleAddItem = (cid) => {
    if (!canCreate) return toast.error('You do not have permission to add BOQ items.');
    setPickerFor({ cid });
  };

  const addItemFromPicker = async ({ payload, targetCategoryId, newCategoryName }) => {
    if (!canCreate || !pickerFor) return;
    try {
      let cid = targetCategoryId || pickerFor.cid;
      if (newCategoryName) {
        const created = await addCategory({
          boqId: id,
          name: newCategoryName,
          include_items: false,
        }).unwrap();
        const cat = (created.categories || []).find((c) => c.name === newCategoryName);
        if (!cat) throw new Error('Category creation failed');
        cid = cat.id;
      }
      await addItem({ boqId: id, categoryId: cid, ...payload }).unwrap();
      toast.success('Item added');
      setPickerFor(null);
    } catch (error) {
      throw error;
    }
  };

  const handleDeleteItem = async (itemId) => {
    if (!canDelete) return toast.error('You do not have permission to delete BOQ items.');
    const item = boq.items.find((i) => i.id === itemId);
    if (!item) return;
    try {
      await deleteItem({ boqId: id, itemId }).unwrap();
      toast('Item deleted', {
        action: canCreate ? {
          label: 'Undo',
          onClick: async () => {
            try {
              await addItem({
                boqId: id,
                categoryId: item.category_id,
                description: item.description,
                location: item.location,
                unit: item.unit,
                quantity: item.quantity,
                rate: item.rate,
                calc_type: item.calc_type,
                notes: item.notes,
                detail: item.detail,
                amount: item.amount,
              }).unwrap();
              toast.success('Restored');
            } catch {
              toast.error('Undo failed');
            }
          },
        } : undefined,
        duration: 5000,
      });
    } catch {
      toast.error('Delete failed');
    }
  };

  const handleDuplicateItem = async (itemId) => {
    if (!canCreate) return toast.error('You do not have permission to add BOQ items.');
    const item = boq.items.find((i) => i.id === itemId);
    if (!item) return;
    try {
      await addItem({
        boqId: id,
        categoryId: item.category_id,
        description: item.description + ' (copy)',
        location: item.location,
        unit: item.unit,
        quantity: item.quantity,
        rate: item.rate,
        calc_type: item.calc_type,
        notes: item.notes,
        detail: item.detail,
        amount: item.amount,
      }).unwrap();
    } catch {
      toast.error('Duplicate failed');
    }
  };

  // Category rows are dragged by their ⋮⋮ handle; items stay hidden while a category moves.
  const [draggingCategory, setDraggingCategory] = useState(false);
  const categorySensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const catKey = (cid) => `boq-cat:${cid}`;
  const onCategoryDragEnd = ({ active, over }) => {
    setDraggingCategory(false);
    if (!over || active.id === over.id) return;
    const from = boq.categories.findIndex((c) => catKey(c.id) === active.id);
    const to = boq.categories.findIndex((c) => catKey(c.id) === over.id);
    if (from < 0 || to < 0) return;
    void moveCategory(from, to - from);
  };

  const moveCategory = async (index, direction) => {
    const next = index + direction;
    if (!canReorderCategories || reorderingCategories || next < 0 || next >= boq.categories.length)
      return;
    const orderedIds = arrayMove(boq.categories, index, next).map((category) => category.id);
    setReorderingCategories(true);
    try {
      await reorderCategories({ boqId: id, orderedIds }).unwrap();
      await refetch();
    } catch (error) {
      toast.error(error?.data?.message || 'Could not rearrange categories.');
    } finally {
      setReorderingCategories(false);
    }
  };

  const handleReorderItems = async (cid, orderedIds) => {
    try {
      await reorderItems({ boqId: id, categoryId: cid, orderedIds }).unwrap();
    } catch {
      toast.error('Reorder failed');
    }
  };

  const handleRenameCategory = async (category) => {
    const name = (await appPrompt('Category name', category.name))?.trim();
    if (name == null || name === category.name) return;
    if (!name || name.length > 255) {
      toast.error('Enter a category name between 1 and 255 characters.');
      return;
    }
    try {
      await updateCategory({ boqId: id, categoryId: category.id, name }).unwrap();
      toast.success('Category renamed');
    } catch (error) {
      toast.error(error?.data?.message || 'Could not rename category.');
    }
  };

  const handleDeleteCategory = async (cid) => {
    if (!canDelete) return toast.error('You do not have permission to delete BOQ categories.');
    if (!(await appConfirm('Delete this category and all its items?'))) return;
    try {
      await deleteCategory({ boqId: id, categoryId: cid }).unwrap();
      toast.success('Category removed');
    } catch {
      toast.error('Delete failed');
    }
  };

  const addCustomCategory = async () => {
    if (!canCreate || !customCatName.trim()) return;
    try {
      await addCategory({ boqId: id, name: customCatName }).unwrap();
      toast.success('Category added');
      setCustomCatOpen(false);
      setCustomCatName('');
    } catch {
      toast.error('Failed');
    }
  };

  const handleBulkAction = async (op, value) => {
    if (selectedIds.size === 0) return;
    try {
      await bulkUpdateItems({
        boqId: id,
        ids: [...selectedIds],
        op,
        value,
      }).unwrap();
      setSelectedIds(new Set());
      toast.success(op === 'delete' ? 'Deleted' : 'Updated');
    } catch {
      toast.error('Bulk action failed');
    }
  };

  const handleDuplicateVersion = async () => {
    try {
      const data = await duplicateVersion({
        id,
        reason: dupReason,
        note: dupNote,
      }).unwrap();
      toast.success(`Created ${data.version}`);
      setDupOpen(false);
      nav(`/ledger/boq/${data.id}`);
    } catch {
      toast.error('Duplicate failed');
    }
  };

  const handleSubmitForApproval = async () => {
    if (!canSubmit) return;
    try {
      await submitForApproval({ id, note: 'Please review' }).unwrap();
      toast.success('Submitted for approval');
    } catch {
      toast.error('Submit failed');
    }
  };

  // Approve → lock, then render the client copy with the print kit (new format) and attach it to
  // the project's Documents (category "Approvals"). No server-side PDF template is involved.
  const handleApprove = async () => {
    if (!canApprove) return;
    let approved;
    try {
      approved = await approveBoq({ id, remarks: 'Approved' }).unwrap();
      setApprovalOpen(false);
    } catch (e) {
      toast.error(e?.data?.message || 'Approve failed');
      return;
    }
    const tid = `boq-approve-${Date.now()}`;
    toast.loading('BOQ approved and locked — attaching the PDF to documents…', { id: tid });
    setAttaching(true);
    try {
      const doc = approved && approved.id ? { ...boq, ...approved } : boq;
      setPdfVariant('client');
      const fileName = boqFileName(doc, 'client');
      const blob = await downloadWhenReady(() => pdfRef.current, fileName, {
        title: `BOQ — ${doc?.project?.name || doc?.title || ''}`,
        output: 'blob',
      });
      const projectId = doc?.project_id || doc?.project?.id;
      if (!blob || !projectId) throw new Error('No PDF or project');
      await createDocument({
        data: {
          projectId,
          title: `BOQ ${doc.boq_number || ''} Rev ${doc.version || 1} — approved`
            .replace(/\s+/g, ' ')
            .trim(),
          category: 'Approvals',
          status: uploadApproval?.canReview ? 'approved' : 'draft',
          visibility: 'external',
          docType: 'generated',
          docNo: doc.boq_number,
          documentDate: new Date().toISOString().slice(0, 10),
          remarks: 'Client copy generated on approval',
        },
        file: new File([blob], fileName, { type: 'application/pdf' }),
      }).unwrap();
      toast.success('BOQ approved — PDF attached to documents › approvals', { id: tid });
    } catch (e) {
      console.error('Attach approved BOQ PDF failed', e);
      toast.error(
        "BOQ approved, but the PDF couldn't be attached. Download it from export instead.",
        { id: tid },
      );
    } finally {
      setPdfVariant(null);
      setAttaching(false);
    }
  };

  const handleExportExcel = async () => {
    try {
      await exportExcel({
        boqId: id,
        filename: boqFileName(boq).replace(/\.pdf$/, '.xlsx'),
      }).unwrap();
      toast.success('Excel downloaded');
    } catch {
      toast.error('Export failed');
    }
  };

  const doExportPdf = async (variant) => {
    const id_ = `boq-pdf-${Date.now()}`;
    setPdfVariant(variant);
    toast.loading('Preparing the BOQ…', { id: id_ });
    try {
      await downloadWhenReady(() => pdfRef.current, boqFileName(boq, variant), {
        title: `BOQ — ${boq?.project?.name || boq?.title || ''} (${BOQ_VARIANTS[variant] || variant})`,
      });
      toast.success(`BOQ (${(BOQ_VARIANTS[variant] || variant).toLowerCase()}) downloaded`, {
        id: id_,
      });
      setPreExportVariant(null);
    } catch (e) {
      console.error('BOQ PDF failed', e);
      toast.error("Couldn't create the PDF. Try again.", { id: id_ });
    } finally {
      setPdfVariant(null);
    }
  };

  // Keyboard shortcuts + click-outside to clear selection
  useEffect(() => {
    const onKey = (e) => {
      if (!canEdit || disabled) return;
      const isInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        toast.success('All changes are auto-saved');
      }
      if (e.key === 'Delete' && !isInput && selectedIds.size > 0) {
        e.preventDefault();
        handleBulkAction('delete');
      }
      if (e.key === 'Escape' && selectedIds.size > 0) {
        e.preventDefault();
        setSelectedIds(new Set());
      }
    };
    const onClick = (e) => {
      if (selectedIds.size === 0) return;
      const t = e.target;
      if (
        !t.closest ||
        t.closest('[data-testid="boq-main-table"]') ||
        t.closest('[data-testid="bulk-action-bar"]') ||
        t.closest('[role="menu"]') ||
        t.closest('[data-radix-popper-content-wrapper]')
      )
        return;
      setSelectedIds(new Set());
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('click', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('click', onClick);
    };
    // eslint-disable-next-line
  }, [selectedIds, canEdit, disabled]);

  if (isLoading || !boq) {
    return (
      <div className="min-h-screen bc-page-bg flex items-center justify-center">
        <div className="flex items-center gap-2 text-[#6B7B7C]">
          <Loader2 size={16} className="animate-spin" /> Loading BOQ…
        </div>
      </div>
    );
  }

  const existingCategories = new Set(boq.categories.map((c) => c.name.toLowerCase().trim()));
  const attentionCount = boq.items.filter(
    (i) => !i.unit || (i.calc_type !== 'L' && (!i.quantity || !i.rate)),
  ).length;
  const itemsByCat = (cid) =>
    boq.items.filter((i) => i.category_id === cid).sort((a, b) => a.order - b.order);

  const onSelectItem = (iid, checked) =>
    setSelectedIds((s) => {
      const n = new Set(s);
      checked ? n.add(iid) : n.delete(iid);
      return n;
    });
  const onSelectCategory = (cid, checked) =>
    setSelectedIds((s) => {
      const n = new Set(s);
      itemsByCat(cid).forEach((i) => (checked ? n.add(i.id) : n.delete(i.id)));
      return n;
    });

  return (
    <div className="min-h-screen bc-page-bg">
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-[#B5C4B6]">
        <div className="h-14 px-4 lg:px-8 flex items-center gap-3">
          <button
            onClick={() => nav('/ledger/boq/all')}
            className="flex items-center gap-2 text-[13px] text-[#6B7B7C] hover:text-[#333333]"
            data-testid="back-to-boq-dashboard"
          >
            <ArrowLeft size={15} /> BOQ Dashboard
          </button>
          <div className="text-[12px] text-[#B5C4B6] hidden md:flex items-center gap-2">
            <span>/</span>
            <span className="text-[#6B7B7C]">BOQ</span>
            {(boq.project_name?.trim() || boq.project?.name?.trim()) && (
              <>
                <span aria-hidden="true">/</span>
                <span className="text-[#333333] font-medium truncate max-w-[300px]">
                  {boq.project_name?.trim() || boq.project?.name?.trim()}
                </span>
              </>
            )}
          </div>
          <div className="ml-3">
            <SaveChip state={saveState} />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <ShareDocument type="boq" id={id} projectId={boq.project_id ?? boq.project?.id} label="Team Link or File" />
            {disabled && (
              <span className="text-[11px] text-[#333333] flex items-center gap-1">
                <Lock size={12} /> Locked
              </span>
            )}
            {canCreate && (
              <button
                onClick={() => setDupOpen(true)}
                className="h-9 px-3 rounded-lg border border-[#B5C4B6] hover:bg-[#EAEEF0] text-[12.5px] font-semibold text-[#6B7B7C] flex items-center gap-1.5"
                data-testid="duplicate-version-btn"
              >
                <Copy size={13} /> Duplicate Revision
              </button>
            )}
            <button
              onClick={() => nav(`/ledger/boq/${id}/versions`)}
              className="h-9 px-3 rounded-lg border border-[#B5C4B6] hover:bg-[#EAEEF0] text-[12.5px] font-semibold text-[#6B7B7C] flex items-center gap-1.5"
            >
              <GitBranch size={13} /> Revisions
            </button>
            <button
              onClick={() => setPreExportVariant('client')}
              className="h-9 px-3 rounded-lg bg-[#1F453B] hover:opacity-90 text-white text-[12.5px] font-semibold flex items-center gap-1.5"
              data-testid="download-boq-btn"
              title="Download BOQ (PDF)"
            >
              <Download size={13} /> Download BOQ
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="h-9 w-9 rounded-lg border border-[#B5C4B6] hover:bg-[#EAEEF0] flex items-center justify-center">
                  <MoreHorizontal size={15} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onClick={() => nav(`/ledger/boq/${id}/preview`)}>
                  <Eye size={13} className="mr-2" /> Preview BOQ
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleExportExcel}>Export Excel</DropdownMenuItem>
                <DropdownMenuItem onClick={() => setPreExportVariant('internal')}>
                  Download Internal Copy (PDF)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setPreExportVariant('quantity_only')}>
                  Download Quantity-Only Copy (PDF)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setPreExportVariant('vendor_enquiry')}>
                  Download Vendor Enquiry (PDF)
                </DropdownMenuItem>
                {canDelete && !disabled && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-[#333333]"
                      onClick={async () => {
                        if (await appConfirm('Archive this BOQ?')) {
                          await deleteBoq(id).unwrap();
                          toast.success('Archived');
                          nav('/boq');
                        }
                      }}
                    >
                      Archive / Delete Draft
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <main className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        <BoqApprovalWorkflow key={id} boq={boq} busy={saveState === 'saving' || isSavingItem} refreshBoq={refetch}>
          {canSubmit && (
            <button
              onClick={handleSubmitForApproval}
              className="h-9 px-3 rounded-lg border border-[#B5C4B6] text-[#1F453B] text-[12.5px] font-semibold flex items-center gap-1.5"
              data-testid="submit-approval-btn"
            >
              <Send size={13} /> Submit for Team Review
            </button>
          )}
          {canApprove && (
            <button
              onClick={() => setApprovalOpen(true)}
              className="h-9 px-3 rounded-lg border border-[#B5C4B6] text-[#1F453B] text-[12.5px] font-semibold flex items-center gap-1.5"
              data-testid="approve-btn"
            >
              <CheckCircle2 size={13} /> Approve Internally
            </button>
          )}
        </BoqApprovalWorkflow>
        {canEdit ? (
          <>
            <BoqSummaryHeader boq={boq} disabled={disabled} />

            <section className="flex items-center gap-3 flex-wrap">
              <button
                disabled={!canCreate}
                onClick={() => (disabled ? onLockedEdit() : setAddCatOpen(true))}
                className="h-10 px-4 rounded-xl border-2 border-[#1F453B] text-[#333333] hover:bg-[#EAEEF0] text-[13px] font-semibold flex items-center gap-2"
                data-testid="add-category-btn"
              >
                <Plus size={15} /> Add Category
              </button>
              <button
                disabled={!canCreate}
                onClick={() => (disabled ? onLockedEdit() : setCustomCatOpen(true))}
                className="h-10 px-4 rounded-xl border border-[#B5C4B6] bg-white hover:bg-[#EAEEF0] text-[13px] font-semibold text-[#6B7B7C] flex items-center gap-2"
                data-testid="add-custom-category-btn"
              >
                <Plus size={14} /> Custom Category
              </button>
              <div className="text-[12px] text-[#B5C4B6] hidden md:block">
                Pick a category — its standard items, units and rates are added automatically.
              </div>
              <div className="ml-auto flex items-center gap-3">
                {attentionCount > 0 && (
                  <span className="text-[11.5px] font-semibold text-[#333333] bg-[#EAEEF0] px-2.5 py-1 rounded-full flex items-center gap-1">
                    <AlertCircle size={11} /> {attentionCount} require attention
                  </span>
                )}
                <span className="text-[12px] text-[#6B7B7C]">
                  {boq.categories.length} categories · {boq.items.length} line items
                </span>
                {boq.categories.length > 0 && !canReorderCategories && (
                  <span className="text-[12px] text-[#6B7B7C]">
                    {disabled
                      ? 'Category order is locked.'
                      : 'BOQ edit permission is required to move categories.'}
                  </span>
                )}
              </div>
            </section>

            {boq.categories.length === 0 ? (
              <section className="bc-card p-14 text-center">
                <div className="w-14 h-14 rounded-2xl bg-[#EAEEF0] flex items-center justify-center mx-auto mb-4">
                  <Sparkles size={22} className="text-[#333333]" />
                </div>
                <h2 className="text-[18px] font-bold text-[#333333]">Start Building Your BOQ</h2>
                <p className="text-[13px] text-[#6B7B7C] mt-1 mb-5">
                  Choose a predefined category to automatically add its standard items, units and
                  rates.
                </p>
                <div className="flex items-center justify-center gap-2">
                  <button
                    disabled={!canCreate}
                    onClick={() => (disabled ? onLockedEdit() : setAddCatOpen(true))}
                    className="h-10 px-4 rounded-xl bg-[#1F453B] hover:bg-[#1F453B] text-white text-[13px] font-semibold"
                    data-testid="empty-add-category"
                  >
                    Add First Category
                  </button>
                  <button
                    disabled={!canCreate}
                    onClick={() => (disabled ? onLockedEdit() : setCustomCatOpen(true))}
                    className="h-10 px-4 rounded-xl border border-[#B5C4B6] hover:bg-[#EAEEF0] text-[13px] font-semibold text-[#6B7B7C]"
                  >
                    Create Custom Category
                  </button>
                </div>
              </section>
            ) : (
              <section className="bc-card overflow-hidden" data-testid="boq-main-table">
                <div className="overflow-x-auto">
                  <table className="w-full text-[13px]">
                    <thead className="text-[10.5px] normal-case tracking-widest text-[#B5C4B6] bg-[#EAEEF0] border-b border-[#B5C4B6] sticky top-0">
                      <tr>
                        <th className="p-2 w-11"></th>
                        <th className="p-2 text-center w-11 whitespace-nowrap">S. No.</th>
                        <th className="p-2 text-left">Description</th>
                        <th className="p-2 text-left w-[120px]">Notes</th>
                        <th className="p-2 text-left w-[120px]">Location</th>
                        <th className="p-2 text-left w-[92px]">Unit</th>
                        <th className="p-2 text-right w-[80px]">Quantity</th>
                        <th className="p-2 text-right w-[100px]">Rate</th>
                        <th className="p-2 text-center w-[70px]">Type</th>
                        <th className="p-2 text-right w-[120px]">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      <DndContext
                        sensors={categorySensors}
                        collisionDetection={closestCenter}
                        measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
                        onDragStart={() => setDraggingCategory(true)}
                        onDragCancel={() => setDraggingCategory(false)}
                        onDragEnd={onCategoryDragEnd}
                      >
                        <SortableContext
                          items={(boq.categories || []).map((c) => catKey(c.id))}
                          strategy={verticalListSortingStrategy}
                        >
                          {boq.categories?.map((cat, index) => (
                            <CategoryBlock
                              key={cat.id}
                              cat={{
                                ...cat,
                                code: String(index + 1).padStart(2, '0'),
                                subtotal: cat.subtotal || 0,
                              }}
                              items={cat.items || []}
                              disabled={disabled}
                              selectedIds={selectedIds}
                              onSelectItem={onSelectItem}
                              onSelectCategory={onSelectCategory}
                              onPatchItem={patchItem}
                              onDeleteItem={handleDeleteItem}
                              onDuplicateItem={handleDuplicateItem}
                              onOpenDetail={setDetailItem}
                              onAddItem={handleAddItem}
                              onDeleteCat={handleDeleteCategory}
                              onRenameCat={handleRenameCategory}
                              canRenameCat={canEdit}
                              renamingCategory={renamingCategory}
                              sortableId={catKey(cat.id)}
                              dragDisabled={!canReorderCategories || reorderingCategories}
                              hideItems={draggingCategory}
                              moving={reorderingCategories}
                              onReorderItems={handleReorderItems}
                              onToggleHide={toggleHide}
                              onLockedEdit={onLockedEdit}
                            />
                          ))}
                        </SortableContext>
                      </DndContext>
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            <BulkActionBar
              count={selectedIds.size}
              onChangeUnit={(unit) => handleBulkAction('change_unit', unit)}
              onDelete={() => handleBulkAction('delete')}
              onDeselectAll={() => setSelectedIds(new Set())}
            />

            <CostSummaryPanel
              boq={boq}
              disabled={disabled}
              onLockedEdit={onLockedEdit}
              onSaveTerms={(terms_html) => withSaveChip(updateBoq({ id, terms_html }).unwrap())}
              onSaveMiscPct={(misc_pct) => debouncedUpdateBoq({ misc_pct })}
              onApplyTerms={handleApplyTerms}
              applyingTerms={applyingTerms}
              onAddMisc={handleAddMisc}
              onUpdateMisc={handleUpdateMisc}
              onDeleteMisc={handleDeleteMisc}
            />
          </>
        ) : (
          <>
            <p className="text-[13px] text-[#6B7B7C]" data-testid="boq-read-only">
              You have view access to this BOQ. Editing requires BOQ edit permission.
            </p>
            <div className="boq-workspace-reader">
              <div className="boq-workspace-reader__screen">
                <BoqReview boq={boq} variant="internal" />
              </div>
              <div className="boq-workspace-reader__print">
                <BoqDocument boq={boq} variant="internal" />
              </div>
            </div>
          </>
        )}
      </main>

      {(canEdit || canCreate || canApprove) && (
        <>
          <AddCategoryPanel
            open={addCatOpen}
            onClose={setAddCatOpen}
            boqId={id}
            existingCategories={existingCategories}
            onAdded={() => setAddCatOpen(false)}
          />
          <Dialog open={customCatOpen} onOpenChange={setCustomCatOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Custom Category</DialogTitle>
                <DialogDescription>
                  Add a category not in the catalog. You can add items to it afterwards.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <input
                  className="bc-input"
                  placeholder="Category name (e.g. Landscape)"
                  value={customCatName}
                  onChange={(e) => setCustomCatName(e.target.value)}
                  data-testid="custom-cat-name"
                />
              </div>
              <DialogFooter>
                <button
                  onClick={() => setCustomCatOpen(false)}
                  className="h-10 px-4 rounded-xl border border-[#B5C4B6] text-[13px] font-semibold"
                >
                  Cancel
                </button>
                <button
                  onClick={addCustomCategory}
                  className="h-10 px-4 rounded-xl bg-[#1F453B] text-white text-[13px] font-semibold"
                  data-testid="custom-cat-submit"
                >
                  Add Category
                </button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <ItemDetailDrawer
            open={!!detailItem}
            onClose={() => setDetailItem(null)}
            item={detailItem}
            disabled={disabled}
            onPatch={(patch) => detailItem && patchItem(detailItem.id, patch)}
          />

          <Dialog open={dupOpen} onOpenChange={setDupOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Duplicate as New Revision</DialogTitle>
                <DialogDescription>
                  Creates an editable copy. Current revision stays intact.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <div>
                  <label className="text-[11.5px] normal-case tracking-widest text-[#B5C4B6]">
                    Reason
                  </label>
                  <select
                    className="bc-input mt-1"
                    value={dupReason}
                    onChange={(e) => setDupReason(e.target.value)}
                  >
                    <option>Revision</option>
                    <option>Client requested changes</option>
                    <option>Scope change</option>
                    <option>Rate update</option>
                  </select>
                </div>
                <div>
                  <label className="text-[11.5px] normal-case tracking-widest text-[#B5C4B6]">
                    Change Note
                  </label>
                  <textarea
                    className="bc-input mt-1 min-h-[80px]"
                    value={dupNote}
                    onChange={(e) => setDupNote(e.target.value)}
                    placeholder="What's changing in this revision?"
                    data-testid="dup-note"
                  />
                </div>
              </div>
              <DialogFooter>
                <button
                  onClick={() => setDupOpen(false)}
                  className="h-10 px-4 rounded-xl border border-[#B5C4B6] text-[13px] font-semibold"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDuplicateVersion}
                  className="h-10 px-4 rounded-xl bg-[#1F453B] text-white text-[13px] font-semibold"
                  data-testid="dup-submit"
                >
                  Duplicate
                </button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <Dialog open={canApprove && approvalOpen} onOpenChange={setApprovalOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Approve BOQ Internally</DialogTitle>
                <DialogDescription>
                  Approving locks this revision and attaches the client PDF to the project's
                  documents (approvals).
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <button
                  onClick={() => setApprovalOpen(false)}
                  className="h-10 px-4 rounded-xl border border-[#B5C4B6] text-[13px] font-semibold"
                >
                  Cancel
                </button>
                <button
                  onClick={handleApprove}
                  disabled={!canApprove || approving || attaching}
                  className="h-10 px-4 rounded-xl bg-[#1F453B] text-white text-[13px] font-semibold disabled:opacity-60"
                  data-testid="approve-confirm"
                >
                  {approving ? 'Approving…' : 'Approve & Lock'}
                </button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <LockedEditModal
            open={lockedOpen}
            onOpenChange={setLockedOpen}
            boqNumber={boq.boq_number}
            version={boq.version}
            busy={creatingVersion}
            onCreateNewVersion={createNewVersionFromLock}
          />
        </>
      )}

      <PreExportChecklistModal
        boqId={id}
        boq={boq}
        variant={preExportVariant}
        onClose={() => setPreExportVariant(null)}
        onConfirm={doExportPdf}
        busy={!!pdfVariant}
        preview={
          preExportVariant && boq ? (
            <div
              style={{
                width: 180,
                height: 255,
                overflow: 'hidden',
                borderRadius: 6,
                boxShadow: 'var(--shadow-sm)',
                background: '#fff',
              }}
            >
              <div
                style={{ width: '210mm', transform: 'scale(0.2268)', transformOrigin: 'top left' }}
              >
                <BoqDocument boq={boq} variant={preExportVariant} />
              </div>
            </div>
          ) : null
        }
      />

      {pdfVariant && boq && (
        <div style={OFFSCREEN_STYLE} aria-hidden>
          <BoqDocument ref={pdfRef} boq={boq} variant={pdfVariant} />
        </div>
      )}

      {canEdit && canCreate && (
        <AddItemPicker
          open={!!pickerFor}
          defaultCategoryId={pickerFor?.cid}
          categories={boq?.categories || []}
          onClose={() => setPickerFor(null)}
          onPick={addItemFromPicker}
        />
      )}
    </div>
  );
}
