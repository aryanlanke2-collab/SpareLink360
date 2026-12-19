
import { useEffect, useState } from "react";
import {
  Factory, Search, PackagePlus, MapPin, ShieldCheck,
  ArrowRight, Boxes, Building2, LogOut, Plus, RefreshCw,
  Package, X, Pencil, Trash2, Phone, Store, Filter
} from "lucide-react";

import {
  isSupabaseConfigured,
  supabase
} from "./lib/supabase";

const roles = [
  { value: "factory", label: "Factory / Industry" },
  { value: "manufacturer", label: "Manufacturer" },
  { value: "dealer", label: "Dealer / Supplier" },
  { value: "repair_shop", label: "Repair shop" }
];

const conditions = [
  { value: "new", label: "New" },
  { value: "unused_surplus", label: "Unused surplus" },
  { value: "used", label: "Used" },
  { value: "refurbished", label: "Refurbished" },
  { value: "repaired", label: "Repaired" }
];

const emptyPart = {
  part_name: "",
  part_number: "",
  manufacturer: "",
  category: "",
  model: "",
  quantity: "1",
  unit: "pieces",
  price: "",
  condition: "new",
  visibility: "network",
  description: ""
};

export default function App() {
  const [mode, setMode] = useState("login");
  const [view, setView] = useState("auth");

  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  const [orgId, setOrgId] = useState("");
  const [organization, setOrganization] = useState(null);

  const [inventory, setInventory] = useState([]);
  const [search, setSearch] = useState("");

  const [showPartForm, setShowPartForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [part, setPart] = useState(emptyPart);

  // Buyer search states
  const [buyerResults, setBuyerResults] = useState([]);
  const [buyerSearch, setBuyerSearch] = useState("");
  const [buyerLoading, setBuyerLoading] = useState(false);
  const [buyerMessage, setBuyerMessage] = useState("");
  const [manufacturerFilter, setManufacturerFilter] = useState("");
  const [conditionFilter, setConditionFilter] = useState("");

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    company: "",
    role: "factory",
    phone: "",
    city: "Nagpur",
    area: "MIHAN / MIDC",
    address: "",
    gstin: ""
  });

  const update = (key) => (event) => {
    setForm((old) => ({
      ...old,
      [key]: event.target.value
    }));
  };

  const updatePart = (key) => (event) => {
    setPart((old) => ({
      ...old,
      [key]: event.target.value
    }));
  };

  // Load signed-in user's organization
  async function loadOrganization() {
    setBusy(true);
    setMessage("");

    try {
      const {
        data: { user },
        error: userError
      } = await supabase.auth.getUser();

      if (userError) throw userError;

      if (!user) {
        setView("auth");
        return;
      }

      const { data: memberships, error: memberError } =
        await supabase
          .from("organization_members")
          .select("organization_id")
          .eq("user_id", user.id);

      if (memberError) throw memberError;

      if (!memberships || memberships.length === 0) {
        setOrganization(null);
        setView("organization");
        return;
      }

      const { data: org, error: orgError } =
        await supabase
          .from("organizations")
          .select("*")
          .eq("id", memberships[0].organization_id)
          .single();

      if (orgError) throw orgError;

      setOrganization(org);
      setOrgId(org.id);
      setView("inventory");

    } catch (error) {
      setMessage(error.message || "Could not load organization.");
    } finally {
      setBusy(false);
    }
  }

  // Signup and login
  async function submit(event) {
    event.preventDefault();
    setMessage("");

    if (!isSupabaseConfigured) {
      setMessage("Supabase is not configured. Check your .env file.");
      return;
    }

    setBusy(true);

    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: form.email,
          password: form.password,
          options: {
            data: {
              full_name: form.name
            }
          }
        });

        if (error) throw error;

        if (data.session) {
          setView("organization");
        } else {
          setMessage("Account created! Confirm your email, then sign in.");
          setMode("login");
        }

      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: form.email,
          password: form.password
        });

        if (error) throw error;

        await loadOrganization();
      }

    } catch (error) {
      setMessage(error.message || "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  // Register organization
  async function createOrganization(event) {
    event.preventDefault();
    setMessage("");

    if (!form.company.trim()) {
      setMessage("Please enter your organization name.");
      return;
    }

    setBusy(true);

    try {
      const { data, error } = await supabase.rpc(
        "create_organization",
        {
          p_name: form.company.trim(),
          p_type: form.role,
          p_phone: form.phone || null,
          p_city: form.city || "Nagpur",
          p_industrial_area: form.area || null,
          p_address: form.address || null,
          p_gstin: form.gstin || null
        }
      );

      if (error) throw error;

      setOrgId(data);

      const { data: org, error: orgError } = await supabase
        .from("organizations")
        .select("*")
        .eq("id", data)
        .single();

      if (orgError) throw orgError;

      setOrganization(org);
      setView("inventory");

      await loadInventory(data);

    } catch (error) {
      setMessage(error.message || "Could not create organization.");
    } finally {
      setBusy(false);
    }
  }

  // Load own inventory
  async function loadInventory(id = orgId) {
    if (!id) return;

    setBusy(true);

    try {
      const { data, error } = await supabase
        .from("inventory_items")
        .select("*")
        .eq("organization_id", id)
        .order("created_at", { ascending: false });

      if (error) throw error;

      setInventory(data || []);

    } catch (error) {
      setMessage(error.message || "Could not load inventory.");
    } finally {
      setBusy(false);
    }
  }

  // Edit existing listing
  function editPart(item) {
    setPart({
      part_name: item.part_name || "",
      part_number: item.part_number || "",
      manufacturer: item.manufacturer || "",
      category: item.category || "",
      model: item.model || "",
      quantity: String(item.quantity ?? 1),
      unit: item.unit || "pieces",
      price: item.price == null ? "" : String(item.price),
      condition: item.condition || "new",
      visibility: item.visibility || "network",
      description: item.specifications?.description || ""
    });

    setEditingId(item.id);
    setShowPartForm(true);
    setMessage("");

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setPart(emptyPart);
    setShowPartForm(false);
    setMessage("");
  }

  // Add or update listing
  async function addPart(event) {
    event.preventDefault();
    setMessage("");

    if (!part.part_name.trim()) {
      setMessage("Please enter the spare-part name.");
      return;
    }

    if (!Number.isFinite(Number(part.quantity)) || Number(part.quantity) <= 0) {
      setMessage("Quantity must be greater than zero.");
      return;
    }

    if (
      part.price !== "" &&
      (!Number.isFinite(Number(part.price)) || Number(part.price) < 0)
    ) {
      setMessage("Please enter a valid price.");
      return;
    }

    if (!orgId) {
      setMessage("Organization not found. Please sign in again.");
      return;
    }

    setBusy(true);

    try {
      const specifications = {};

      if (part.description.trim()) {
        specifications.description = part.description.trim();
      }

      const newItem = {
        organization_id: orgId,
        part_name: part.part_name.trim(),
        part_number: part.part_number.trim() || null,
        manufacturer: part.manufacturer.trim() || null,
        category: part.category.trim() || null,
        model: part.model.trim() || null,
        specifications,
        quantity: Number(part.quantity),
        unit: part.unit.trim() || "pieces",
        price: part.price === "" ? null : Number(part.price),
        currency: "INR",
        condition: part.condition,
        visibility: part.visibility,
        listing_status: "active"
      };

      if (editingId) {
        const { error } = await supabase
          .from("inventory_items")
          .update(newItem)
          .eq("id", editingId)
          .eq("organization_id", orgId);

        if (error) throw error;

        setMessage("Spare part updated successfully!");

      } else {
        const { error } = await supabase
          .from("inventory_items")
          .insert(newItem);

        if (error) throw error;

        setMessage("Spare part added successfully!");
      }

      setPart(emptyPart);
      setEditingId(null);
      setShowPartForm(false);

      await loadInventory(orgId);

    } catch (error) {
      setMessage(error.message || "Could not save spare part.");
    } finally {
      setBusy(false);
    }
  }

  // Delete listing
  async function deletePart(item) {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${item.part_name}"?`
    );

    if (!confirmed) return;

    setBusy(true);
    setMessage("");

    try {
      const { error } = await supabase
        .from("inventory_items")
        .delete()
        .eq("id", item.id)
        .eq("organization_id", orgId);

      if (error) throw error;

      if (editingId === item.id) cancelEdit();

      setMessage("Spare part deleted successfully!");

      await loadInventory(orgId);

    } catch (error) {
      setMessage(error.message || "Could not delete spare part.");
    } finally {
      setBusy(false);
    }
  }

  // Buyer search
  async function searchSpareParts(term = buyerSearch) {
    setBuyerLoading(true);
    setBuyerMessage("");

    try {
      const { data, error } = await supabase.rpc(
        "search_spare_parts",
        {
          p_search: term.trim() || null
        }
      );

      if (error) throw error;

      setBuyerResults(data || []);

      if (!data || data.length === 0) {
        setBuyerMessage("No matching spare parts found.");
      }

    } catch (error) {
      setBuyerResults([]);
      setBuyerMessage(
        error.message || "Could not search spare parts."
      );
    } finally {
      setBuyerLoading(false);
    }
  }

  // Sign out
  async function logout() {
    await supabase.auth.signOut();

    setOrganization(null);
    setInventory([]);
    setOrgId("");
    setEditingId(null);
    setPart(emptyPart);
    setShowPartForm(false);
    setBuyerResults([]);
    setBuyerSearch("");

    setView("auth");
    setMode("login");
    setMessage("You have signed out.");
  }

  useEffect(() => {
    if (view === "inventory" && orgId) {
      loadInventory(orgId);
    }
  }, [view, orgId]);

  // Own inventory filtering
  const filteredInventory = inventory.filter((item) => {
    const term = search.toLowerCase();

    return (
      item.part_name?.toLowerCase().includes(term) ||
      item.part_number?.toLowerCase().includes(term) ||
      item.manufacturer?.toLowerCase().includes(term) ||
      item.category?.toLowerCase().includes(term) ||
      item.model?.toLowerCase().includes(term)
    );
  });

  // Buyer filters
  const manufacturers = [
    ...new Set(
      buyerResults
        .map((item) => item.manufacturer)
        .filter(Boolean)
    )
  ];

  const filteredBuyerResults = buyerResults.filter((item) => {
    const matchesManufacturer =
      !manufacturerFilter ||
      item.manufacturer === manufacturerFilter;

    const matchesCondition =
      !conditionFilter ||
      item.condition === conditionFilter;

    return matchesManufacturer && matchesCondition;
  });

  const totalUnits = inventory.reduce(
    (sum, item) => sum + Number(item.quantity || 0),
    0
  );

  const activeListings = inventory.filter(
    (item) => item.listing_status === "active"
  ).length;

  return (
    <main className="app-shell">

      {/* NAVIGATION */}
      <nav className="topbar">
        <a
          className="brand"
          href="#"
          onClick={(e) => e.preventDefault()}
        >
          <span className="brand-mark">
            <Boxes size={21} />
          </span>
          <span>SpareLink <b>360</b></span>
        </a>

        <div className="nav-meta">
          <span className="live-dot" />
          Pilot region
          <b>Nagpur · MIHAN · MIDC</b>
        </div>
      </nav>

      {/* LOGIN AND SIGNUP */}
      {view === "auth" && (
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow">
              <span />
              INDUSTRIAL SPARE-PART DISCOVERY NETWORK
            </div>

            <h1>
              Find the part.
              <br />
              <em>Keep production moving.</em>
            </h1>

            <p>
              Connect with nearby factories, manufacturers,
              suppliers and repair shops to discover
              spare-part availability.
            </p>

            <div className="hero-points">
              <span><MapPin size={16} /> Nearby inventory</span>
              <span><ShieldCheck size={16} /> Business verification</span>
              <span><Search size={16} /> Specification matching</span>
            </div>

            <div className="region-card">
              <MapPin size={18} />
              <div>
                <b>Starting in Nagpur</b>
                <small>
                  Designed for a focused industrial-cluster pilot.
                </small>
              </div>
            </div>
          </div>

          <section className="auth-card">
            <div className="card-icon">
              <Factory size={22} />
            </div>

            <p className="card-kicker">GET STARTED</p>

            <h2>
              {mode === "signup"
                ? "Join the industrial network"
                : "Welcome back"}
            </h2>

            <p className="muted">
              {mode === "signup"
                ? "Create your account."
                : "Sign in to SpareLink."}
            </p>

            <div className="tabs">
              <button
                className={mode === "signup" ? "active" : ""}
                onClick={() => {
                  setMode("signup");
                  setMessage("");
                }}
              >
                Create account
              </button>

              <button
                className={mode === "login" ? "active" : ""}
                onClick={() => {
                  setMode("login");
                  setMessage("");
                }}
              >
                Sign in
              </button>
            </div>

            <form onSubmit={submit}>
              {mode === "signup" && (
                <>
                  <label>
                    Your name
                    <input
                      required
                      value={form.name}
                      onChange={update("name")}
                      placeholder="Full name"
                    />
                  </label>

                  <label>
                    Organization name
                    <input
                      required
                      value={form.company}
                      onChange={update("company")}
                      placeholder="Company name"
                    />
                  </label>

                  <label>
                    Organization type
                    <select value={form.role} onChange={update("role")}>
                      {roles.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label>
                    Business phone
                    <input
                      value={form.phone}
                      onChange={update("phone")}
                      placeholder="+91..."
                    />
                  </label>

                  <div className="two-col">
                    <label>
                      City
                      <input value={form.city} onChange={update("city")} />
                    </label>

                    <label>
                      Industrial area
                      <input value={form.area} onChange={update("area")} />
                    </label>
                  </div>
                </>
              )}

              <label>
                Email address
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={update("email")}
                  placeholder="name@company.com"
                />
              </label>

              <label>
                Password
                <input
                  required
                  minLength="8"
                  type="password"
                  value={form.password}
                  onChange={update("password")}
                  placeholder="At least 8 characters"
                />
              </label>

              <button className="primary-btn" disabled={busy}>
                {busy
                  ? "Please wait..."
                  : mode === "signup"
                    ? "Create account"
                    : "Sign in"}
                <ArrowRight size={17} />
              </button>
            </form>

            {message && (
              <div className="notice" role="status">{message}</div>
            )}

            <p className="fine-print">
              <ShieldCheck size={14} />
              Secure account access.
            </p>
          </section>
        </section>
      )}

      {/* ORGANIZATION REGISTRATION */}
      {view === "organization" && (
        <section
          className="auth-card"
          style={{ maxWidth: 620, margin: "55px auto" }}
        >
          <div className="card-icon">
            <Building2 size={22} />
          </div>

          <p className="card-kicker">SPARELINK 360</p>
          <h2>Register your organization</h2>

          <p className="muted">
            Tell us about your business to join the industrial network.
          </p>

          <form onSubmit={createOrganization}>
            <label>
              Organization name
              <input
                required
                value={form.company}
                onChange={update("company")}
                placeholder="Company name"
              />
            </label>

            <label>
              Organization type
              <select value={form.role} onChange={update("role")}>
                {roles.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Business phone
              <input
                value={form.phone}
                onChange={update("phone")}
                placeholder="+91..."
              />
            </label>

            <div className="two-col">
              <label>
                City
                <input required value={form.city} onChange={update("city")} />
              </label>

              <label>
                Industrial area
                <input value={form.area} onChange={update("area")} />
              </label>
            </div>

            <label>
              Business address
              <input
                value={form.address}
                onChange={update("address")}
                placeholder="Full business address"
              />
            </label>

            <label>
              GSTIN (optional)
              <input
                value={form.gstin}
                onChange={update("gstin")}
                placeholder="GST identification number"
              />
            </label>

            <button className="primary-btn" disabled={busy}>
              {busy ? "Saving..." : "Register organization"}
              <ArrowRight size={17} />
            </button>
          </form>

          {message && (
            <div className="notice" role="status">{message}</div>
          )}

          <button
            className="primary-btn"
            style={{ marginTop: 12 }}
            onClick={logout}
          >
            <LogOut size={17} />
            Sign out
          </button>
        </section>
      )}

      {/* INVENTORY DASHBOARD */}
      {view === "inventory" && (
        <section
          style={{
            maxWidth: 1100,
            margin: "40px auto",
            padding: "0 20px"
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 16,
              flexWrap: "wrap"
            }}
          >
            <div>
              <p className="card-kicker">
                SPARELINK 360 · ORGANIZATION WORKSPACE
              </p>

              <h1 style={{ marginBottom: 8 }}>Inventory dashboard</h1>

              <p className="muted">
                {organization?.name || "Your organization"}
                {" · "}
                {organization?.city || "Nagpur"}
              </p>
            </div>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                className="primary-btn"
                onClick={() => {
                  setView("buyer");
                  setBuyerSearch("");
                  setBuyerResults([]);
                  setManufacturerFilter("");
                  setConditionFilter("");
                  searchSpareParts("");
                }}
              >
                <Search size={17} />
                Find spare parts
              </button>

              <button className="primary-btn" onClick={logout}>
                <LogOut size={17} />
                Sign out
              </button>
            </div>
          </div>

          <div className="feature-strip" style={{ margin: "25px 0" }}>
            <div>
              <Package />
              <b>{inventory.length}</b>
              <small>Total spare-part listings</small>
            </div>

            <div>
              <ShieldCheck />
              <b>{activeListings}</b>
              <small>Active listings</small>
            </div>

            <div>
              <Boxes />
              <b>{totalUnits}</b>
              <small>Total units in stock</small>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 12,
              flexWrap: "wrap",
              marginBottom: 20
            }}
          >
            <div>
              <h2>My spare parts</h2>
              <p className="muted">
                Manage your organization's inventory.
              </p>
            </div>

            <button
              className="primary-btn"
              onClick={() => {
                if (showPartForm) {
                  cancelEdit();
                } else {
                  setPart(emptyPart);
                  setEditingId(null);
                  setShowPartForm(true);
                  setMessage("");
                }
              }}
            >
              {showPartForm ? <X size={17} /> : <Plus size={17} />}
              {showPartForm ? "Close form" : "Add spare part"}
            </button>
          </div>

          {message && (
            <div className="notice" role="status">{message}</div>
          )}

          {/* ADD / EDIT FORM */}
          {showPartForm && (
            <section
              className="auth-card"
              style={{ maxWidth: 850, margin: "20px 0" }}
            >
              <div className="card-icon">
                <PackagePlus size={22} />
              </div>

              <p className="card-kicker">
                {editingId ? "EDIT INVENTORY LISTING" : "NEW INVENTORY LISTING"}
              </p>

              <h2>{editingId ? "Edit spare part" : "Add a spare part"}</h2>

              <p className="muted">
                Enter accurate technical details to help buyers find the right component.
              </p>

              <form onSubmit={addPart}>
                <label>
                  Part name *
                  <input
                    required
                    value={part.part_name}
                    onChange={updatePart("part_name")}
                    placeholder="e.g. Industrial centrifugal pump"
                  />
                </label>

                <div className="two-col">
                  <label>
                    Part number / SKU
                    <input
                      value={part.part_number}
                      onChange={updatePart("part_number")}
                      placeholder="e.g. PUMP-204"
                    />
                  </label>

                  <label>
                    Manufacturer
                    <input
                      value={part.manufacturer}
                      onChange={updatePart("manufacturer")}
                      placeholder="Manufacturer name"
                    />
                  </label>
                </div>

                <div className="two-col">
                  <label>
                    Category
                    <input
                      value={part.category}
                      onChange={updatePart("category")}
                      placeholder="e.g. Pumps, Motors, Bearings"
                    />
                  </label>

                  <label>
                    Model
                    <input
                      value={part.model}
                      onChange={updatePart("model")}
                      placeholder="Model number"
                    />
                  </label>
                </div>

                <div className="two-col">
                  <label>
                    Quantity *
                    <input
                      required
                      type="number"
                      min="1"
                      value={part.quantity}
                      onChange={updatePart("quantity")}
                    />
                  </label>

                  <label>
                    Unit
                    <select value={part.unit} onChange={updatePart("unit")}>
                      <option value="pieces">Pieces</option>
                      <option value="sets">Sets</option>
                      <option value="kg">Kilograms</option>
                      <option value="litres">Litres</option>
                      <option value="boxes">Boxes</option>
                    </select>
                  </label>
                </div>

                <div className="two-col">
                  <label>
                    Price per unit (₹)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={part.price}
                      onChange={updatePart("price")}
                      placeholder="Optional"
                    />
                  </label>

                  <label>
                    Condition
                    <select
                      value={part.condition}
                      onChange={updatePart("condition")}
                    >
                      {conditions.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label>
                  Technical specifications / description
                  <textarea
                    rows="3"
                    value={part.description}
                    onChange={updatePart("description")}
                    placeholder="Add dimensions, capacity, voltage, material, compatibility details, etc."
                  />
                </label>

                <label>
                  Inventory visibility
                  <select
                    value={part.visibility}
                    onChange={updatePart("visibility")}
                  >
                    <option value="private">Private — only my organization</option>
                    <option value="network">Network — SpareLink members</option>
                    <option value="public">Public — visible to everyone</option>
                  </select>
                </label>

                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button className="primary-btn" disabled={busy}>
                    {busy
                      ? "Saving..."
                      : editingId
                        ? "Update spare part"
                        : "Save spare part"}
                    <ArrowRight size={17} />
                  </button>

                  <button
                    type="button"
                    className="primary-btn"
                    onClick={cancelEdit}
                    disabled={busy}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* INVENTORY SEARCH */}
          <div style={{ display: "flex", gap: 10, margin: "20px 0" }}>
            <div style={{ position: "relative", flex: 1 }}>
              <Search
                size={18}
                style={{ position: "absolute", left: 12, top: 14 }}
              />

              <input
                style={{
                  paddingLeft: 40,
                  width: "100%",
                  boxSizing: "border-box"
                }}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search your inventory..."
              />
            </div>

            <button
              className="primary-btn"
              onClick={() => loadInventory()}
              disabled={busy}
            >
              <RefreshCw size={17} />
            </button>
          </div>

          {busy && <p className="muted">Loading inventory...</p>}

          {!busy && filteredInventory.length === 0 && (
            <section
              className="auth-card"
              style={{ textAlign: "center", margin: "25px 0" }}
            >
              <PackagePlus size={35} />
              <h2>No spare parts found</h2>
              <p className="muted">
                Add your first industrial spare part to start building your inventory.
              </p>

              <button
                className="primary-btn"
                onClick={() => {
                  setPart(emptyPart);
                  setEditingId(null);
                  setShowPartForm(true);
                }}
              >
                <Plus size={17} />
                Add first spare part
              </button>
            </section>
          )}

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
              gap: 16
            }}
          >
            {filteredInventory.map((item) => (
              <article key={item.id} className="auth-card" style={{ margin: 0 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 8
                  }}
                >
                  <div className="card-icon"><Package size={21} /></div>
                  <span className="card-kicker">{item.listing_status}</span>
                </div>

                <h3>{item.part_name}</h3>

                <p className="muted">
                  {item.part_number || "No part number provided"}
                </p>

                <p><b>Manufacturer:</b> {item.manufacturer || "Not specified"}</p>
                <p><b>Category:</b> {item.category || "Not specified"}</p>
                <p><b>Model:</b> {item.model || "Not specified"}</p>
                <p><b>Quantity:</b> {item.quantity} {item.unit}</p>

                <p>
                  <b>Condition:</b>{" "}
                  {conditions.find((c) => c.value === item.condition)?.label || item.condition}
                </p>

                <p>
                  <b>Price:</b>{" "}
                  {item.price == null ? "Contact for price" : `₹${item.price}`}
                </p>

                <p><b>Visibility:</b> {item.visibility}</p>

                <div style={{ display: "flex", gap: 10, marginTop: 16, flexWrap: "wrap" }}>
                  <button
                    className="primary-btn"
                    onClick={() => editPart(item)}
                    disabled={busy}
                  >
                    <Pencil size={16} />
                    Edit
                  </button>

                  <button
                    className="primary-btn"
                    onClick={() => deletePart(item)}
                    disabled={busy}
                  >
                    <Trash2 size={16} />
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>

          <p className="fine-print" style={{ marginTop: 30 }}>
            Organization ID: {orgId}
          </p>
        </section>
      )}

      {/* BUYER SEARCH PAGE */}
      {view === "buyer" && (
        <section
          style={{
            maxWidth: 1100,
            margin: "40px auto",
            padding: "0 20px"
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 16,
              flexWrap: "wrap"
            }}
          >
            <div>
              <p className="card-kicker">SPARELINK 360 · BUYER NETWORK</p>
              <h1>Find spare parts</h1>
              <p className="muted">
                Discover available industrial components from other organizations.
              </p>
            </div>

            <button
              className="primary-btn"
              onClick={() => setView("inventory")}
            >
              <Boxes size={17} />
              My inventory
            </button>
          </div>

          {/* SEARCH */}
          <div
            style={{
              display: "flex",
              gap: 10,
              margin: "25px 0",
              flexWrap: "wrap"
            }}
          >
            <input
              value={buyerSearch}
              onChange={(e) => setBuyerSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") searchSpareParts();
              }}
              placeholder="Search part name, number, manufacturer, model..."
              style={{ flex: 1, minWidth: 220, padding: 14 }}
            />

            <button
              className="primary-btn"
              onClick={() => searchSpareParts()}
              disabled={buyerLoading}
            >
              <Search size={17} />
              {buyerLoading ? "Searching..." : "Search"}
            </button>
          </div>

          {/* FILTERS */}
          <div
            style={{
              display: "flex",
              gap: 12,
              flexWrap: "wrap",
              alignItems: "center",
              marginBottom: 20
            }}
          >
            <Filter size={18} />

            <select
              value={manufacturerFilter}
              onChange={(e) => setManufacturerFilter(e.target.value)}
              style={{ minWidth: 180 }}
            >
              <option value="">All manufacturers</option>
              {manufacturers.map((manufacturer) => (
                <option key={manufacturer} value={manufacturer}>
                  {manufacturer}
                </option>
              ))}
            </select>

            <select
              value={conditionFilter}
              onChange={(e) => setConditionFilter(e.target.value)}
              style={{ minWidth: 180 }}
            >
              <option value="">All conditions</option>
              {conditions.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>

            <button
              className="primary-btn"
              onClick={() => {
                setManufacturerFilter("");
                setConditionFilter("");
              }}
            >
              Clear filters
            </button>
          </div>

          <p className="muted">
            Showing {filteredBuyerResults.length} matching listings.
            Only active Network and Public listings from other organizations are included.
          </p>

          {buyerMessage && (
            <div className="notice" role="status">
              {buyerMessage}
            </div>
          )}

          {buyerLoading && (
            <p className="muted">Searching available spare parts...</p>
          )}

          {/* SEARCH RESULTS */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
              gap: 18,
              marginTop: 22
            }}
          >
            {filteredBuyerResults.map((item) => (
              <article
                key={item.id}
                className="auth-card"
                style={{ margin: 0 }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center"
                  }}
                >
                  <div className="card-icon"><Package size={22} /></div>
                  <span className="card-kicker">AVAILABLE</span>
                </div>

                <h2>{item.part_name}</h2>

                <p className="muted">
                  Part number: {item.part_number || "Not provided"}
                </p>

                <p><b>Manufacturer:</b> {item.manufacturer || "Not specified"}</p>
                <p><b>Category:</b> {item.category || "Not specified"}</p>
                <p><b>Model:</b> {item.model || "Not specified"}</p>
                <p><b>Quantity:</b> {item.quantity} {item.unit}</p>

                <p>
                  <b>Condition:</b>{" "}
                  {conditions.find((c) => c.value === item.condition)?.label || item.condition}
                </p>

                <p>
                  <b>Price:</b>{" "}
                  {item.price == null
                    ? "Contact supplier"
                    : `₹${item.price} per ${item.unit}`}
                </p>

                {item.specifications?.description && (
                  <p>
                    <b>Specifications:</b>{" "}
                    {item.specifications.description}
                  </p>
                )}

                <hr />

                <p className="card-kicker">SUPPLIER DETAILS</p>

                <h3>
                  <Store size={17} style={{ verticalAlign: "middle" }} />{" "}
                  {item.supplier_name || "Supplier"}
                </h3>

                <p>
                  <MapPin size={16} style={{ verticalAlign: "middle" }} />{" "}
                  {[
                    item.supplier_area,
                    item.supplier_city
                  ].filter(Boolean).join(", ") || "Location unavailable"}
                </p>

                {item.supplier_phone ? (
                  <a
                    className="primary-btn"
                    href={`tel:${item.supplier_phone}`}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                      textDecoration: "none",
                      marginTop: 10
                    }}
                  >
                    <Phone size={17} />
                    Call supplier: {item.supplier_phone}
                  </a>
                ) : (
                  <p className="muted">
                    Supplier contact number unavailable.
                  </p>
                )}
              </article>
            ))}
          </div>

          {!buyerLoading && filteredBuyerResults.length === 0 && (
            <section
              className="auth-card"
              style={{ textAlign: "center", marginTop: 25 }}
            >
              <Search size={35} />
              <h2>No matching spare parts</h2>
              <p className="muted">
                Try another part name, part number or manufacturer.
                You can also clear the filters.
              </p>
            </section>
          )}
        </section>
      )}

      {/* FOOTER */}
      {view === "auth" && (
        <>
          <section className="feature-strip">
            <div>
              <Search />
              <b>Search by part number</b>
              <small>Find exact and compatible components.</small>
            </div>

            <div>
              <MapPin />
              <b>Nearby-first discovery</b>
              <small>Prioritize suitable local stock.</small>
            </div>

            <div>
              <PackagePlus />
              <b>Shared inventory</b>
              <small>Each company controls listing visibility.</small>
            </div>
          </section>

          <footer>
            © 2026 SpareLink 360
            <span>Prototype · Phase 1</span>
          </footer>
        </>
      )}
    </main>
  );
}
