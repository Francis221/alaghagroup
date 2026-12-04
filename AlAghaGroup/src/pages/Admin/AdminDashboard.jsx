import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./Admin.css";
import {
  CATEGORIES,
  FALLBACKS,
  logo,
  resolveProjectImage,
} from "../../constants";
import { getAdminSession, logoutAdmin } from "../../services/authService.js";
import {
  createProject,
  deleteProject,
  getProjects,
  updateProject,
} from "../../services/projectService.js";
import ProjectForm from "./ProjectForm.jsx";
import JsonManager from "./JsonManager.jsx";

function AdminThumbnail({ src, alt, id, className = "admin-thumb", style }) {
  const [erroredSrc, setErroredSrc] = useState(null);
  const errored = erroredSrc === src;

  const fallback = FALLBACKS[id ? id % FALLBACKS.length : 0];
  const resolved = resolveProjectImage(src) || src;

  return (
    <img
      src={errored || !resolved ? fallback : resolved}
      alt={alt || "Project"}
      className={className}
      style={style}
      onError={() => setErroredSrc(src)}
    />
  );
}

function formatDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function formatDateTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const NAV_ITEMS = [
  { id: "dashboard", label: "Dashboard", icon: "📊" },
  { id: "projects", label: "All Projects", icon: "📁" },
  { id: "add", label: "Add Project", icon: "➕" },
  { id: "featured", label: "Featured Projects", icon: "★" },
  { id: "categories", label: "Categories", icon: "🏷️" },
  { id: "json", label: "Export / Import JSON", icon: "⇄" },
];

export default function AdminDashboard() {
  const navigate = useNavigate();

  // Auth state
  const [authChecked, setAuthChecked] = useState(false);
  const [adminUser, setAdminUser] = useState(null);

  // Navigation & UI state
  const [activeTab, setActiveTab] = useState("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState(null);

  // Projects state
  const [projects, setProjects] = useState([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [projectsError, setProjectsError] = useState("");

  // Table filter/sort/pagination state
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [featuredFilter, setFeaturedFilter] = useState("all"); // all | featured | non-featured
  const [sortBy, setSortBy] = useState("id_desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Modals
  const [viewProject, setViewProject] = useState(null);
  const [editProject, setEditProject] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const notify = useCallback((type, message) => {
    setToast({ id: Date.now(), type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadProjects = useCallback(async () => {
    setLoadingProjects(true);
    setProjectsError("");
    try {
      const data = await getProjects();
      setProjects(Array.isArray(data?.projects) ? data.projects : []);
    } catch (err) {
      setProjectsError(err.message || "Failed to fetch projects from MongoDB.");
    } finally {
      setLoadingProjects(false);
    }
  }, []);

  // Verify admin session on mount
  useEffect(() => {
    let active = true;
    getAdminSession()
      .then((res) => {
        if (!active) return;
        if (!res?.authenticated) {
          navigate("/admin/login", { replace: true });
          return;
        }
        setAdminUser(res.admin);
        setAuthChecked(true);
        loadProjects();
      })
      .catch(() => {
        if (active) navigate("/admin/login", { replace: true });
      });
    return () => {
      active = false;
    };
  }, [navigate, loadProjects]);

  const handleLogout = async () => {
    try {
      await logoutAdmin();
    } catch {
      // Proceed to login even if cookie already expired
    }
    navigate("/admin/login", { replace: true });
  };

  // Computed stats & categories
  const stats = useMemo(() => {
    const total = projects.length;
    const featured = projects.filter((p) => Boolean(p.featured)).length;
    const nonFeatured = total - featured;

    const catMap = {};
    CATEGORIES.filter((c) => c !== "All").forEach((c) => {
      catMap[c] = { name: c, total: 0, featured: 0 };
    });

    projects.forEach((p) => {
      const cat = p.category || "Uncategorized";
      if (!catMap[cat]) {
        catMap[cat] = { name: cat, total: 0, featured: 0 };
      }
      catMap[cat].total += 1;
      if (p.featured) catMap[cat].featured += 1;
    });

    const categoriesList = Object.values(catMap).sort(
      (a, b) => b.total - a.total
    );

    const recentlyAdded = [...projects]
      .sort((a, b) => {
        const da = new Date(a.createdAt || 0).getTime();
        const db = new Date(b.createdAt || 0).getTime();
        if (db !== da) return db - da;
        return (b.id || 0) - (a.id || 0);
      })
      .slice(0, 5);

    const recentlyUpdated = [...projects]
      .sort((a, b) => {
        const da = new Date(a.updatedAt || 0).getTime();
        const db = new Date(b.updatedAt || 0).getTime();
        if (db !== da) return db - da;
        return (b.id || 0) - (a.id || 0);
      })
      .slice(0, 5);

    return {
      total,
      featured,
      nonFeatured,
      totalCategories: categoriesList.filter((c) => c.total > 0).length,
      categoriesList,
      recentlyAdded,
      recentlyUpdated,
    };
  }, [projects]);

  const availableCategoryNames = useMemo(
    () => stats.categoriesList.map((c) => c.name),
    [stats.categoriesList]
  );

  // Filtered, sorted, paginated table rows
  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    const isFeaturedTab = activeTab === "featured";

    return projects
      .filter((p) => {
        if (isFeaturedTab && !p.featured) return false;
        if (!isFeaturedTab) {
          if (featuredFilter === "featured" && !p.featured) return false;
          if (featuredFilter === "non-featured" && p.featured) return false;
        }
        if (categoryFilter !== "All" && p.category !== categoryFilter) {
          return false;
        }
        if (q) {
          const matchesName = (p.name || "").toLowerCase().includes(q);
          const matchesCat = (p.category || "").toLowerCase().includes(q);
          const matchesId = String(p.id || "").includes(q);
          if (!matchesName && !matchesCat && !matchesId) return false;
        }
        return true;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case "name_asc":
            return (a.name || "").localeCompare(b.name || "");
          case "name_desc":
            return (b.name || "").localeCompare(a.name || "");
          case "newest":
            return (
              new Date(b.createdAt || 0).getTime() -
                new Date(a.createdAt || 0).getTime() ||
              (b.id || 0) - (a.id || 0)
            );
          case "oldest":
            return (
              new Date(a.createdAt || 0).getTime() -
                new Date(b.createdAt || 0).getTime() ||
              (a.id || 0) - (b.id || 0)
            );
          case "updated":
            return (
              new Date(b.updatedAt || 0).getTime() -
                new Date(a.updatedAt || 0).getTime() ||
              (b.id || 0) - (a.id || 0)
            );
          case "id_asc":
            return (a.id || 0) - (b.id || 0);
          case "id_desc":
          default:
            return (b.id || 0) - (a.id || 0);
        }
      });
  }, [projects, search, categoryFilter, featuredFilter, sortBy, activeTab]);

  const totalPages = Math.max(1, Math.ceil(filteredProjects.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedProjects = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return filteredProjects.slice(start, start + pageSize);
  }, [filteredProjects, safePage, pageSize]);

  // CRUD handlers
  const handleCreateProject = async (payload) => {
    const res = await createProject(payload);
    await loadProjects();
    notify(
      "success",
      `Added project "${res?.project?.name || payload.name}" (#${res?.project?.id}).`
    );
    setActiveTab("projects");
  };

  const handleUpdateProject = async (payload) => {
    if (!editProject) return;
    const res = await updateProject(editProject.id, payload);
    await loadProjects();
    setEditProject(null);
    notify(
      "success",
      `Updated project "${res?.project?.name || payload.name}".`
    );
  };

  const handleToggleFeatured = async (project) => {
    try {
      const nextVal = !project.featured;
      await updateProject(project.id, { featured: nextVal });
      await loadProjects();
      notify(
        "success",
        `"${project.name}" ${nextVal ? "marked as Featured" : "removed from Featured"}.`
      );
    } catch (err) {
      notify("error", err.message || "Failed to update featured status.");
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteProject(deleteTarget.id);
      const removedName = deleteTarget.name;
      setDeleteTarget(null);
      await loadProjects();
      notify("success", `Deleted project "${removedName}".`);
    } catch (err) {
      notify("error", err.message || "Failed to delete project.");
    } finally {
      setDeleting(false);
    }
  };

  const switchTab = (tabId) => {
    setActiveTab(tabId);
    setPage(1);
    setSidebarOpen(false);
  };

  if (!authChecked) {
    return (
      <div className="admin-root admin-login-page">
        <div className="admin-login-card" style={{ textAlign: "center" }}>
          <div style={{ fontSize: 14, color: "#64748B", fontWeight: 600 }}>
            Loading Al Agha Admin Dashboard…
          </div>
        </div>
      </div>
    );
  }

  const activeTitle =
    NAV_ITEMS.find((item) => item.id === activeTab)?.label || "Dashboard";

  return (
    <div className="admin-root admin-shell">
      {/* Mobile Sidebar Backdrop */}
      <div
        className={`admin-sidebar-backdrop ${sidebarOpen ? "open" : ""}`}
        onClick={() => setSidebarOpen(false)}
      />

      {/* Sidebar Navigation */}
      <aside className={`admin-sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="admin-sidebar-header">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <img
              src={logo}
              alt="Al Agha Group"
              style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                background: "#FFFFFF",
                padding: 3,
                objectFit: "contain",
              }}
            />
            <div>
              <div style={{ fontWeight: 700, fontSize: 15, color: "#FFFFFF" }}>
                Al Agha Group
              </div>
              <div style={{ fontSize: 10.5, color: "#93C5FD", letterSpacing: "0.08em", textTransform: "uppercase" }}>
                Admin Portal
              </div>
            </div>
          </div>
        </div>

        <nav className="admin-nav-list" aria-label="Admin Navigation">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => switchTab(item.id)}
              className={`admin-nav-item ${activeTab === item.id ? "active" : ""}`}
            >
              <span style={{ width: 20, textAlign: "center", fontSize: 14 }}>
                {item.icon}
              </span>
              <span>{item.label}</span>
            </button>
          ))}

          <button
            type="button"
            onClick={handleLogout}
            className="admin-nav-item logout"
          >
            <span style={{ width: 20, textAlign: "center", fontSize: 14 }}>
              ⏻
            </span>
            <span>Logout</span>
          </button>
        </nav>

        <div className="admin-sidebar-footer">
          <div style={{ fontWeight: 600, color: "#FFFFFF", marginBottom: 2 }}>
            {adminUser?.name || "Administrator"}
          </div>
          <div style={{ fontSize: 11, opacity: 0.75, wordBreak: "break-all" }}>
            {adminUser?.email}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="admin-main">
        <header className="admin-topbar">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <button
              type="button"
              className="admin-mobile-menu-btn"
              onClick={() => setSidebarOpen((o) => !o)}
              aria-label="Toggle sidebar"
            >
              ☰
            </button>
            <div>
              <h1 style={{ fontSize: 19, fontWeight: 700, color: "#0B1220" }}>
                {activeTitle}
              </h1>
              <div style={{ fontSize: 12, color: "#64748B" }}>
                MongoDB Atlas · <code>alaghagroup.projects</code> ({stats.total} records)
              </div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              className="admin-btn admin-btn-secondary admin-btn-sm"
              onClick={loadProjects}
              disabled={loadingProjects}
            >
              {loadingProjects ? "Syncing…" : "Refresh"}
            </button>
            {activeTab !== "add" && (
              <button
                type="button"
                className="admin-btn admin-btn-primary admin-btn-sm"
                onClick={() => switchTab("add")}
              >
                + Add Project
              </button>
            )}
          </div>
        </header>

        <main className="admin-content">
          {projectsError && (
            <div
              role="alert"
              style={{
                background: "#FEF2F2",
                border: "1px solid #FECACA",
                color: "#B91C1C",
                padding: "14px 16px",
                borderRadius: 12,
                marginBottom: 20,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 12,
                flexWrap: "wrap",
              }}
            >
              <div>
                <strong>Database Connection Error:</strong> {projectsError}
              </div>
              <button
                type="button"
                className="admin-btn admin-btn-secondary admin-btn-sm"
                onClick={loadProjects}
              >
                Retry
              </button>
            </div>
          )}

          {/* ── 1. DASHBOARD OVERVIEW ── */}
          {activeTab === "dashboard" && (
            <>
              <div className="admin-stats-grid">
                <div className="admin-stat-card">
                  <div className="admin-stat-label">Total Projects</div>
                  <div className="admin-stat-value">{stats.total}</div>
                </div>
                <div className="admin-stat-card">
                  <div className="admin-stat-label">Featured Projects</div>
                  <div className="admin-stat-value" style={{ color: "#2563EB" }}>
                    {stats.featured}
                  </div>
                </div>
                <div className="admin-stat-card">
                  <div className="admin-stat-label">Non-Featured Projects</div>
                  <div className="admin-stat-value">{stats.nonFeatured}</div>
                </div>
                <div className="admin-stat-card">
                  <div className="admin-stat-label">Total Categories</div>
                  <div className="admin-stat-value">{stats.totalCategories}</div>
                </div>
              </div>

              {/* Quick Action Banner */}
              <div
                className="admin-panel"
                style={{
                  marginBottom: 22,
                  background: "linear-gradient(135deg, #0B1220 0%, #1E3A8A 100%)",
                  color: "#FFFFFF",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 16,
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>
                    Manage Public Portfolio Live
                  </div>
                  <div style={{ fontSize: 13, color: "rgba(255,255,255,0.78)" }}>
                    Every change saved here updates MongoDB Atlas and appears on the Wix embedded website immediately.
                  </div>
                </div>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="admin-btn admin-btn-primary"
                    onClick={() => switchTab("add")}
                  >
                    + Add New Project
                  </button>
                  <button
                    type="button"
                    className="admin-btn admin-btn-secondary"
                    onClick={() => switchTab("json")}
                  >
                    Export / Import JSON
                  </button>
                </div>
              </div>

              <div className="admin-overview-grid">
                {/* Category Distribution */}
                <section className="admin-panel">
                  <h2 style={{ fontSize: 16, fontWeight: 700, color: "#0B1220", marginBottom: 16 }}>
                    Project Category Distribution
                  </h2>
                  <div style={{ display: "grid", gap: 14 }}>
                    {stats.categoriesList.map((cat) => {
                      const pct = stats.total
                        ? Math.round((cat.total / stats.total) * 100)
                        : 0;
                      return (
                        <div key={cat.name}>
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              fontSize: 13,
                              marginBottom: 6,
                            }}
                          >
                            <span style={{ fontWeight: 600, color: "#0F172A" }}>
                              {cat.name}
                            </span>
                            <span style={{ color: "#64748B", fontWeight: 600 }}>
                              {cat.total} ({pct}%)
                            </span>
                          </div>
                          <div
                            style={{
                              height: 8,
                              borderRadius: 999,
                              background: "#E2E8F0",
                              overflow: "hidden",
                            }}
                          >
                            <div
                              style={{
                                height: "100%",
                                width: `${pct}%`,
                                background: "linear-gradient(90deg, #1E3A8A, #2563EB)",
                                borderRadius: 999,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>

                {/* Recently Added */}
                <section className="admin-panel">
                  <h2 style={{ fontSize: 16, fontWeight: 700, color: "#0B1220", marginBottom: 14 }}>
                    Recently Added Projects
                  </h2>
                  {stats.recentlyAdded.length === 0 ? (
                    <div style={{ fontSize: 13, color: "#64748B" }}>
                      No projects found in database.
                    </div>
                  ) : (
                    <div style={{ display: "grid", gap: 10 }}>
                      {stats.recentlyAdded.map((p) => (
                        <div
                          key={p.id}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 12,
                            padding: "8px 10px",
                            borderRadius: 10,
                            border: "1px solid #E2E8F0",
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                            <AdminThumbnail
                              src={p.img}
                              alt={p.name}
                              id={p.id}
                              style={{ width: 46, height: 34, borderRadius: 6 }}
                            />
                            <div style={{ minWidth: 0 }}>
                              <div
                                style={{
                                  fontSize: 13,
                                  fontWeight: 600,
                                  color: "#0F172A",
                                  whiteSpace: "nowrap",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                }}
                              >
                                {p.name}
                              </div>
                              <div style={{ fontSize: 11.5, color: "#64748B" }}>
                                #{p.id} · {p.category}
                              </div>
                            </div>
                          </div>
                          <div style={{ fontSize: 11.5, color: "#64748B", whiteSpace: "nowrap" }}>
                            {formatDate(p.createdAt)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {/* Recently Updated */}
              <section className="admin-panel">
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 14,
                  }}
                >
                  <h2 style={{ fontSize: 16, fontWeight: 700, color: "#0B1220" }}>
                    Recently Updated Projects
                  </h2>
                  <button
                    type="button"
                    className="admin-btn admin-btn-secondary admin-btn-sm"
                    onClick={() => switchTab("projects")}
                  >
                    View All Projects
                  </button>
                </div>
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>Image</th>
                        <th>Project Name</th>
                        <th>Category</th>
                        <th>Featured</th>
                        <th>Last Updated</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.recentlyUpdated.map((p) => (
                        <tr key={p.id}>
                          <td>
                            <AdminThumbnail src={p.img} alt={p.name} id={p.id} />
                          </td>
                          <td>
                            <div style={{ fontWeight: 600, color: "#0B1220" }}>
                              {p.name}
                            </div>
                            <div style={{ fontSize: 11.5, color: "#64748B" }}>
                              ID #{p.id}
                            </div>
                          </td>
                          <td>
                            <span className="admin-cat-badge">{p.category}</span>
                          </td>
                          <td>
                            <span
                              className={`admin-feat-pill ${
                                p.featured ? "is-featured" : "not-featured"
                              }`}
                              style={{ cursor: "default" }}
                            >
                              {p.featured ? "★ Featured" : "Standard"}
                            </span>
                          </td>
                          <td style={{ color: "#64748B", fontSize: 12.5 }}>
                            {formatDateTime(p.updatedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}

          {/* ── 2. ALL PROJECTS & 4. FEATURED PROJECTS TABLE ── */}
          {(activeTab === "projects" || activeTab === "featured") && (
            <section className="admin-panel">
              {/* Filter & Search Toolbar */}
              <div
                style={{
                  display: "flex",
                  gap: 10,
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 18,
                }}
              >
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", flex: 1 }}>
                  <input
                    type="search"
                    className="admin-input"
                    style={{ maxWidth: 280 }}
                    placeholder="Search project name, category, ID…"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                  />

                  <select
                    className="admin-select"
                    style={{ maxWidth: 230 }}
                    value={categoryFilter}
                    onChange={(e) => {
                      setCategoryFilter(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="All">All Categories</option>
                    {availableCategoryNames.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>

                  {activeTab !== "featured" && (
                    <select
                      className="admin-select"
                      style={{ maxWidth: 185 }}
                      value={featuredFilter}
                      onChange={(e) => {
                        setFeaturedFilter(e.target.value);
                        setPage(1);
                      }}
                    >
                      <option value="all">All Statuses</option>
                      <option value="featured">Featured Only</option>
                      <option value="non-featured">Non-Featured Only</option>
                    </select>
                  )}

                  <select
                    className="admin-select"
                    style={{ maxWidth: 195 }}
                    value={sortBy}
                    onChange={(e) => {
                      setSortBy(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="id_desc">Newest ID First</option>
                    <option value="id_asc">Oldest ID First</option>
                    <option value="name_asc">Name (A – Z)</option>
                    <option value="name_desc">Name (Z – A)</option>
                    <option value="newest">Date Added (Newest)</option>
                    <option value="oldest">Date Added (Oldest)</option>
                    <option value="updated">Recently Updated</option>
                  </select>
                </div>

                <div style={{ fontSize: 12.5, color: "#64748B", fontWeight: 600 }}>
                  {filteredProjects.length} matching project(s)
                </div>
              </div>

              {/* Projects Table */}
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Image</th>
                      <th>Project Name</th>
                      <th>Category</th>
                      <th>Featured</th>
                      <th style={{ textAlign: "right" }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {loadingProjects ? (
                      <tr>
                        <td colSpan={5} style={{ textAlign: "center", padding: 36, color: "#64748B" }}>
                          Loading projects from MongoDB…
                        </td>
                      </tr>
                    ) : paginatedProjects.length === 0 ? (
                      <tr>
                        <td colSpan={5} style={{ textAlign: "center", padding: 36, color: "#64748B" }}>
                          No projects match your current filters.
                        </td>
                      </tr>
                    ) : (
                      paginatedProjects.map((project) => (
                        <tr key={project.id}>
                          <td>
                            <AdminThumbnail
                              src={project.img}
                              alt={project.name}
                              id={project.id}
                            />
                          </td>
                          <td>
                            <div style={{ fontWeight: 600, color: "#0B1220" }}>
                              {project.name}
                            </div>
                            <div style={{ fontSize: 11.5, color: "#64748B" }}>
                              ID #{project.id} · Updated {formatDate(project.updatedAt)}
                            </div>
                          </td>
                          <td>
                            <span className="admin-cat-badge">
                              {project.category}
                            </span>
                          </td>
                          <td>
                            <button
                              type="button"
                              onClick={() => handleToggleFeatured(project)}
                              title="Click to toggle featured status"
                              className={`admin-feat-pill ${
                                project.featured ? "is-featured" : "not-featured"
                              }`}
                            >
                              {project.featured ? "★ Featured" : "Standard"}
                            </button>
                          </td>
                          <td>
                            <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
                              <button
                                type="button"
                                className="admin-btn admin-btn-secondary admin-btn-sm"
                                onClick={() => setViewProject(project)}
                              >
                                View
                              </button>
                              <button
                                type="button"
                                className="admin-btn admin-btn-primary admin-btn-sm"
                                onClick={() => setEditProject(project)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="admin-btn admin-btn-danger admin-btn-sm"
                                onClick={() => setDeleteTarget(project)}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination */}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginTop: 18,
                  flexWrap: "wrap",
                  gap: 12,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "#64748B" }}>
                  <span>Rows per page:</span>
                  <select
                    className="admin-select"
                    style={{ width: 78, padding: "5px 8px" }}
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                  >
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                  </select>
                  <span>
                    Page <strong>{safePage}</strong> of <strong>{totalPages}</strong>
                  </span>
                </div>

                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="admin-btn admin-btn-secondary admin-btn-sm"
                    disabled={safePage <= 1}
                    onClick={() => setPage(1)}
                  >
                    « First
                  </button>
                  <button
                    type="button"
                    className="admin-btn admin-btn-secondary admin-btn-sm"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    ‹ Prev
                  </button>
                  <button
                    type="button"
                    className="admin-btn admin-btn-secondary admin-btn-sm"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next ›
                  </button>
                  <button
                    type="button"
                    className="admin-btn admin-btn-secondary admin-btn-sm"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage(totalPages)}
                  >
                    Last »
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* ── 3. ADD PROJECT PAGE ── */}
          {activeTab === "add" && (
            <section className="admin-panel" style={{ maxWidth: 720, margin: "0 auto" }}>
              <h2 style={{ fontSize: 19, fontWeight: 700, color: "#0B1220", marginBottom: 4 }}>
                Add New Project
              </h2>
              <p style={{ fontSize: 13.5, color: "#64748B", marginBottom: 20 }}>
                Create a new project record in MongoDB. A unique project ID is generated automatically.
              </p>

              <ProjectForm
                availableCategories={availableCategoryNames}
                onSubmit={handleCreateProject}
                onCancel={() => switchTab("projects")}
                submitLabel="Save Project"
              />
            </section>
          )}

          {/* ── 5. CATEGORIES VIEW ── */}
          {activeTab === "categories" && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(270px, 1fr))",
                gap: 18,
              }}
            >
              {stats.categoriesList.map((cat) => {
                const pct = stats.total
                  ? Math.round((cat.total / stats.total) * 100)
                  : 0;
                return (
                  <div key={cat.name} className="admin-panel">
                    <div className="admin-cat-badge" style={{ marginBottom: 12 }}>
                      {pct}% of Portfolio
                    </div>
                    <h3 style={{ fontSize: 16, fontWeight: 700, color: "#0B1220", marginBottom: 10 }}>
                      {cat.name}
                    </h3>
                    <div style={{ display: "flex", gap: 18, fontSize: 13, color: "#64748B", marginBottom: 16 }}>
                      <span>
                        Total: <strong style={{ color: "#0B1220" }}>{cat.total}</strong>
                      </span>
                      <span>
                        Featured: <strong style={{ color: "#2563EB" }}>{cat.featured}</strong>
                      </span>
                    </div>
                    <button
                      type="button"
                      className="admin-btn admin-btn-secondary admin-btn-sm"
                      style={{ width: "100%" }}
                      onClick={() => {
                        setCategoryFilter(cat.name);
                        setFeaturedFilter("all");
                        switchTab("projects");
                      }}
                    >
                      Filter Projects in Category →
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* ── 6. EXPORT / IMPORT JSON ── */}
          {activeTab === "json" && (
            <JsonManager
              totalInDb={stats.total}
              onDataChanged={loadProjects}
              notify={notify}
            />
          )}
        </main>
      </div>

      {/* ── VIEW PROJECT MODAL ── */}
      {viewProject && (
        <div className="admin-modal-backdrop" onClick={() => setViewProject(null)}>
          <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header">
              <h3 style={{ fontSize: 16, fontWeight: 700, color: "#0B1220" }}>
                Project Details #{viewProject.id}
              </h3>
              <button
                type="button"
                onClick={() => setViewProject(null)}
                style={{ background: "none", border: "none", fontSize: 18, cursor: "pointer", color: "#64748B" }}
              >
                ✕
              </button>
            </div>
            <div className="admin-modal-body">
              <AdminThumbnail
                src={viewProject.img}
                alt={viewProject.name}
                id={viewProject.id}
                className=""
                style={{
                  width: "100%",
                  height: 240,
                  objectFit: "cover",
                  borderRadius: 12,
                  marginBottom: 18,
                  border: "1px solid #E2E8F0",
                }}
              />
              <h4 style={{ fontSize: 19, fontWeight: 700, color: "#0B1220", marginBottom: 10 }}>
                {viewProject.name}
              </h4>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
                <span className="admin-cat-badge">{viewProject.category}</span>
                <span
                  className={`admin-feat-pill ${
                    viewProject.featured ? "is-featured" : "not-featured"
                  }`}
                  style={{ cursor: "default" }}
                >
                  {viewProject.featured ? "★ Featured Project" : "Standard Project"}
                </span>
              </div>
              <div style={{ fontSize: 12.5, color: "#475569", display: "grid", gap: 6, background: "#F8FAFC", padding: 14, borderRadius: 10 }}>
                <div>
                  <strong>Image Source:</strong> <span style={{ wordBreak: "break-all" }}>{viewProject.img}</span>
                </div>
                <div>
                  <strong>Created:</strong> {formatDateTime(viewProject.createdAt)}
                </div>
                <div>
                  <strong>Last Updated:</strong> {formatDateTime(viewProject.updatedAt)}
                </div>
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 18 }}>
                <button
                  type="button"
                  className="admin-btn admin-btn-secondary"
                  onClick={() => setViewProject(null)}
                >
                  Close
                </button>
                <button
                  type="button"
                  className="admin-btn admin-btn-primary"
                  onClick={() => {
                    const target = viewProject;
                    setViewProject(null);
                    setEditProject(target);
                  }}
                >
                  Edit Project
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── EDIT PROJECT MODAL ── */}
      {editProject && (
        <div className="admin-modal-backdrop" onClick={() => setEditProject(null)}>
          <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
            <div className="admin-modal-header">
              <h3 style={{ fontSize: 16, fontWeight: 700, color: "#0B1220" }}>
                Edit Project #{editProject.id}
              </h3>
              <button
                type="button"
                onClick={() => setEditProject(null)}
                style={{ background: "none", border: "none", fontSize: 18, cursor: "pointer", color: "#64748B" }}
              >
                ✕
              </button>
            </div>
            <div className="admin-modal-body">
              <ProjectForm
                key={editProject.id}
                initialProject={editProject}
                availableCategories={availableCategoryNames}
                onSubmit={handleUpdateProject}
                onCancel={() => setEditProject(null)}
                submitLabel="Save Changes"
              />
            </div>
          </div>
        </div>
      )}

      {/* ── DELETE CONFIRMATION MODAL ── */}
      {deleteTarget && (
        <div
          className="admin-modal-backdrop"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="admin-modal"
            style={{ maxWidth: 460 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="admin-modal-header">
              <h3 style={{ fontSize: 16, fontWeight: 700, color: "#B91C1C" }}>
                Confirm Delete Project
              </h3>
              <button
                type="button"
                onClick={() => !deleting && setDeleteTarget(null)}
                style={{ background: "none", border: "none", fontSize: 18, cursor: "pointer", color: "#64748B" }}
              >
                ✕
              </button>
            </div>
            <div className="admin-modal-body">
              <div
                style={{
                  display: "flex",
                  gap: 12,
                  alignItems: "center",
                  padding: 12,
                  background: "#FEF2F2",
                  border: "1px solid #FECACA",
                  borderRadius: 10,
                  marginBottom: 16,
                }}
              >
                <AdminThumbnail
                  src={deleteTarget.img}
                  alt={deleteTarget.name}
                  id={deleteTarget.id}
                />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 14, color: "#0B1220" }}>
                    {deleteTarget.name}
                  </div>
                  <div style={{ fontSize: 12, color: "#64748B" }}>
                    ID #{deleteTarget.id} · {deleteTarget.category}
                  </div>
                </div>
              </div>

              <p style={{ fontSize: 13.5, color: "#334155", lineHeight: 1.55, marginBottom: 18 }}>
                Are you sure you want to permanently delete this project from MongoDB? This action cannot be undone and will remove the project from the public website immediately.
              </p>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
                <button
                  type="button"
                  className="admin-btn admin-btn-secondary"
                  onClick={() => setDeleteTarget(null)}
                  disabled={deleting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="admin-btn admin-btn-danger"
                  onClick={handleConfirmDelete}
                  disabled={deleting}
                >
                  {deleting ? "Deleting…" : "Delete Permanently"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── TOAST NOTIFICATION ── */}
      {toast && (
        <div className={`admin-toast ${toast.type}`} role="status">
          <span>{toast.type === "success" ? "✓" : "⚠"}</span>
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
