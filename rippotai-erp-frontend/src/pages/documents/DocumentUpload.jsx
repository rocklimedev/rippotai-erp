import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  DOCUMENT_SEQUENCE,
  normalizeDocumentName,
} from "@/config/documentSequence";
import { toast } from "sonner";
import { Upload, FileText, Lock, Eye, CloudUpload } from "lucide-react";

import {
  Page,
  PageHeader,
  Button,
  FormSection,
  Field,
  TextInput,
  SelectInput,
  TextArea,
  ChoiceGroup,
} from "@/components/inos";
import "@/components/projects/projects-ui.css";

import {
  useCreateDocumentMutation,
  useGetDocumentTypesQuery,
} from "../../api/documents/document.api";

import { useGetProjectsQuery } from "../../api/projects/project.api";
import { useUploadCommandCenterDocumentMutation } from "../../api/projects/command-center.api";
import { requestErrorMessage, uploadSizeWarning } from "@/lib/upload-feedback";

/* ============================================================
   Upload Document
   ============================================================ */

export function DocumentUpload({ embedded = false, target, onCancel, onUploaded } = {}) {
  const nav = useNavigate();
  const location = useLocation();

  /* ------------------------------------------------------------
     Query string
     ------------------------------------------------------------ */

  const searchParams = new URLSearchParams(location.search);
  const sequenceId = searchParams.get("sequence");
  const requestedName =
    target?.name ||
    DOCUMENT_SEQUENCE.find(
      (item) => item.id === sequenceId && item.action === "upload",
    )?.name ||
    searchParams.get("documentName") ||
    "";

  const initialProjectId =
    target?.projectId || target?.projectCode || searchParams.get("projectId") || searchParams.get("project_id") || "";

  const initialDocumentTypeId =
    target?.documentTypeId || searchParams.get("documentTypeId") ||
    searchParams.get("document_type_id") ||
    "";

  /* ------------------------------------------------------------
     Form
     ------------------------------------------------------------ */

  const [form, setForm] = useState({
    projectId: initialProjectId,
    documentTypeId: initialDocumentTypeId,
    title: requestedName,
    visibility: "internal",
    remarks: "",
  });

  const [file, setFile] = useState(null);
  const [documentTypeSearch, setDocumentTypeSearch] = useState("");
  const [showDocumentTypeDropdown, setShowDocumentTypeDropdown] =
    useState(false);
  /* ------------------------------------------------------------
     API
     ------------------------------------------------------------ */

  const [createDocument, { isLoading: creating }] =
    useCreateDocumentMutation();
  const [uploadCommandCenterDocument, { isLoading: uploadingFromCommandCenter }] =
    useUploadCommandCenterDocumentMutation();
  const uploading = creating || uploadingFromCommandCenter;

  const { data: projectsResponse, isLoading: projectsLoading, isError: projectsError, refetch: retryProjects } =
    useGetProjectsQuery({});

  const {
    data: documentTypesResponse,
    isLoading: documentTypesLoading,
    isFetching: documentTypesFetching,
    isError: documentTypesError,
    refetch: retryDocumentTypes,
  } = useGetDocumentTypesQuery({
    isActive: true,
  });

  /* ------------------------------------------------------------
     Normalize projects
     ------------------------------------------------------------ */

  const projects = useMemo(() => {
    if (Array.isArray(projectsResponse)) {
      return projectsResponse;
    }

    if (Array.isArray(projectsResponse?.items)) {
      return projectsResponse.items;
    }

    if (Array.isArray(projectsResponse?.data)) {
      return projectsResponse.data;
    }

    if (Array.isArray(projectsResponse?.results)) {
      return projectsResponse.results;
    }

    return [];
  }, [projectsResponse]);

  /* ------------------------------------------------------------
     Normalize document types
     ------------------------------------------------------------ */

  const documentTypes = useMemo(() => {
    if (Array.isArray(documentTypesResponse)) {
      return documentTypesResponse;
    }

    if (Array.isArray(documentTypesResponse?.items)) {
      return documentTypesResponse.items;
    }

    if (Array.isArray(documentTypesResponse?.data)) {
      return documentTypesResponse.data;
    }

    if (Array.isArray(documentTypesResponse?.results)) {
      return documentTypesResponse.results;
    }

    return [];
  }, [documentTypesResponse]);

  useEffect(() => {
    if (!requestedName) return;
    setForm((current) => ({
      ...current,
      projectId: initialProjectId,
      title: requestedName,
      documentTypeId: initialDocumentTypeId,
    }));
    setDocumentTypeSearch(requestedName);
    setFile(null);
  }, [requestedName, initialProjectId, initialDocumentTypeId]);

  useEffect(() => {
    if (!requestedName || initialDocumentTypeId) return;
    const matched = documentTypes.find((type) =>
      normalizeDocumentName(type.name) === normalizeDocumentName(requestedName) ||
      normalizeDocumentName(type.code) === normalizeDocumentName(requestedName),
    );
    if (matched) {
      setForm((current) => current.documentTypeId ? current : {
        ...current, documentTypeId: matched.id,
      });
    }
  }, [requestedName, initialDocumentTypeId, documentTypes]);

  /* ------------------------------------------------------------
     Selected document type
     ------------------------------------------------------------ */

  const selectedDocumentType = useMemo(() => {
    if (!form.documentTypeId) {
      return null;
    }

    return (
      documentTypes.find(
        (type) => String(type.id) === String(form.documentTypeId),
      ) || null
    );
  }, [documentTypes, form.documentTypeId]);

  /* ------------------------------------------------------------
     Categories derived from document types
     
     This allows the UI to group document types by category
     without maintaining a hard-coded CATEGORIES array.
     ------------------------------------------------------------ */

  const documentTypeCategories = useMemo(() => {
    const categories = new Map();

    documentTypes.forEach((type) => {
      const category =
        type.category || type.documentCategory || type.group || "Other";

      if (!categories.has(category)) {
        categories.set(category, []);
      }

      categories.get(category).push(type);
    });

    return Array.from(categories.entries()).map(([category, types]) => ({
      category,
      types,
    }));
  }, [documentTypes]);

  /* ------------------------------------------------------------
     Keep selected document type valid
     ------------------------------------------------------------ */

  useEffect(() => {
    if (
      form.documentTypeId &&
      documentTypes.some(
        (type) => String(type.id) === String(form.documentTypeId),
      )
    ) {
      return;
    }

    // Do nothing
  }, [documentTypes]);
  /* ------------------------------------------------------------
     Field helper
     ------------------------------------------------------------ */

  const updateField = (field, value) => {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  };

  /* ------------------------------------------------------------
     Document type change
     ------------------------------------------------------------ */

  const handleDocumentTypeChange = (event) => {
    const documentTypeId = event.target.value;

    setForm((current) => ({
      ...current,
      documentTypeId,
    }));
  };

  /* ------------------------------------------------------------
     File selection
     ------------------------------------------------------------ */

  const handleFileChange = (event) => {
    const selectedFile = event.target.files?.[0] || null;

    if (!selectedFile) {
      setFile(null);
      return;
    }

    const warning = uploadSizeWarning(selectedFile);
    if (warning) {
      toast.warning(warning);

      event.target.value = "";
      setFile(null);

      return;
    }

    setFile(selectedFile);
  };

  /* ------------------------------------------------------------
     Submit
     ------------------------------------------------------------ */

  const submit = async (event) => {
    event.preventDefault();

    if (!form.projectId) {
      toast.error("Please select a project");
      return;
    }

    if (!form.documentTypeId) {
      toast.error("Please select a document type");
      return;
    }

    if (!form.title.trim()) {
      toast.error("Please enter a document title");
      return;
    }

    if (!file) {
      toast.error("Please select a file");
      return;
    }

    try {
      /*
       * Category comes from the selected DocumentType.
       *
       * This means the frontend no longer depends on:
       *
       * CATEGORIES = [...]
       */

      const category =
        selectedDocumentType?.category ||
        selectedDocumentType?.documentCategory ||
        selectedDocumentType?.group ||
        "";

      if (target) {
        const body = new FormData();
        body.append("file", file);
        body.append("documentTypeId", form.documentTypeId);
        body.append("title", form.title.trim());
        body.append("visibility", form.visibility);
        body.append("remarks", form.remarks.trim());
        await uploadCommandCenterDocument({ projectId: form.projectId, body }).unwrap();
      } else {
        await createDocument({
        data: {
          projectId: form.projectId,

          /*
           * IMPORTANT
           * This is the new DocumentType relation.
           */
          documentTypeId: form.documentTypeId,

          /*
           * Keep category if your CreateDocumentDto
           * still supports it.
           *
           * If category has been completely removed from
           * CreateDocumentDto, simply remove this field.
           */
          ...(category
            ? {
                category,
              }
            : {}),

          title: form.title.trim(),

          visibility: form.visibility,

          remarks: form.remarks.trim(),
          docType: "upload",
        },

        file,
      }).unwrap();
      }

      toast.success("Document uploaded successfully");

      if (onUploaded) {
        onUploaded();
        return;
      }

      const nextParams = new URLSearchParams();
      if (sequenceId) nextParams.set("sequence", sequenceId);
      if (form.projectId) nextParams.set("projectId", form.projectId);
      nav(`/projects/documents/all?${nextParams}`);
    } catch (error) {
      console.error("Document upload failed:", error);

      toast.error(requestErrorMessage(error, "Could not upload the document. Try again.", { upload: true }));
    }
  };

  /* ------------------------------------------------------------
     Loading state
     ------------------------------------------------------------ */

  const loadingDocumentTypes = documentTypesLoading || documentTypesFetching;

  /* ------------------------------------------------------------
     Render
     ------------------------------------------------------------ */

  const filteredTypes = documentTypes.filter((type) => {
    const search = documentTypeSearch.toLowerCase().trim();
    if (!search) return true;
    return (
      type.name?.toLowerCase().includes(search) ||
      type.code?.toLowerCase().includes(search) ||
      type.phaseName?.toLowerCase().includes(search) ||
      type.sectionName?.toLowerCase().includes(search)
    );
  });

  const selectedProject = projects.find(
    (project) => String(project.id) === String(form.projectId),
  );
  const Container = embedded ? React.Fragment : Page;

  return (
    <Container {...(embedded ? {} : { width: "form" })}>
      {!embedded && <PageHeader
        crumbs={[
          { label: "Projects", to: "/projects" },
          { label: "Documents", to: "/projects/documents/all" },
          { label: "Upload" },
        ]}
        title={requestedName ? `Upload ${requestedName}` : "Upload document"}
        subtitle="Attach a file to a project checklist — PDF, Excel, images or any other file up to 500 MB."
      />}

      <form onSubmit={submit} className="inos-form">
        {!target && projectsError && (
          <p role="alert">Could not load projects. <button type="button" className="underline" onClick={retryProjects}>Retry</button></p>
        )}
        {!target && documentTypesError && (
          <p role="alert">Could not load document types. <button type="button" className="underline" onClick={retryDocumentTypes}>Retry</button></p>
        )}
        <FormSection
          step={1}
          title="Where it belongs"
          description="Pick the project and the checklist item this file satisfies."
        >
          <Field label="Project" required full>
            <SelectInput
              required
              disabled={!!target || projectsLoading || uploading}
              value={form.projectId}
              onChange={(event) => updateField("projectId", event.target.value)}
            >
              <option value="">
                {projectsLoading ? "Loading projects…" : "Select project"}
              </option>
              {projects.map((project) => (
                <option key={project.id} value={project.id}>
                  {project.name ||
                    project.projectName ||
                    `Project ${project.id}`}
                </option>
              ))}
              {target && !selectedProject && (
                <option value={form.projectId}>{target.projectName || form.projectId}</option>
              )}
            </SelectInput>
          </Field>

          <Field
            label="Document type"
            required
            full
            hint={
              selectedDocumentType
                ? [selectedDocumentType.phaseName, selectedDocumentType.code]
                    .filter(Boolean)
                    .join(" · ") || undefined
                : requestedName
                  ? `Requested: ${requestedName}. Select the matching document type if it is listed under a different name.`
                  : "Type to search by name, code or phase."
            }
          >
            <div className="pj-combo">
              <TextInput
                required
                disabled={!!target || loadingDocumentTypes || uploading}
                value={selectedDocumentType?.name || documentTypeSearch}
                placeholder={
                  loadingDocumentTypes
                    ? "Loading document types…"
                    : "e.g. Site measurement drawing"
                }
                role="combobox"
                aria-expanded={showDocumentTypeDropdown}
                onChange={(event) => {
                  const value = event.target.value;
                  setDocumentTypeSearch(value);
                  if (
                    selectedDocumentType &&
                    value !== selectedDocumentType.name
                  ) {
                    setForm((current) => ({ ...current, documentTypeId: "" }));
                  }
                  setShowDocumentTypeDropdown(true);
                }}
                onFocus={() => setShowDocumentTypeDropdown(true)}
                onBlur={() =>
                  setTimeout(() => setShowDocumentTypeDropdown(false), 150)
                }
              />

              {showDocumentTypeDropdown && documentTypes.length > 0 && (
                <div className="pj-combo__list" role="listbox">
                  {filteredTypes.map((type) => (
                    <button
                      key={type.id}
                      type="button"
                      role="option"
                      aria-selected={
                        String(type.id) === String(form.documentTypeId)
                      }
                      className="pj-combo__opt"
                      onMouseDown={(event) => {
                        event.preventDefault();
                        setForm((current) => ({
                          ...current,
                          documentTypeId: type.id,
                        }));
                        setDocumentTypeSearch(type.name || type.code || "");
                        setShowDocumentTypeDropdown(false);
                      }}
                    >
                      <div className="pj-combo__opt-title">
                        {type.name || type.code}
                      </div>
                      {(type.code || type.phaseName) && (
                        <div className="pj-combo__opt-sub">
                          {[type.code, type.phaseName]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                      )}
                    </button>
                  ))}
                  {filteredTypes.length === 0 && (
                    <div className="pj-combo__opt pj-combo__opt-sub">
                      No document types found
                    </div>
                  )}
                </div>
              )}
            </div>
          </Field>
        </FormSection>

        <FormSection
          step={2}
          title="The file"
          description="Name it clearly so the team can find it later."
        >
          <Field label="Title" required full>
            <TextInput
              required
              disabled={uploading}
              maxLength={255}
              value={form.title}
              placeholder={
                selectedDocumentType
                  ? `e.g. ${selectedDocumentType.name || "Document"} — rev A`
                  : "e.g. Ground floor plan — rev A"
              }
              onChange={(event) => updateField("title", event.target.value)}
            />
          </Field>

          <Field label="File" required full hint="Max 500 MB.">
            <label
              className="pj-drop"
              htmlFor="document-file"
              style={{ position: "relative" }}
            >
              <span className="inos-icon-tile">
                {file ? <FileText aria-hidden /> : <CloudUpload aria-hidden />}
              </span>
              <span style={{ minWidth: 0, flex: 1 }}>
                <span
                  className="pj-cell-title pj-truncate"
                  style={{ display: "block" }}
                >
                  {file ? file.name : "Choose a file to upload"}
                </span>
                <span className="pj-cell-sub" style={{ display: "block" }}>
                  {file
                    ? `${(file.size / (1024 * 1024)).toFixed(2)} MB — click to change`
                    : "PDF, Excel, images or other files"}
                </span>
              </span>
              <span className="inos-btn inos-btn--secondary inos-btn--sm">
                Browse
              </span>
              <input
                id="document-file"
                type="file"
                required
                disabled={uploading}
                onChange={handleFileChange}
              />
            </label>
          </Field>

          <Field label="Who can see it" full>
            <ChoiceGroup
              name="Visibility"
              value={form.visibility}
              onChange={(value) => updateField("visibility", value)}
              options={[
                { value: "internal", label: "Internal only", icon: Lock },
                { value: "external", label: "Visible to client", icon: Eye },
              ]}
            />
          </Field>

          <Field label="Remarks" optional full>
            <TextArea
              rows={3}
              disabled={uploading}
              value={form.remarks}
              placeholder="e.g. Revised after client walkthrough on site"
              onChange={(event) => updateField("remarks", event.target.value)}
            />
          </Field>
        </FormSection>

        <div className="inos-form-actions">
          <span className="inos-form-actions__note">
            {selectedProject
              ? `Uploading to ${selectedProject.name}`
              : "Select a project, document type and file to continue."}
          </span>
          <div className="inos-form-actions__buttons">
            <Button
              variant="ghost"
              disabled={uploading}
              onClick={() => onCancel ? onCancel() : nav("/projects/documents/all")}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              icon={Upload}
              disabled={
                uploading ||
                projectsLoading ||
                loadingDocumentTypes ||
                !form.projectId ||
                !form.documentTypeId ||
                !file
              }
            >
              {uploading ? "Uploading…" : "Upload document"}
            </Button>
          </div>
        </div>
      </form>
    </Container>
  );
}
