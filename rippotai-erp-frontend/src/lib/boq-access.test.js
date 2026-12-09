import { test } from "node:test";
import assert from "node:assert/strict";
import { getBoqAccess } from "./boq-access.js";

const owner = { id: "owner", permissions: ["boq:submit", "boq:approve"] };
const boq = { created_by: "owner", status: "draft" };

test("missing actors or documents have no actions", () => {
  for (const [doc, user] of [
    [boq, null], [boq, { ...owner, id: null }], [undefined, owner],
  ]) {
    assert.deepEqual(getBoqAccess(doc, user), {
      canEdit: false, canCreate: false, canDelete: false, canSubmit: false, canApprove: false,
    });
  }
});

test("ownership alone does not grant edit or workflow permissions", () => {
  assert.deepEqual(getBoqAccess(boq, { id: "owner" }), {
    canEdit: false, canCreate: false, canDelete: false, canSubmit: false, canApprove: false,
  });
  assert.equal(getBoqAccess(boq, { ...owner, permissions: ["boq:approve"] }).canSubmit, false);
  assert.equal(getBoqAccess({ ...boq, status: "awaiting_approval" }, { ...owner, permissions: ["boq:submit"] }).canApprove, false);
});

test("an admin with edit permission can edit another user's BOQ", () => {
  const admin = { id: "admin", role: "ADMIN", permissions: ["boq:read", "boq:update"] };
  assert.equal(getBoqAccess(boq, admin).canEdit, true);
  assert.equal(getBoqAccess({ ...boq, created_by: null }, admin).canEdit, true);
  assert.equal(getBoqAccess(boq, { ...admin, permissions: ["boq:read"] }).canEdit, false);
  assert.equal(getBoqAccess(boq, admin).canCreate, false);
  assert.equal(getBoqAccess(boq, admin).canDelete, false);
});

test("workflow actions require the matching status", () => {
  for (const status of ["draft", "in_progress", "awaiting_approval", "approved", "archived"]) {
    const access = getBoqAccess({ ...boq, status }, { ...owner, id: "reviewer" });
    assert.equal(access.canSubmit, ["draft", "in_progress"].includes(status));
    assert.equal(access.canApprove, status === "awaiting_approval");
  }
});
