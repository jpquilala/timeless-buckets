import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Clock,
  CloudUpload,
  Copy,
  CreditCard,
  Ellipsis,
  ExternalLink,
  FileVideo,
  Folder,
  FolderClosed,
  FolderPlus,
  Grid2X2,
  HardDrive,
  HelpCircle,
  LayoutList,
  Link,
  Loader2,
  LockKeyhole,
  LogOut,
  Menu,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Users,
  Video,
  X,
} from "lucide-react";
import "./styles.css";
let csrf = "";
async function api(url, method = "GET", body) {
  const r = await fetch("/api" + url, {
    method,
    headers: {
      ...(body instanceof Blob
        ? { "Content-Type": "application/octet-stream" }
        : { "Content-Type": "application/json" }),
      "X-CSRF-Token": csrf,
    },
    body:
      body === undefined
        ? undefined
        : body instanceof Blob
          ? body
          : JSON.stringify(body),
  });
  let data;
  try {
    data = await r.json();
  } catch {
    throw new Error("The server could not complete this request");
  }
  if (!r.ok) throw new Error(data.error || "Request failed");
  return data;
}
const date = (n) =>
  new Date(n).toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const size = (n) =>
  n >= 1024 ** 3
    ? (n / 1024 ** 3).toFixed(1) + " GB"
    : n >= 1024 ** 2
      ? (n / 1024 ** 2).toFixed(1) + " MB"
      : Math.ceil(n / 1024) + " KB";
const money = (n) =>
  new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
    maximumFractionDigits: 0,
  }).format(n);
function Brand() {
  return (
    <a className="brand" href="/">
      <span className="brandmark">
        <svg
          viewBox="0 0 32 32"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        >
          <circle cx="16" cy="16" r="12" />
          <path d="M4 16h24M16 4v24M7.5 7.5c11 4 11 13 0 17m17-17c-11 4-11 13 0 17" />
        </svg>
      </span>
      CourtVault<span className="brand-dot">.</span>
    </a>
  );
}
function App() {
  const [session, setSession] = useState(null),
    [data, setData] = useState(null),
    [page, setPage] = useState("Collections"),
    [selected, setSelected] = useState(null),
    [modal, setModal] = useState(null),
    [notice, setNotice] = useState(""),
    [error, setError] = useState(""),
    [query, setQuery] = useState(""),
    [view, setView] = useState("grid"),
    [filter, setFilter] = useState("All collections"),
    [mobile, setMobile] = useState(false),
    [uploadJobs, setUploadJobs] = useState([]),
    [linkResult, setLinkResult] = useState(null),
    [sort, setSort] = useState("recent");
  const input = useRef(),
    stop = useRef({});
  const route = location.pathname.split("/").filter(Boolean),
    isCustomer = route[0] === "c" || route[0] === "invite";
  async function refresh() {
    const s = await api("/session");
    csrf = s.csrf;
    setSession(s);
    if (s.user?.role === "admin" && !isCustomer) setData(await api("/admin"));
    else if (s.user && route[0] === "c") {
      setData(null);
      setData(await api("/collections/" + route[1]));
    } else if (s.user && route[0] === "invite") {
      setData(null);
      const invite = await api("/invites/" + route[1]);
      if (invite.redirect) location.replace(invite.redirect);
      else setData(invite);
    } else setData(null);
  }
  useEffect(() => {
    (async () => {
      const s = await api("/session");
      csrf = s.csrf;
      if (
        s.demo &&
        !s.user &&
        !isCustomer &&
        !sessionStorage.getItem("courtvault-demo-opened")
      ) {
        sessionStorage.setItem("courtvault-demo-opened", "true");
        await api("/demo/login", "POST", { userId: "demo-admin" });
      }
      await refresh();
    })().catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (notice) {
      const t = setTimeout(() => setNotice(""), 4500);
      return () => clearTimeout(t);
    }
  }, [notice]);
  async function act(fn, message) {
    try {
      setError("");
      await fn();
      await refresh();
      if (message) setNotice(message);
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    }
  }
  async function login(id) {
    await act(() => api("/demo/login", "POST", { userId: id }));
  }
  function openModal(m) {
    setError("");
    setModal(m);
  }
  async function share(url) {
    const full = new URL(url, location.origin).href;
    setLinkResult(full);
    try {
      await navigator.clipboard.writeText(full);
      setNotice("Link copied. Send it to your customer.");
    } catch {
      setNotice("Your link is ready to copy.");
    }
  }
  async function upload(files) {
    if (!selected && !modal?.collectionId) {
      openModal({ type: "upload", files: Array.from(files) });
      return;
    }
    setModal(null);
    for (const file of files) {
      const collectionId = selected || modal?.collectionId;
      const key = file.name + ":" + file.size + ":" + file.lastModified;
      stop.current[key] = false;
      const update = (patch) =>
        setUploadJobs((j) => {
          const prev = j.find((x) => x.key === key);
          return prev
            ? j.map((x) => (x.key === key ? { ...x, ...patch } : x))
            : [...j, { key, name: file.name, progress: 0, ...patch }];
        });
      try {
        update({ status: "Uploading" });
        const u = await api("/uploads", "POST", {
          name: file.name,
          size: file.size,
          mime: file.type || "video/mp4",
          collectionId,
          fingerprint: key,
        });
        const status = await api("/uploads/" + u.id);
        let offset = status.offset;
        update({ progress: Math.round((offset / file.size) * 100) });
        while (offset < file.size && !stop.current[key]) {
          const chunk = file.slice(
            offset,
            Math.min(offset + 4 * 1024 * 1024, file.size),
          );
          const r = await fetch("/api/uploads/" + u.id, {
            method: "PUT",
            headers: {
              "Content-Type": "application/octet-stream",
              "X-CSRF-Token": csrf,
              "Upload-Offset": String(offset),
            },
            body: chunk,
          });
          const result = await r.json();
          if (!r.ok) throw new Error(result.error);
          offset = result.offset;
          update({ progress: Math.round((offset / file.size) * 100) });
        }
        update({
          status:
            offset === file.size
              ? "Complete"
              : "Paused — select the same file to resume",
        });
        await refresh();
      } catch (e) {
        update({ status: "Interrupted — select the same file to resume" });
        setError(e.message);
      }
    }
  }
  if (!session)
    return (
      <div className="loading">
        <Loader2 className="spin" /> Opening CourtVault…
      </div>
    );
  const toast = (
    <>
      {notice && (
        <div className="toast" role="status">
          <Check size={18} />
          {notice}
          <button aria-label="Dismiss" onClick={() => setNotice("")}>
            <X size={16} />
          </button>
        </div>
      )}
      {error && (
        <div className="error-toast" role="alert">
          {error}
          <button aria-label="Dismiss error" onClick={() => setError("")}>
            <X size={16} />
          </button>
        </div>
      )}
    </>
  );
  const demoAccounts = session.demo && (
    <div className="demo-accounts">
      <span>Local demo · choose an account</span>
      <div>
        <button onClick={() => login("demo-admin")}>Admin</button>
        <button onClick={() => login("demo-customer")}>
          Miguel · customer
        </button>
        <button onClick={() => login("demo-other")}>
          Jamie · different account
        </button>
      </div>
    </div>
  );
  if (!session.user)
    return (
      <div className="signin-page">
        <header>
          <Brand />
          <span>
            <LockKeyhole size={14} /> Private by design
          </span>
        </header>
        <main className="signin">
          <div className="signin-icon">
            <LockKeyhole size={30} />
          </div>
          <h1>
            {isCustomer ? "Your game is waiting." : "Welcome to CourtVault."}
          </h1>
          <p>
            Sign in to securely access your basketball recordings. Your account
            keeps your collection private.
          </p>
          <div className="provider-buttons">
            <a
              className="btn"
              href={
                "/auth/google?returnTo=" + encodeURIComponent(location.pathname)
              }
              onClick={(e) => {
                if (!session.providers.google) {
                  e.preventDefault();
                  setError(
                    "Google sign-in is not configured. Contact the workspace owner, or use a demo account below.",
                  );
                }
              }}
              aria-disabled={!session.providers.google}
            >
              <b className="google">G</b> Continue with Google
            </a>
            <a
              className="btn"
              href={
                "/auth/facebook?returnTo=" +
                encodeURIComponent(location.pathname)
              }
              onClick={(e) => {
                if (!session.providers.facebook) {
                  e.preventDefault();
                  setError(
                    "Facebook sign-in is not configured. Contact the workspace owner, or use a demo account below.",
                  );
                }
              }}
              aria-disabled={!session.providers.facebook}
            >
              <b className="facebook">f</b> Continue with Facebook
            </a>
          </div>
          <small>
            Access is linked to your verified account.
            <br />A shared link alone never grants access.
          </small>
          {demoAccounts}
        </main>
        {toast}
      </div>
    );
  if (isCustomer) {
    return (
      <div className="customer-shell">
        <header>
          <Brand />
          <button
            className="btn subtle"
            onClick={() => act(() => api("/logout", "POST"))}
          >
            {session.user.name}
            <LogOut size={16} />
          </button>
        </header>
        <main className="customer-main">
          {route[0] === "invite" ? (
            <div className="invite-panel">
              <ShieldCheck size={42} />
              <h1>Let’s connect your account.</h1>
              <p>
                Your admin needs to approve this signed-in account before your
                14-day access begins.
              </p>
              <div className="account-chip">
                {session.user.name}
                <small>
                  {session.user.provider} · {session.user.email}
                </small>
              </div>
              {data?.requested ? (
                <div className="success-line">
                  <Clock size={18} /> Approval requested. Check back after your
                  admin approves.
                </div>
              ) : (
                <button
                  className="btn primary"
                  onClick={() =>
                    act(
                      () => api("/invites/" + route[1] + "/request", "POST"),
                      "Account submitted for approval",
                    )
                  }
                >
                  Request access <ArrowRight size={16} />
                </button>
              )}
              <button className="btn subtle" onClick={() => act(refresh)}>
                Check approval status
              </button>
            </div>
          ) : data?.videos ? (
            <>
              <a href="/" className="backlink">
                <ArrowLeft size={16} /> CourtVault
              </a>
              <div className="customer-heading">
                <div>
                  <h1>{data.name}</h1>
                  <p>{data.description}</p>
                </div>
                <span className="badge green">
                  <ShieldCheck size={14} /> Private access
                </span>
              </div>
              <div className="customer-collection-layout">
                <aside className="access-banner">
                  <div className="access-panel-top">
                    <ShieldCheck size={21} />
                    <span>Collection access</span>
                    <Check size={19} />
                  </div>
                  <h2>
                    Your game.
                    <br />
                    Ready to keep.
                  </h2>
                  <p>
                    Download the original recordings before your access expires.
                  </p>
                  <div className="expiry-detail">
                    <span>
                      <Clock size={15} /> Access expires
                    </span>
                    <b>
                      {data.expiresAt
                        ? date(data.expiresAt)
                        : "Administrator preview"}
                    </b>
                  </div>
                  <div className="verified-account">
                    <span className="avatar">
                      {session.user.name.slice(0, 1)}
                    </span>
                    <div>
                      <b>{session.user.name}</b>
                      <span>
                        {data.expiresAt
                          ? "Approved account"
                          : "Administrator preview"}
                      </span>
                    </div>
                    <ShieldCheck size={18} />
                  </div>
                  <small>
                    <LockKeyhole size={13} /> Your access is personal to this
                    account.
                  </small>
                </aside>
                <div className="customer-videos">
                  {data.videos.map((v) => (
                    <article className="customer-video" key={v.id}>
                      <img
                        src={"/api/videos/" + v.id + "/thumbnail"}
                        alt="Basketball recording preview"
                      />
                      <div>
                        <h3>{v.name}</h3>
                        <p>
                          <span>
                            <FileVideo size={14} /> Original quality
                          </span>
                          <span>{size(v.size)}</span>
                        </p>
                        <a
                          className="btn primary"
                          href={"/api/videos/" + v.id + "/download"}
                        >
                          <ArrowDownToLine size={17} /> Download Original
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
              {!data.videos.length && (
                <Empty
                  title="Your videos are being prepared"
                  text="Only recordings approved for distribution appear here."
                />
              )}
              <p className="secure-note">
                <LockKeyhole size={14} /> Only your approved account can access
                this collection.
              </p>
            </>
          ) : (
            <div className="invite-panel">
              <LockKeyhole size={40} />
              <h1>Access isn’t available.</h1>
              <p>
                This account may not have access, or your grant has expired or
                been revoked. Contact the admin to check your purchase.
              </p>
              <b>Signed in as {session.user.name}</b>
              <button
                className="btn"
                onClick={() => act(() => api("/logout", "POST"))}
              >
                Use another account
              </button>
            </div>
          )}
          {demoAccounts}
        </main>
        {toast}
      </div>
    );
  }
  if (session.user.role !== "admin")
    return (
      <div className="signin-page">
        <header>
          <Brand />
          <button
            className="btn"
            onClick={() => act(() => api("/logout", "POST"))}
          >
            Sign out
          </button>
        </header>
        <main className="signin">
          <ShieldCheck size={40} />
          <h1>You’re signed in.</h1>
          <p>
            Open the collection link sent by your admin to access your
            recordings.
          </p>
          {demoAccounts}
        </main>
        {toast}
      </div>
    );
  if (!data)
    return (
      <div className="loading">
        <Loader2 className="spin" /> Loading your workspace…{toast}
      </div>
    );
  const current = data.collections.find((c) => c.id === selected),
    allVideos = data.collections.flatMap((c) => c.videos),
    active = data.grants.filter((g) => !g.revoked && g.expiresAt > Date.now()),
    pending = data.payments.filter((p) => !p.verified),
    requests = data.invites
      .filter((i) => !i.used && i.expiresAt > Date.now())
      .flatMap((i) =>
        i.requests.map((userId) => ({
          invite: i,
          user: data.users.find((u) => u.id === userId),
        })),
      ),
    collectionName = (id) =>
      data.collections.find((c) => c.id === id)?.name ||
      "Unavailable collection";
  const collections = data.collections
    .filter((c) => c.name.toLowerCase().includes(query.toLowerCase()))
    .filter(
      (c) =>
        filter === "All collections" ||
        (filter === "Ready to share"
          ? c.videos.some((v) => v.permission)
          : !c.videos.some((v) => v.permission)),
    )
    .sort((a, b) =>
      sort === "name"
        ? a.name.localeCompare(b.name)
        : b.createdAt - a.createdAt,
    );
  const nav = (name, Icon, count) => (
    <button
      className={"nav-item " + (page === name ? "active" : "")}
      onClick={() => {
        setPage(name);
        setSelected(null);
        setQuery("");
        setMobile(false);
      }}
    >
      <Icon size={19} />
      <span>{name}</span>
      {count > 0 && <span className="nav-count">{count}</span>}
    </button>
  );
  return (
    <div className="app-shell">
      <aside className={"sidebar " + (mobile ? "mobile-open" : "")}>
        <div className="sidebar-brand">
          <Brand />
          <button
            className="icon-btn mobile-only"
            aria-label="Close menu"
            onClick={() => setMobile(false)}
          >
            <X size={20} />
          </button>
        </div>
        <div className="workspace">
          <div className="workspace-icon">CV</div>
          <div>
            <b>My workspace</b>
            <span>Administrator</span>
          </div>
          <ChevronDown size={15} />
        </div>

        <nav>
          {nav("Collections", FolderClosed)}
          {nav("Payments", CreditCard, pending.length)}
          {nav("Access & links", Users, requests.length)}
          {nav(
            "Uploads",
            CloudUpload,
            uploadJobs.filter((j) => j.status === "Uploading").length,
          )}
        </nav>
        <div className="sidebar-bottom">
          <div className="storage-box">
            <div>
              <HardDrive size={16} />
              <b>
                {session.demo ? "Local demo storage" : "Private Google Drive"}
              </b>
              <span className="connected-dot" />
            </div>
            <p>
              {size(allVideos.reduce((sum, v) => sum + v.size, 0))} of original
              recordings
            </p>
            <div className="storage-meter">
              <span />
            </div>
            <small>Original quality. Always private.</small>
          </div>
          <button
            className="nav-item"
            onClick={() => openModal({ type: "help" })}
          >
            <HelpCircle size={19} />
            Help & getting started
            <ArrowUpRight size={15} />
          </button>
          <div className="profile">
            <span className="avatar">AR</span>
            <div>
              <b>{session.user.name}</b>
              <span>Workspace owner</span>
            </div>
            <button
              title="Sign out"
              className="icon-btn"
              onClick={() => act(() => api("/logout", "POST"))}
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div>
            <button
              className="icon-btn mobile-only"
              aria-label="Open navigation"
              onClick={() => setMobile(true)}
            >
              <Menu size={22} />
            </button>
            <span>Workspace</span>
            <ChevronRight size={14} />
            <b>{page}</b>
            {current && (
              <>
                <ChevronRight size={14} />
                <b className="breadcrumb-name">{current.name}</b>
              </>
            )}
          </div>
          <div>
            <span className="private-pill">
              <span /> {session.demo ? "Local demo" : "Private workspace"}
            </span>
            <span className="avatar small">AR</span>
          </div>
        </header>
        <main className="main-content">
          <div className="page-heading">
            <div>
              {current && (
                <button className="backlink" onClick={() => setSelected(null)}>
                  <ArrowLeft size={15} /> All collections
                </button>
              )}
              <h1>
                {current
                  ? current.name
                  : page === "Collections"
                    ? "Your collections"
                    : page === "Payments"
                      ? "Payments"
                      : page === "Access & links"
                        ? "Access & links"
                        : "Upload center"}
                <span className="heading-dot">.</span>
              </h1>
              <p>
                {current
                  ? current.description
                  : page === "Collections"
                    ? "Every game. One place. Shared with the right people."
                    : page === "Payments"
                      ? "Record payments, verify them, then send access."
                      : page === "Access & links"
                        ? "The right collection. The right account. Always in your control."
                        : "Upload originals. Pick up right where you left off."}
              </p>
            </div>
            <div className="heading-actions">
              {page === "Collections" && !current && (
                <button
                  className="btn"
                  onClick={() => openModal({ type: "collection" })}
                >
                  <Plus size={17} />
                  New collection
                </button>
              )}
              {page === "Collections" && (
                <button
                  className="btn primary"
                  onClick={() =>
                    current
                      ? input.current.click()
                      : openModal({ type: "upload" })
                  }
                >
                  <CloudUpload size={18} />
                  Upload videos
                </button>
              )}
              {page === "Payments" && (
                <button
                  className="btn primary"
                  onClick={() => openModal({ type: "payment" })}
                >
                  <Plus size={17} />
                  Record payment
                </button>
              )}
            </div>
          </div>
          {page === "Collections" && !current && (
            <>
              <div className="library-summary" aria-label="Library inventory">
                <span>
                  <Folder size={16} />
                  <b>{data.collections.length}</b> collections
                </span>
                <span>
                  <Video size={16} />
                  <b>{allVideos.length}</b> original videos
                </span>
                <span>
                  <Users size={16} />
                  <b>{active.length}</b> active passes
                </span>
              </div>
              <div className="library-toolbar">
                <div className="filter-tabs">
                  {["All collections", "Ready to share", "Drafts"].map((t) => (
                    <button
                      key={t}
                      className={filter === t ? "selected" : ""}
                      onClick={() => setFilter(t)}
                    >
                      {t}
                      {t === "All collections" && (
                        <span>{data.collections.length}</span>
                      )}
                    </button>
                  ))}
                </div>
                <div className="library-tools">
                  <div className="search-box">
                    <Search size={17} />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Search collections…"
                      aria-label="Search collections"
                    />
                  </div>
                  <div className="view-switch">
                    <button
                      aria-label="Grid view"
                      className={view === "grid" ? "selected" : ""}
                      onClick={() => setView("grid")}
                    >
                      <Grid2X2 size={17} />
                    </button>
                    <button
                      aria-label="List view"
                      className={view === "list" ? "selected" : ""}
                      onClick={() => setView("list")}
                    >
                      <LayoutList size={18} />
                    </button>
                  </div>
                </div>
              </div>
              <div className="section-line">
                <span>
                  {collections.length} collection
                  {collections.length !== 1 ? "s" : ""}
                </span>
                <label>
                  Sort by:{" "}
                  <select
                    aria-label="Sort collections"
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                  >
                    <option value="recent">Recently added</option>
                    <option value="name">Name A–Z</option>
                  </select>
                </label>
              </div>
              <div
                className={
                  "collection-grid " + (view === "list" ? "list-view" : "")
                }
              >
                {collections.map((c) => {
                  const ready = c.videos.some((v) => v.permission);
                  const grants = active.filter((g) => g.collectionId === c.id);
                  return (
                    <article className="collection-card" key={c.id}>
                      <button
                        className={"collection-cover cover-" + c.color}
                        onClick={() => setSelected(c.id)}
                        aria-label={"Open " + c.name}
                      >
                        <img
                          src={"/api/collections/" + c.id + "/cover"}
                          alt="Collection video frame preview"
                        />
                        <span className="cover-shade" />
                        <span className="cover-tag">
                          <LockKeyhole size={12} /> Private collection
                        </span>
                        <span className="cover-bottom">
                          <span>
                            <Video size={13} />
                            {c.videos.length} video
                            {c.videos.length !== 1 ? "s" : ""}
                          </span>
                          <ArrowUpRight size={21} />
                        </span>
                      </button>
                      <div className="collection-info">
                        <div className="card-title">
                          <button onClick={() => setSelected(c.id)}>
                            {c.name}
                          </button>
                          <button
                            className="icon-btn"
                            aria-label={"Manage " + c.name}
                            onClick={() =>
                              openModal({
                                type: "editCollection",
                                collection: c,
                              })
                            }
                          >
                            <Ellipsis size={20} />
                          </button>
                        </div>
                        <p>{c.description || "Your next game starts here"}</p>
                        <div className="card-bottom">
                          <span
                            className={"status " + (ready ? "ready" : "draft")}
                          >
                            <span />
                            {ready ? "Ready to share" : "Draft collection"}
                          </span>
                          <span className="card-members">
                            {grants.length ? (
                              <>
                                <span className="tiny-avatar">
                                  {data.users
                                    .find((u) => u.id === grants[0].userId)
                                    ?.name.slice(0, 1)}
                                </span>
                                {grants.length} active
                              </>
                            ) : (
                              <>
                                <Users size={14} /> No active passes
                              </>
                            )}
                          </span>
                        </div>
                        <button
                          className="open-collection"
                          onClick={() => setSelected(c.id)}
                        >
                          Open collection <ArrowUpRight size={18} />
                        </button>
                      </div>
                    </article>
                  );
                })}
                <button
                  className="new-collection-card"
                  onClick={() => openModal({ type: "collection" })}
                >
                  <span>
                    <Plus size={23} />
                  </span>
                  <b>A home for your next game</b>
                  <p>
                    Create a collection, add your videos,
                    <br />
                    and share when you’re ready.
                  </p>
                  <span className="new-card-link">
                    Create collection <ArrowRight size={15} />
                  </span>
                </button>
              </div>
              {!collections.length && query && (
                <Empty
                  title="No collections found"
                  text="Try another name or clear your filters."
                />
              )}
              <div className="workflow-note">
                <span className="note-icon">
                  <ShieldCheck size={23} />
                </span>
                <div>
                  <b>Great games deserve a safe home.</b>
                  <p>
                    Your originals stay private. Only approved accounts with an
                    active pass can view and download.
                  </p>
                </div>
                <button onClick={() => openModal({ type: "help" })}>
                  How access works <ArrowRight size={16} />
                </button>
              </div>
            </>
          )}
          {page === "Collections" && current && (
            <>
              <div className="detail-toolbar">
                <div>
                  <span className="badge">
                    <LockKeyhole size={13} />
                    Private collection
                  </span>
                  <span>
                    {current.videos.length} original video
                    {current.videos.length !== 1 ? "s" : ""}
                  </span>
                </div>
                <button
                  className="btn"
                  onClick={() => share("/c/" + current.id)}
                >
                  <Link size={16} />
                  Copy collection link
                </button>
              </div>
              <div className="permission-note">
                <ShieldCheck size={19} />
                <p>
                  Confirm distribution permission for each video before it
                  appears for customers.
                </p>
              </div>
              <div className="video-list">
                {current.videos.map((v) => (
                  <article className="video-row" key={v.id}>
                    <img
                      src={"/api/videos/" + v.id + "/thumbnail"}
                      alt="Basketball recording preview"
                    />
                    <div className="video-title">
                      <h3>{v.name}</h3>
                      <p>{size(v.size)} · Original quality</p>
                      <span
                        className={
                          "status " + (v.permission ? "ready" : "draft")
                        }
                      >
                        <span />
                        {v.permission
                          ? "Distribution approved"
                          : "Awaiting permission"}
                      </span>
                    </div>
                    <div className="video-actions">
                      <a
                        className="btn"
                        href={"/api/videos/" + v.id + "/download"}
                        aria-label={"Download " + v.name}
                      >
                        <ArrowDownToLine size={17} />
                      </a>
                      <button
                        className="btn"
                        onClick={() => openModal({ type: "video", video: v })}
                      >
                        <Settings2 size={16} />
                        Manage
                      </button>
                    </div>
                  </article>
                ))}
              </div>
              {!current.videos.length && (
                <div
                  className="empty-upload"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    upload(e.dataTransfer.files);
                  }}
                >
                  <CloudUpload size={35} />
                  <h2>Bring your game footage here.</h2>
                  <p>
                    Upload multiple videos from your phone or computer.
                    <br />
                    Your originals stay exactly as you recorded them.
                  </p>
                  <button
                    className="btn primary"
                    onClick={() => input.current.click()}
                  >
                    Choose videos
                  </button>
                  <small>Interrupted? Select the same files to resume.</small>
                </div>
              )}
              <div className="workflow-note">
                <Users size={23} />
                <div>
                  <b>Ready to give someone access?</b>
                  <p>
                    Record and verify their payment, then choose their verified
                    account.
                  </p>
                </div>
                <button
                  onClick={() => {
                    setPage("Payments");
                    openModal({ type: "payment", collectionId: current.id });
                    setSelected(null);
                  }}
                >
                  Record payment <ArrowRight size={16} />
                </button>
              </div>
            </>
          )}
          {page === "Payments" && (
            <>
              <div className="info-banner">
                <CreditCard size={20} />
                <p>
                  Payments happen outside CourtVault. Verify the GCash transfer
                  or cash received before granting access.
                </p>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Customer / collection</th>
                      <th>Payment</th>
                      <th>Recorded</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.payments.map((p) => (
                      <tr key={p.id}>
                        <td>
                          <b>{p.customer}</b>
                          <small>{collectionName(p.collectionId)}</small>
                        </td>
                        <td>
                          <b>{money(p.amount)}</b>
                          <small>
                            {p.method}
                            {p.reference ? " · " + p.reference : ""}
                          </small>
                        </td>
                        <td>{date(p.createdAt)}</td>
                        <td>
                          <span
                            className={
                              "badge " + (p.verified ? "green" : "amber")
                            }
                          >
                            {p.verified ? (
                              <Check size={13} />
                            ) : (
                              <Clock size={13} />
                            )}{" "}
                            {p.verified ? "Verified" : "Needs verification"}
                          </span>
                        </td>
                        <td>
                          {!p.verified ? (
                            <button
                              className="btn"
                              onClick={() =>
                                openModal({ type: "verify", payment: p })
                              }
                            >
                              Verify payment
                            </button>
                          ) : data.grants.some((g) => g.paymentId === p.id) ? (
                            <span className="muted">Access recorded</span>
                          ) : (
                            <button
                              className="btn primary small-btn"
                              onClick={() =>
                                openModal({ type: "grant", payment: p })
                              }
                            >
                              Send access <ArrowRight size={14} />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {!data.payments.length && (
                  <Empty
                    Icon={CreditCard}
                    title="Start with a payment"
                    text="Record a test GCash or cash payment to give a customer access."
                    action={
                      <button
                        className="btn primary"
                        onClick={() => openModal({ type: "payment" })}
                      >
                        <Plus size={17} />
                        Record payment
                      </button>
                    }
                  />
                )}
              </div>
            </>
          )}
          {page === "Access & links" && (
            <>
              {requests.length > 0 && (
                <section className="approval-section">
                  <h2>
                    Accounts awaiting approval <span>{requests.length}</span>
                  </h2>
                  <p>
                    Confirm the account with your customer before approving.
                    Opening an invite never starts access.
                  </p>
                  {requests.map(({ invite, user: u }) => (
                    <div className="approval-row" key={invite.id + u.id}>
                      <span className="avatar">{u?.name.slice(0, 1)}</span>
                      <div>
                        <b>{u?.name}</b>
                        <small>
                          {u?.provider} · {u?.id}
                        </small>
                        <small>
                          {collectionName(
                            data.payments.find((p) => p.id === invite.paymentId)
                              ?.collectionId,
                          )}
                        </small>
                      </div>
                      <button
                        className="btn primary"
                        onClick={() =>
                          act(async () => {
                            const g = await api(
                              "/invites/" + invite.id + "/approve",
                              "POST",
                              { userId: u.id },
                            );
                            await share(g.url);
                          }, "Account approved. Access starts now.")
                        }
                      >
                        Approve account
                      </button>
                    </div>
                  ))}
                </section>
              )}
              <div className="info-banner">
                <ShieldCheck size={20} />
                <p>
                  Links identify a collection. Only the exact approved account
                  can access its videos. Each pass lasts 14 days from
                  activation.
                </p>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Approved customer</th>
                      <th>Collection</th>
                      <th>Access expires</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.grants.map((g) => {
                      const u = data.users.find((u) => u.id === g.userId);
                      return (
                        <tr key={g.id}>
                          <td>
                            <b>{u?.name}</b>
                            <small>
                              {u?.provider} · {u?.email}
                            </small>
                          </td>
                          <td>{collectionName(g.collectionId)}</td>
                          <td>{date(g.expiresAt)}</td>
                          <td>
                            <span
                              className={
                                "badge " +
                                (!g.revoked && g.expiresAt > Date.now()
                                  ? "green"
                                  : "gray")
                              }
                            >
                              {g.revoked
                                ? "Revoked"
                                : g.expiresAt < Date.now()
                                  ? "Expired"
                                  : "Active"}
                            </span>
                          </td>
                          <td>
                            <div className="row-actions">
                              <button
                                className="icon-btn"
                                title="Copy collection link"
                                onClick={() => share("/c/" + g.collectionId)}
                              >
                                <Copy size={16} />
                              </button>
                              {!g.revoked && (
                                <button
                                  className="btn danger subtle"
                                  onClick={() =>
                                    openModal({
                                      type: "revoke",
                                      grant: g,
                                      user: u,
                                    })
                                  }
                                >
                                  Revoke
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {!data.grants.length && (
                  <Empty
                    Icon={Users}
                    title="Your access list starts here"
                    text="Verify a payment, then approve a customer’s account for one collection."
                    action={
                      <button
                        className="btn"
                        onClick={() => setPage("Payments")}
                      >
                        Go to payments <ArrowRight size={16} />
                      </button>
                    }
                  />
                )}
              </div>
              {data.invites.some((i) => !i.used) && (
                <div className="pending-invites">
                  <h2>Pending invitations</h2>
                  {data.invites
                    .filter((i) => !i.used)
                    .map((i) => (
                      <div key={i.id}>
                        <Link size={17} />
                        <b>
                          {
                            data.payments.find((p) => p.id === i.paymentId)
                              ?.customer
                          }
                        </b>
                        <span>
                          {i.expiresAt > Date.now()
                            ? "Expires " + date(i.expiresAt)
                            : "Expired"}
                        </span>
                        <span>{i.requests.length} account request(s)</span>
                      </div>
                    ))}
                </div>
              )}
            </>
          )}
          {page === "Uploads" && (
            <>
              <div
                className="empty-upload"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  openModal({
                    type: "upload",
                    files: Array.from(e.dataTransfer.files),
                  });
                }}
              >
                <CloudUpload size={38} />
                <h2>From courtside to your vault.</h2>
                <p>
                  Choose your collection and upload multiple original videos.
                  <br />
                  No conversions. No quality loss.
                </p>
                <button
                  className="btn primary"
                  onClick={() => openModal({ type: "upload" })}
                >
                  <Plus size={17} />
                  Choose videos
                </button>
                <small>
                  Select the same file to resume an interrupted upload.
                </small>
              </div>
              <UploadList
                jobs={uploadJobs}
                onPause={(key) => (stop.current[key] = true)}
              />
              {data.uploads.filter((u) => !u.completed).length > 0 && (
                <div className="pending-invites">
                  <h2>Interrupted uploads</h2>
                  {data.uploads
                    .filter((u) => !u.completed)
                    .map((u) => (
                      <div key={u.id}>
                        <FileVideo size={18} />
                        <b>{u.name}</b>
                        <span>
                          {Math.round((u.offset / u.size) * 100)}% received
                        </span>
                        <button
                          className="btn"
                          onClick={() =>
                            openModal({
                              type: "upload",
                              collectionId: u.collectionId,
                            })
                          }
                        >
                          Select file to resume
                        </button>
                        <button
                          className="icon-btn"
                          title="Remove interrupted upload to start over"
                          onClick={() =>
                            openModal({ type: "discardUpload", upload: u })
                          }
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </>
          )}
          <footer>
            <span>Made for the game. Built for peace of mind.</span>
            <span>
              <LockKeyhole size={12} /> Original files. Private access.
            </span>
          </footer>
        </main>
      </div>
      <nav
        className={"bottom-nav " + (mobile ? "drawer-open" : "")}
        aria-label="Mobile workspace"
        style={{
          "--tab-index": [
            "Collections",
            "Payments",
            "Access & links",
            "Uploads",
          ].indexOf(page),
        }}
      >
        {nav("Collections", FolderClosed)}
        {nav("Payments", CreditCard, pending.length)}
        {nav("Access & links", Users, requests.length)}
        {nav(
          "Uploads",
          CloudUpload,
          uploadJobs.filter((j) => j.status === "Uploading").length,
        )}
      </nav>
      {mobile && (
        <button
          className="drawer-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <input
        ref={input}
        type="file"
        accept="video/*"
        multiple
        hidden
        onChange={(e) => {
          upload(e.target.files);
          e.target.value = "";
        }}
      />
      {uploadJobs.length > 0 && page !== "Uploads" && (
        <div className="upload-floating">
          <div>
            <b>Video uploads</b>
            <button
              className="icon-btn"
              aria-label="Open upload center"
              onClick={() => setPage("Uploads")}
            >
              <ArrowUpRight size={17} />
            </button>
          </div>
          <UploadList
            jobs={uploadJobs}
            onPause={(key) => (stop.current[key] = true)}
          />
        </div>
      )}
      {linkResult && (
        <Modal
          title="Your CourtVault link is ready"
          close={() => setLinkResult(null)}
        >
          <p className="modal-intro">
            Send this link to your customer. They’ll need to sign in with their
            approved account.
          </p>
          <div className="copy-field">
            <input
              readOnly
              value={linkResult}
              aria-label="Access link"
              onFocus={(e) => e.target.select()}
            />
            <button className="btn" onClick={() => share(linkResult)}>
              <Copy size={17} />
              Copy
            </button>
          </div>
          <div className="modal-buttons">
            <a
              className="btn"
              target="_blank"
              rel="noreferrer"
              href={linkResult}
            >
              Open link <ExternalLink size={15} />
            </a>
            <button className="btn primary" onClick={() => setLinkResult(null)}>
              Done
            </button>
          </div>
        </Modal>
      )}
      {modal && (
        <Modal
          title={
            {
              collection: "New collection",
              editCollection: "Collection settings",
              payment: "Record a payment",
              verify: "Verify payment",
              grant: "Give collection access",
              video: "Manage video",
              deleteVideo: "Remove original video",
              discardUpload: "Discard interrupted upload?",
              revoke: "Revoke collection access?",
              upload: "Upload original videos",
              help: "Your game. Safely shared.",
            }[modal.type]
          }
          close={() => setModal(null)}
        >
          {modal.type === "collection" && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.target);
                if (
                  await act(
                    () => api("/collections", "POST", Object.fromEntries(f)),
                    "Collection created",
                  )
                )
                  setModal(null);
              }}
            >
              <label>
                Collection name
                <input
                  name="name"
                  placeholder="e.g. Friday Night Hoops"
                  required
                  maxLength={120}
                  autoFocus
                />
              </label>
              <label>
                Description <span>optional</span>
                <textarea
                  name="description"
                  placeholder="Court, game date, or a little context…"
                  maxLength={500}
                />
              </label>
              <div className="form-note">
                <LockKeyhole size={15} /> New collections are private by
                default.
              </div>
              <FormButtons
                close={() => setModal(null)}
                text="Create collection"
              />
            </form>
          )}
          {modal.type === "editCollection" && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (
                  await act(
                    () =>
                      api("/collections/" + modal.collection.id, "PATCH", {
                        name: new FormData(e.target).get("name"),
                      }),
                    "Collection renamed",
                  )
                )
                  setModal(null);
              }}
            >
              <label>
                Collection name
                <input
                  name="name"
                  required
                  defaultValue={modal.collection.name}
                  maxLength={120}
                />
              </label>
              <FormButtons close={() => setModal(null)} text="Save changes" />
            </form>
          )}
          {modal.type === "payment" && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const f = Object.fromEntries(new FormData(e.target));
                if (
                  await act(
                    () => api("/payments", "POST", f),
                    "Payment recorded. Verify it before sending access.",
                  )
                )
                  setModal(null);
              }}
            >
              <p className="modal-intro">
                Record a payment you received outside CourtVault.
              </p>
              <label>
                Customer name
                <input
                  name="customer"
                  required
                  placeholder="e.g. Miguel Santos"
                  maxLength={100}
                />
              </label>
              <label>
                Purchased collection
                <select
                  name="collectionId"
                  defaultValue={modal.collectionId || ""}
                  required
                >
                  <option value="" disabled>
                    Choose one collection
                  </option>
                  {data.collections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="form-columns">
                <label>
                  Amount (PHP)
                  <input
                    type="number"
                    name="amount"
                    min="1"
                    step="0.01"
                    placeholder="350"
                    required
                  />
                </label>
                <label>
                  Payment method
                  <select name="method">
                    <option>GCash</option>
                    <option>Cash</option>
                  </select>
                </label>
              </div>
              <label>
                Reference or note <span>optional</span>
                <input
                  name="reference"
                  placeholder="GCash reference number"
                  maxLength={100}
                />
              </label>
              <FormButtons close={() => setModal(null)} text="Record payment" />
            </form>
          )}
          {modal.type === "verify" && (
            <>
              <p className="modal-intro">
                Confirm you received this payment before continuing.
              </p>
              <div className="receipt">
                <b>{modal.payment.customer}</b>
                <strong>{money(modal.payment.amount)}</strong>
                <span>
                  {modal.payment.method} ·{" "}
                  {modal.payment.reference || "No reference provided"}
                </span>
                <span>{collectionName(modal.payment.collectionId)}</span>
              </div>
              <div className="modal-buttons">
                <button className="btn" onClick={() => setModal(null)}>
                  Cancel
                </button>
                <button
                  className="btn primary"
                  onClick={async () => {
                    if (
                      await act(
                        () =>
                          api(
                            "/payments/" + modal.payment.id + "/verify",
                            "POST",
                          ),
                        "Payment verified",
                      )
                    )
                      setModal({ type: "grant", payment: modal.payment });
                  }}
                >
                  <CheckCheck size={17} />
                  Confirm received
                </button>
              </div>
            </>
          )}
          {modal.type === "grant" && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.target);
                const userId = f.get("userId");
                if (
                  await act(async () => {
                    const result = await api(
                      userId === "invite" ? "/invites" : "/grants",
                      "POST",
                      { paymentId: modal.payment.id, userId },
                    );
                    await share(result.url);
                  })
                )
                  setModal(null);
              }}
            >
              <p className="modal-intro">
                For <b>{modal.payment.customer}</b> ·{" "}
                {collectionName(modal.payment.collectionId)}
              </p>
              <label>
                Verified customer account
                <select name="userId" required defaultValue="">
                  <option value="" disabled>
                    Choose a verified account
                  </option>
                  {data.users.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} · {u.provider} · {u.email}
                    </option>
                  ))}
                  <option value="invite">
                    Account not known — create invitation
                  </option>
                </select>
              </label>
              <div className="form-note">
                <ShieldCheck size={18} />
                <span>
                  Known account: 14 days of access starts now.
                  <br />
                  Invitation: expires in 7 days; you must approve the signed-in
                  account before access starts.
                </span>
              </div>
              <FormButtons
                close={() => setModal(null)}
                text="Create access link"
              />
            </form>
          )}
          {modal.type === "revoke" && (
            <>
              <p className="modal-intro">
                {modal.user?.name} will immediately lose access to{" "}
                <b>{collectionName(modal.grant.collectionId)}</b>. New download
                requests will be blocked.
              </p>
              <p className="modal-intro">
                Files already downloaded cannot be recalled.
              </p>
              <div className="modal-buttons">
                <button className="btn" onClick={() => setModal(null)}>
                  Keep access
                </button>
                <button
                  className="btn danger solid"
                  onClick={async () => {
                    if (
                      await act(
                        () =>
                          api("/grants/" + modal.grant.id + "/revoke", "POST"),
                        "Access revoked",
                      )
                    )
                      setModal(null);
                  }}
                >
                  Revoke access
                </button>
              </div>
            </>
          )}
          {modal.type === "video" && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.target);
                if (
                  await act(
                    () =>
                      api("/videos/" + modal.video.id, "PATCH", {
                        name: f.get("name"),
                        collectionId: f.get("collectionId"),
                        permission: f.get("permission") === "on",
                      }),
                    "Video updated",
                  )
                )
                  setModal(null);
              }}
            >
              <label>
                Video name
                <input
                  name="name"
                  required
                  defaultValue={modal.video.name}
                  maxLength={150}
                />
              </label>
              <label>
                Collection
                <select
                  name="collectionId"
                  defaultValue={modal.video.collectionId}
                >
                  {data.collections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  name="permission"
                  defaultChecked={modal.video.permission}
                />
                <span>
                  I confirm I have permission to distribute this video to
                  customers.
                </span>
              </label>
              <p className="field-hint">
                Moving a video immediately removes it from the previous
                collection’s access.
              </p>
              <FormButtons close={() => setModal(null)} text="Save changes" />
              <button
                className="btn danger subtle delete-video"
                type="button"
                onClick={() =>
                  setModal({ type: "deleteVideo", video: modal.video })
                }
              >
                <Trash2 size={16} />
                Remove original video
              </button>
            </form>
          )}
          {modal.type === "deleteVideo" && (
            <>
              <h3>Remove this video permanently?</h3>
              <p className="modal-intro">
                This removes {modal.video.name} from the collection and storage.
              </p>
              <div className="modal-buttons">
                <button className="btn" onClick={() => setModal(null)}>
                  Cancel
                </button>
                <button
                  className="btn danger solid"
                  onClick={async () => {
                    if (
                      await act(
                        () => api("/videos/" + modal.video.id, "DELETE"),
                        "Video removed",
                      )
                    )
                      setModal(null);
                  }}
                >
                  Remove video
                </button>
              </div>
            </>
          )}
          {modal.type === "upload" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const id = new FormData(e.target).get("collectionId");
                setSelected(id);
                setPage("Collections");
                setModal(null);
                if (modal.files) {
                  const files = modal.files;
                  setTimeout(() => {
                    setModal({
                      type: "upload",
                      collectionId: id,
                      files,
                      ready: true,
                    });
                  }, 0);
                } else setTimeout(() => input.current.click(), 0);
              }}
            >
              {modal.ready ? (
                <>
                  <p className="modal-intro">
                    {modal.files.length} video(s) ready for{" "}
                    {collectionName(modal.collectionId)}.
                  </p>
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => upload(modal.files)}
                  >
                    Start upload
                  </button>
                </>
              ) : (
                <>
                  <p className="modal-intro">
                    Choose a collection for your originals. You can select
                    multiple videos in the next step.
                  </p>
                  <label>
                    Collection
                    <select
                      name="collectionId"
                      defaultValue={modal.collectionId || ""}
                      required
                    >
                      <option value="" disabled>
                        Choose a collection
                      </option>
                      {data.collections.map((c) => (
                        <option value={c.id} key={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="form-note">
                    <CloudUpload size={18} />
                    <span>
                      Uploads resume when you select the same file again. Keep
                      this page open while uploading.
                    </span>
                  </div>
                  <FormButtons
                    close={() => setModal(null)}
                    text={modal.files ? "Continue" : "Choose videos"}
                  />
                </>
              )}
            </form>
          )}
          {modal.type === "discardUpload" && (
            <>
              <p className="modal-intro">
                Discard the upload session for {modal.upload.name}? You can
                select the original file to start a fresh upload.
              </p>
              <div className="modal-buttons">
                <button className="btn" onClick={() => setModal(null)}>
                  Keep upload
                </button>
                <button
                  className="btn danger solid"
                  onClick={async () => {
                    if (
                      await act(
                        () => api("/uploads/" + modal.upload.id, "DELETE"),
                        "Upload discarded. You can start a fresh upload.",
                      )
                    )
                      setModal(null);
                  }}
                >
                  Discard upload
                </button>
              </div>
            </>
          )}
          {modal.type === "help" && (
            <div className="help-content">
              <p>From the final buzzer to your customer’s phone.</p>
              {[
                [
                  "Organize your originals",
                  "Create a collection and upload videos. Approve distribution permission for every recording.",
                ],
                [
                  "Verify the payment",
                  "Record a GCash or cash payment after receiving it, then manually verify it.",
                ],
                [
                  "Give the right account access",
                  "Choose one exact collection and a verified customer account, or create an invitation that requires your approval.",
                ],
                [
                  "Share with confidence",
                  "Copy and send the collection link. Access lasts 14 days and you can revoke it at any time.",
                ],
              ].map(([title, text]) => (
                <div key={title}>
                  <ShieldCheck size={21} />
                  <section>
                    <b>{title}</b>
                    <p>{text}</p>
                  </section>
                </div>
              ))}
              {session.demo && (
                <div className="demo-help">
                  <b>You’re in local demo mode.</b>
                  <p>
                    Accounts are simulated and originals are stored locally.
                    Google/Facebook sign-in and private Drive storage require
                    production credentials.
                  </p>
                  <div className="demo-switch">
                    <button
                      className="btn"
                      onClick={() => {
                        setModal(null);
                        login("demo-customer");
                      }}
                    >
                      Switch to Miguel
                    </button>
                    <button
                      className="btn"
                      onClick={() => {
                        setModal(null);
                        login("demo-other");
                      }}
                    >
                      Switch to Jamie
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </Modal>
      )}
      {toast}
    </div>
  );
}
function Modal({ title, close, children }) {
  const ref = useRef(),
    prior = useRef(document.activeElement);
  useEffect(() => {
    const focusable = () =>
      ref.current?.querySelectorAll("button,input,select,textarea,a[href]");
    focusable()?.[0]?.focus();
    const handler = (e) => {
      if (e.key === "Escape") close();
      if (e.key === "Tab") {
        const a = focusable();
        if (!a?.length) return;
        const first = a[0],
          last = a[a.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", handler);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handler);
      document.body.style.overflow = prev;
      prior.current?.focus();
    };
  }, []);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section
        ref={ref}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
      >
        <header>
          <h2 id="modal-title">{title}</h2>
          <button
            className="icon-btn"
            onClick={close}
            aria-label="Close dialog"
          >
            <X size={20} />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
function FormButtons({ close, text }) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="modal-buttons">
      <button className="btn" type="button" onClick={close}>
        Cancel
      </button>
      <button className="btn primary" type="submit">
        {text}
        <ArrowRight size={15} />
      </button>
    </div>
  );
}
function Empty({ Icon = Folder, title, text, action }) {
  return (
    <div className="empty">
      <span>
        <Icon size={27} />
      </span>
      <h2>{title}</h2>
      <p>{text}</p>
      {action}
    </div>
  );
}
function UploadList({ jobs, onPause }) {
  return (
    <div className="upload-list">
      {jobs.map((j) => (
        <div className="upload-job" key={j.key}>
          <FileVideo size={22} />
          <div>
            <b>{j.name}</b>
            <small>
              {j.status} · {j.progress}%
            </small>
            <progress value={j.progress} max={100} />
          </div>
          {j.status === "Uploading" ? (
            <button
              className="icon-btn"
              aria-label={"Pause " + j.name}
              onClick={() => onPause(j.key)}
            >
              <Pause size={17} />
            </button>
          ) : j.status === "Complete" ? (
            <Check size={18} className="green-text" />
          ) : null}
        </div>
      ))}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
