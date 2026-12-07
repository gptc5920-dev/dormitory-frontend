import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Eye, Link2, Plus, Trash2, X } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { api, apiList, formatDate, rows } from "../api";
import IncidentEvidence from "../components/IncidentEvidence";
import { Empty, ErrorMessage, Loading, SuccessMessage } from "../components/Feedback";
import Modal from "../components/Modal";
import ResetButton from "../components/ResetButton";
import FilterBar from "../components/FilterBar";
import { Pagination, usePagination } from "../components/Pagination";
import { incidentTypes as typeLabels, incidentStatuses, incidentTypeOptions, inDateRange, matchesSearch, matchesValue, optionsFor } from "../filters";


export default function IncidentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const linkedIncident = searchParams.get("incident");
  const [items, setItems] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [filters, setFilters] = useState({ status: "", type: "" });
  const [modal, setModal] = useState(null);
  const [selected, setSelected] = useState(null);
  const [selectedIds, setSelectedIds] = useState([]);
  const [deleteReturnModal, setDeleteReturnModal] = useState(null);
  const [manual, setManual] = useState({ incident_type: "manual", details: "", room: "" });
  const [assign, setAssign] = useState({ tenant: "", notes: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [saving, setSaving] = useState(false);
  const loadRequestRef = useRef(0);
  const deletingRef = useRef(false);
  const statusFilter = filters.status || "";
  const typeFilter = filters.type || "";

  const load = useCallback(async () => {
    const request = ++loadRequestRef.current;
    setLoading(true);
    try {
      const query = new URLSearchParams(Object.entries({ status: statusFilter, type: typeFilter }).filter(([, value]) => value));
      const [incidentData, tenantData, roomData] = await Promise.all([apiList(`/incidents/?${query}`), apiList("/tenants/?active=true&page_size=200"), apiList("/rooms/?active=true&page_size=200")]);
      if (request === loadRequestRef.current) { setItems(rows(incidentData)); setTenants(rows(tenantData)); setRooms(rows(roomData)); }
    } catch (err) { if (request === loadRequestRef.current) setError(err.message); } finally { if (request === loadRequestRef.current) setLoading(false); }
  }, [statusFilter, typeFilter]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const id = Number(linkedIncident);
    if (!linkedIncident || !Number.isSafeInteger(id) || id < 1) return undefined;
    let active = true;
    api(`/incidents/${id}/`).then((item) => {
      if (active) { setSelected(item); setModal("detail"); setError(""); }
    }).catch((err) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [linkedIncident]);

  async function action(item, name, payload = {}) {
    setError(""); setSuccess("");
    try {
      const updated = await api(`/incidents/${item.id}/${name}/`, { method: "POST", body: JSON.stringify(payload) });
      setSelected(updated); setSuccess(`${updated.reference} updated.`); await load();
    } catch (err) { setError(err.message); }
  }

  async function createManual(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true); setError("");
    try {
      await api("/incidents/", { method: "POST", body: JSON.stringify({ ...manual, room: manual.room ? Number(manual.room) : null }) });
      setModal(null); setManual({ incident_type: "manual", details: "", room: "" }); setSuccess("Manual incident recorded."); await load();
    } catch (err) { setError(err.message); } finally { setSaving(false); }
  }

  async function assignTenant(event) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    await action(selected, "assign", { tenant: Number(assign.tenant), notes: assign.notes });
    setModal("detail"); setAssign({ tenant: "", notes: "" });
    setSaving(false);
  }

  function inspect(item) {
    if (linkedIncident) setSearchParams((current) => { const next = new URLSearchParams(current); next.delete("incident"); return next; }, { replace: true });
    setSelected(item); setModal("detail"); setError("");
  }

  function closeDetail() {
    setModal(null);
    if (linkedIncident) setSearchParams((current) => { const next = new URLSearchParams(current); next.delete("incident"); return next; }, { replace: true });
  }

  function confirmDelete(item, returnModal = null) {
    setSelected(item);
    setDeleteReturnModal(returnModal);
    setModal("delete");
    setError("");
    setSuccess("");
  }

  function cancelDelete() {
    if (deletingRef.current) return;
    setError("");
    setModal(deleteReturnModal);
    if (!deleteReturnModal) setSelected(null);
  }

  async function deleteIncident() {
    if (!selected || deletingRef.current) return;
    deletingRef.current = true;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await api(`/incidents/${selected.id}/`, { method: "DELETE" });
      // Ignore any earlier list response that still contains the deleted incident.
      ++loadRequestRef.current;
      setItems((current) => current.filter((item) => item.id !== selected.id));
      setSelectedIds((current) => current.filter((id) => id !== selected.id));
      setSuccess(`${selected.reference} deleted.`);
      closeDetail();
      setSelected(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      deletingRef.current = false;
      setSaving(false);
    }
  }

  async function deleteSelected() {
    if (!selectedIds.length || deletingRef.current) return;
    deletingRef.current = true;
    setSaving(true); setError(""); setSuccess("");
    const targets = items.filter((item) => selectedIds.includes(item.id));
    const results = await Promise.allSettled(targets.map((item) => api(`/incidents/${item.id}/`, { method: "DELETE" })));
    const deletedIds = targets.filter((_, index) => results[index].status === "fulfilled").map((item) => item.id);
    const failures = targets.filter((_, index) => results[index].status === "rejected");
    ++loadRequestRef.current;
    setItems((current) => current.filter((item) => !deletedIds.includes(item.id)));
    setSelectedIds(failures.map((item) => item.id));
    if (deletedIds.length) setSuccess(`${deletedIds.length} incident${deletedIds.length === 1 ? "" : "s"} deleted.`);
    if (failures.length) {
      const firstError = results.find((result) => result.status === "rejected").reason;
      setError(`Could not delete ${failures.map((item) => item.reference).join(", ")}: ${firstError.message}`);
    } else {
      setModal(null);
    }
    await load();
    deletingRef.current = false;
    setSaving(false);
  }

  function changeFilters(next) {
    setFilters(next);
    setSelectedIds([]);
  }

  const visibleItems = items.filter((item) => matchesSearch(filters.search, item.reference, item.details, item.source_display, item.assigned_tenant_name, typeLabels[item.incident_type])
    && matchesValue(filters.room, item.room ?? "none") && inDateRange(item.occurred_at, filters.date_from, filters.date_to));
  const pagination = usePagination(visibleItems, JSON.stringify(filters));
  const allVisibleSelected = pagination.items.length > 0 && pagination.items.every((item) => selectedIds.includes(item.id));

  return <div className="page">
    <div className="page-actions">{selectedIds.length > 0 && <button className="button danger-button" onClick={() => { setError(""); setSuccess(""); setModal("deleteSelected"); }}><Trash2 size={17} />Delete selected ({selectedIds.length})</button>}<button className="button primary" onClick={() => setModal("manual")}><Plus size={17} />Manual incident</button></div>
    <FilterBar label="Incidents" value={filters} onChange={changeFilters} onReset={() => { changeFilters({}); setError(""); setSuccess(""); }} searchLabel="Search incidents" count={visibleItems.length} fields={[
      { key: "status", label: "Incident status", all: "All statuses", options: incidentStatuses },
      { key: "type", label: "Detection type", all: "All types", options: incidentTypeOptions },
      { key: "room", label: "Incident room", all: "All rooms", options: [{ value: "none", label: "Common area" }, ...optionsFor([...rooms.map((room) => ({ room: room.id, room_number: room.number })), ...items], (item) => item.room, (item) => `Room ${item.room_number ?? item.room}`)] },
      { key: "date_from", label: "Incident from date", type: "date" }, { key: "date_to", label: "Incident to date", type: "date" },
    ]} />
    <ErrorMessage message={!modal ? error : ""} /><SuccessMessage message={success} />
    {loading ? <Loading /> : visibleItems.length === 0 ? <Empty title="No incidents found" detail="The selected queue is clear." /> : <section className="panel table-panel"><div className="table-scroll"><table><thead><tr><th><input type="checkbox" aria-label="Select all incidents on this page" checked={allVisibleSelected} onChange={(event) => setSelectedIds((current) => event.target.checked ? [...new Set([...current, ...pagination.items.map((item) => item.id)])] : current.filter((id) => !pagination.items.some((item) => item.id === id)))} /></th><th>Reference</th><th>Incident</th><th>Source / room</th><th>Confidence</th><th>Occurred</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>
      {pagination.items.map((item) => <tr key={item.id}><td><input type="checkbox" aria-label={`Select ${item.reference}`} checked={selectedIds.includes(item.id)} onChange={(event) => setSelectedIds((current) => event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id))} /></td><td className="mono">{item.reference}</td><td><strong>{typeLabels[item.incident_type]}</strong><small className="cell-detail">{item.details}</small></td><td>{item.room_number ? `Room ${item.room_number}` : item.source_display}</td><td>{item.confidence == null ? "-" : `${Math.round(item.confidence * 100)}%`}</td><td>{formatDate(item.occurred_at)}</td><td><span className={`status ${item.status}`}>{item.status}</span></td><td><div className="row-actions"><button className="icon-button" title="Review incident" onClick={() => inspect(item)}><Eye size={17} /></button><button className="icon-button" title="Delete incident" aria-label={`Delete ${item.reference}`} onClick={() => confirmDelete(item)}><Trash2 size={17} /></button></div></td></tr>)}
    </tbody></table></div><Pagination pagination={pagination} label="Incidents" /></section>}

    {modal === "manual" && <Modal title="Record manual incident" onClose={() => setModal(null)}><form className="form-grid" onSubmit={createManual}>
      <label>Incident type<select value={manual.incident_type} onChange={(e) => setManual({ ...manual, incident_type: e.target.value })}>{Object.entries(typeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label>Room<select value={manual.room} onChange={(e) => setManual({ ...manual, room: e.target.value })}><option value="">No room</option>{rooms.map((room) => <option key={room.id} value={room.id}>Room {room.number}</option>)}</select></label>
      <label className="span-2">Details<textarea rows="5" value={manual.details} onChange={(e) => setManual({ ...manual, details: e.target.value })} required /></label><ErrorMessage message={error} />
      <div className="form-actions span-2"><button className="button subtle" type="button" onClick={() => setModal(null)}>Cancel</button><ResetButton disabled={saving} onClick={() => { setManual({ incident_type: "manual", details: "", room: "" }); setError(""); setSuccess(""); }} /><button className="button primary" disabled={saving}>{saving ? "Saving..." : "Record incident"}</button></div>
    </form></Modal>}

    {modal === "detail" && selected && <Modal title={`Review ${selected.reference}`} onClose={closeDetail} wide>
      <div className="incident-detail">
        <IncidentEvidence key={selected.id} incident={selected} />
        <div className="detail-list"><div><span>Detection</span><strong>{typeLabels[selected.incident_type]}</strong></div><div><span>Status</span><strong><span className={`status ${selected.status}`}>{selected.status}</span></strong></div><div><span>Source</span><strong>{selected.source_display}</strong></div><div><span>Room</span><strong>{selected.room_number || "Not specified"}</strong></div><div><span>Occurred</span><strong>{formatDate(selected.occurred_at)}</strong></div><div><span>Assigned occupant</span><strong>{selected.assigned_tenant_name || "Not assigned"}</strong></div></div>
      </div>
      <div className="detail-notes"><strong>Incident details</strong><p>{selected.details || "No additional details."}</p>{selected.review_notes && <><strong>Review notes</strong><p>{selected.review_notes}</p></>}</div>
      <ErrorMessage message={error} />
      <div className="workflow-actions">
        <button className="button danger-button" onClick={() => confirmDelete(selected, "detail")}><Trash2 size={17} />Delete incident</button>
        {selected.status === "new" && <button className="button subtle" onClick={() => action(selected, "review", { notes: "Reviewed in incident queue." })}><Eye size={17} />Mark reviewed</button>}
        {["new", "reviewed"].includes(selected.status) && <button className="button success-button" onClick={() => action(selected, "verify", { notes: "Manager verified evidence." })}><Check size={17} />Verify incident</button>}
        {["new", "reviewed", "verified"].includes(selected.status) && <button className="button danger-button" onClick={() => action(selected, "dismiss", { notes: "Dismissed by manager." })}><X size={17} />Dismiss</button>}
        {selected.status === "verified" && <button className="button primary" onClick={() => setModal("assign")}><Link2 size={17} />Assign occupant</button>}
      </div>
    </Modal>}

    {modal === "deleteSelected" && <Modal title={`Delete ${selectedIds.length} selected incident${selectedIds.length === 1 ? "" : "s"}?`} onClose={() => setModal(null)} closeDisabled={saving}>
      <p>Permanently delete {selectedIds.length} selected incident{selectedIds.length === 1 ? "" : "s"}? This cannot be undone.</p>
      <p className="muted">Linked warnings and violations will be kept, with their incident links removed.</p>
      <ErrorMessage message={error} />
      <div className="form-actions"><button type="button" className="button subtle" onClick={() => setModal(null)} disabled={saving}>Cancel</button><button type="button" className="button danger-button" onClick={deleteSelected} disabled={saving}><Trash2 size={17} />{saving ? "Deleting..." : "Delete selected incidents"}</button></div>
    </Modal>}

    {modal === "delete" && selected && <Modal title={`Delete ${selected.reference}?`} onClose={cancelDelete} closeDisabled={saving}>
      <p>Permanently delete incident <strong>{selected.reference}</strong>? This cannot be undone.</p>
      <p className="muted">Linked warnings and violations will be kept, with their incident link removed.</p>
      <ErrorMessage message={error} />
      <div className="form-actions"><button type="button" className="button subtle" onClick={cancelDelete} disabled={saving}>Cancel</button><button type="button" className="button danger-button" onClick={deleteIncident} disabled={saving}><Trash2 size={17} />{saving ? "Deleting..." : "Delete incident"}</button></div>
    </Modal>}

    {modal === "assign" && selected && <Modal title={`Assign ${selected.reference}`} onClose={() => setModal("detail")}><form className="form-stack" onSubmit={assignTenant}><label>Occupant<select value={assign.tenant} onChange={(e) => setAssign({ ...assign, tenant: e.target.value })} required><option value="">Select occupant</option>{tenants.map((tenant) => <option key={tenant.id} value={tenant.id}>{tenant.reference} · {tenant.full_name} · Room {tenant.room_number}</option>)}</select></label><label>Assignment notes<textarea rows="3" value={assign.notes} onChange={(e) => setAssign({ ...assign, notes: e.target.value })} /></label><ErrorMessage message={error} /><div className="form-actions"><button type="button" className="button subtle" onClick={() => setModal("detail")}>Back</button><ResetButton disabled={saving} onClick={() => { setAssign({ tenant: "", notes: "" }); setError(""); setSuccess(""); }} /><button className="button primary" disabled={saving}>{saving ? "Saving..." : "Assign incident"}</button></div></form></Modal>}
  </div>;
}
