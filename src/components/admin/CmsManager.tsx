"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  HelpCircle,
  FileText,
  Plus,
  CheckCircle2,
  XCircle,
  Trash2,
  ExternalLink,
  Search,
  FolderOpen,
  Layout,
  Globe,
  Sliders,
  Shield,
  Sparkles,
  MapPin,
  Car,
  Star,
  Layers,
  ArrowRight,
  Check,
  X,
  Eye,
  Info,
  Edit2,
  Power,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Calendar,
  MessageSquare,
} from "lucide-react";
import { DEFAULT_FAQ_CHATBOT_CONFIG, type FaqChatbotConfig } from "@/types/siteSettings";
import {
  AdminCard,
  AdminButton,
  AdminBadge,
  AdminModal,
  AdminInput,
  AdminSelect,
  AdminTextarea,
  AdminImageUpload,
  RichHtmlEditor,
} from "@/components/admin/ui";

interface FaqItem {
  id: number;
  category: string;
  question: string;
  answer: string;
  sort_order: number;
  is_active: boolean;
  created_at?: string;
}

interface BlogItem {
  id: number;
  title: string;
  slug: string;
  category: { name: string };
  author_name: string;
  read_time: string | null;
  summary?: string | null;
  content?: string;
  featured_image?: string | null;
  published_at: string | null;
  is_published: boolean;
}

interface CmsManagerProps {
  initialFaqs: FaqItem[];
  blogs: BlogItem[];
  leadCount: number;
  defaultTab?: "faqs" | "blogs" | "policies";
}

export default function CmsManager({
  initialFaqs,
  blogs,
  leadCount,
  defaultTab = "faqs",
}: CmsManagerProps) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const urlTab = searchParams.get("tab");

  const [activeTab, setActiveTab] = useState<"faqs" | "blogs" | "policies">(
    urlTab && ["faqs", "blogs", "policies"].includes(urlTab)
      ? (urlTab as "faqs" | "blogs" | "policies")
      : defaultTab
  );

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (tabParam && ["faqs", "blogs", "policies"].includes(tabParam)) {
      setActiveTab(tabParam as "faqs" | "blogs" | "policies");
    }
  }, [searchParams]);

  const handleTabChange = (tab: "faqs" | "blogs" | "policies") => {
    setActiveTab(tab);
    if (tab === "faqs") {
      router.push("/admin/cms/faqs");
    } else if (tab === "blogs") {
      router.push("/admin/cms/blogs");
    } else if (tab === "policies") {
      router.push("/admin/cms/policies");
    }
  };
  const [faqs, setFaqs] = useState<FaqItem[]>(initialFaqs);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedFaqId, setExpandedFaqId] = useState<number | null>(
    initialFaqs[0]?.id ?? null
  );
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingFaqId, setEditingFaqId] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const emptyFaqForm = {
    question: "",
    answer: "",
    category: "General",
    sort_order: 1,
  };
  const [newFaq, setNewFaq] = useState(emptyFaqForm);

  // FAQ Chatbot & WhatsApp Widget Settings State
  const [chatbotCfg, setChatbotCfg] = useState<FaqChatbotConfig>(DEFAULT_FAQ_CHATBOT_CONFIG);
  const [isChatbotExpanded, setIsChatbotExpanded] = useState(false);
  const [isSavingChatbot, setIsSavingChatbot] = useState(false);

  useEffect(() => {
    if (activeTab !== "faqs") return;
    fetch("/api/v1/admin/cms/chatbot")
      .then((res) => res.json())
      .then((json) => {
        if (json?.success && json.data) {
          setChatbotCfg({ ...DEFAULT_FAQ_CHATBOT_CONFIG, ...json.data });
        }
      })
      .catch(() => {});
  }, [activeTab]);

  const handleSaveChatbot = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingChatbot(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/v1/admin/cms/chatbot", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(chatbotCfg),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to save chatbot settings.");
      }
      setChatbotCfg({ ...DEFAULT_FAQ_CHATBOT_CONFIG, ...json.data });
      setSuccessMsg("FAQ Chatbot & WhatsApp widget settings saved and published.");
      setTimeout(() => setSuccessMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to save chatbot settings.");
    } finally {
      setIsSavingChatbot(false);
    }
  };

  // Blog Management State
  const [blogList, setBlogList] = useState<BlogItem[]>(blogs);
  const [blogSearchQuery, setBlogSearchQuery] = useState("");
  const [blogPage, setBlogPage] = useState(1);
  const BLOGS_PER_PAGE = 6;
  const [isAddBlogModalOpen, setIsAddBlogModalOpen] = useState(false);
  const [editingBlogId, setEditingBlogId] = useState<number | null>(null);
  const emptyBlogForm = {
    title: "",
    slug: "",
    category_name: "Travel Guides",
    author_name: "PrimeRides Editorial",
    read_time: "5 min read",
    featured_image: "/assets/img/blog/1.jpg",
    summary: "",
    content: "",
    is_published: true,
  };
  const [newBlog, setNewBlog] = useState(emptyBlogForm);

  const openCreateFaqModal = () => {
    setEditingFaqId(null);
    setErrorMsg(null);
    setNewFaq(emptyFaqForm);
    setIsAddModalOpen(true);
  };

  const openEditFaqModal = (faq: FaqItem) => {
    setEditingFaqId(faq.id);
    setErrorMsg(null);
    setNewFaq({
      question: faq.question,
      answer: faq.answer,
      category: faq.category || "General",
      sort_order: faq.sort_order ?? 1,
    });
    setIsAddModalOpen(true);
  };

  const openCreateBlogModal = () => {
    setEditingBlogId(null);
    setErrorMsg(null);
    setNewBlog(emptyBlogForm);
    setIsAddBlogModalOpen(true);
  };

  const openEditBlogModal = (b: BlogItem) => {
    setEditingBlogId(b.id);
    setErrorMsg(null);
    setNewBlog({
      title: b.title,
      slug: b.slug,
      category_name: b.category?.name || "Travel Guides",
      author_name: b.author_name || "PrimeRides Editorial",
      read_time: b.read_time || "5 min read",
      featured_image: b.featured_image || "/assets/img/blog/1.jpg",
      summary: b.summary || "",
      content: b.content || "",
      is_published: b.is_published,
    });
    setIsAddBlogModalOpen(true);
  };

  const filteredFaqs = faqs.filter((f) => {
    const q = searchQuery.toLowerCase();
    return (
      f.question.toLowerCase().includes(q) ||
      f.answer.toLowerCase().includes(q)
    );
  });

  const handleToggleFaq = async (id: number, currentStatus: boolean) => {
    try {
      const res = await fetch("/api/v1/admin/faqs", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, is_active: !currentStatus }),
      });

      if (!res.ok) {
        throw new Error("Failed to update FAQ status.");
      }

      setFaqs((prev) =>
        prev.map((f) => (f.id === id ? { ...f, is_active: !currentStatus } : f))
      );
      setSuccessMsg(`FAQ status toggled to ${!currentStatus ? "Active" : "Inactive"}.`);
      setTimeout(() => setSuccessMsg(null), 3500);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to toggle FAQ.");
      setTimeout(() => setErrorMsg(null), 3500);
    }
  };

  const handleDeleteFaq = async (id: number) => {
    if (!confirm("Are you sure you want to permanently remove this FAQ item?")) return;

    try {
      const res = await fetch(`/api/v1/admin/faqs?id=${id}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        throw new Error("Failed to delete FAQ.");
      }

      setFaqs((prev) => prev.filter((f) => f.id !== id));
      setSuccessMsg("FAQ deleted successfully from website knowledge base.");
      setTimeout(() => setSuccessMsg(null), 3500);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to delete FAQ.");
      setTimeout(() => setErrorMsg(null), 3500);
    }
  };

  const handleCreateFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const isEdit = editingFaqId !== null;
      const res = await fetch("/api/v1/admin/faqs", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isEdit ? { id: editingFaqId, ...newFaq } : newFaq),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Failed to ${isEdit ? "update" : "create"} FAQ.`);
      }

      if (isEdit) {
        setFaqs((prev) => prev.map((f) => (f.id === editingFaqId ? { ...f, ...data.data } : f)));
        setSuccessMsg("FAQ updated and synced to website knowledge base!");
      } else {
        setFaqs((prev) => [...prev, data.data]);
        setSuccessMsg("New FAQ item created and published to live website!");
      }
      setIsAddModalOpen(false);
      setEditingFaqId(null);
      setNewFaq(emptyFaqForm);
      setTimeout(() => setSuccessMsg(null), 3500);
    } catch (err: any) {
      setErrorMsg(err.message || "An error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCreateBlog = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);

    try {
      const isEdit = editingBlogId !== null;
      const res = await fetch(isEdit ? `/api/v1/admin/blogs/${editingBlogId}` : "/api/v1/admin/blogs", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newBlog),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || `Failed to ${isEdit ? "update" : "create"} blog article.`);
      }

      const saved = data.data;
      const serializedItem: BlogItem = {
        id: saved.id,
        title: saved.title,
        slug: saved.slug,
        category: { name: saved.category?.name || newBlog.category_name },
        author_name: saved.author_name,
        read_time: saved.read_time,
        summary: saved.summary,
        content: saved.content,
        featured_image: saved.featured_image,
        published_at: saved.published_at ? new Date(saved.published_at).toISOString() : new Date().toISOString(),
        is_published: saved.is_published,
      };

      if (isEdit) {
        setBlogList((prev) => prev.map((b) => (b.id === editingBlogId ? serializedItem : b)));
        setSuccessMsg("Blog article updated successfully!");
      } else {
        setBlogList((prev) => [serializedItem, ...prev]);
        setSuccessMsg("New blog article published successfully!");
      }

      setIsAddBlogModalOpen(false);
      setEditingBlogId(null);
      setNewBlog(emptyBlogForm);
      setTimeout(() => setSuccessMsg(null), 3500);
    } catch (err: any) {
      setErrorMsg(err.message || "An error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleBlogPublish = async (b: BlogItem) => {
    try {
      const res = await fetch(`/api/v1/admin/blogs/${b.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_published: !b.is_published }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to toggle publish state.");
      }
      setBlogList((prev) =>
        prev.map((item) => (item.id === b.id ? { ...item, is_published: !b.is_published } : item))
      );
      setSuccessMsg(`Article '${b.title}' ${!b.is_published ? "published" : "moved to draft"}.`);
      setTimeout(() => setSuccessMsg(null), 3500);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to update article status.");
    }
  };

  const handleDeleteBlog = async (b: BlogItem) => {
    if (!confirm(`Delete blog article '${b.title}'? It will be removed from /blogs.`)) return;
    try {
      const res = await fetch(`/api/v1/admin/blogs/${b.id}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Failed to delete blog article.");
      }
      setBlogList((prev) => prev.filter((item) => item.id !== b.id));
      setSuccessMsg(`Article '${b.title}' deleted.`);
      setTimeout(() => setSuccessMsg(null), 3500);
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to delete article.");
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner Stats — Equal 4-sided padding & luxury gold elevation */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <div
          className="bg-white border border-[#e8edf2]/85 p-5 shadow-[0_4px_20px_rgba(15,23,42,0.03)] hover:shadow-[0_10px_24px_rgba(15,23,42,0.06)] transition-all duration-200 flex flex-col justify-between"
          style={{ borderRadius: "20px" }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-slate-500 font-bold">
              Active Knowledge FAQs
            </span>
            <div className="w-9 h-9 rounded-full bg-amber-50 border border-amber-200/70 flex items-center justify-center text-amber-600">
              <HelpCircle className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="font-heading text-2xl font-black text-[#1c274c]">
              {faqs.filter((f) => f.is_active).length}{" "}
              <span className="text-xs font-semibold text-slate-400">/ {faqs.length} total</span>
            </div>
            <div className="text-[11.5px] text-slate-500 mt-1 font-medium flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block"></span>
              <span>Live on /faq &amp; booking widget</span>
            </div>
          </div>
        </div>

        <div
          className="bg-white border border-[#e8edf2]/85 p-5 shadow-[0_4px_20px_rgba(15,23,42,0.03)] hover:shadow-[0_10px_24px_rgba(15,23,42,0.06)] transition-all duration-200 flex flex-col justify-between"
          style={{ borderRadius: "20px" }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-slate-500 font-bold">
              Travel Journal Articles
            </span>
            <div className="w-9 h-9 rounded-full bg-sky-50 border border-sky-200/70 flex items-center justify-center text-sky-600">
              <FileText className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="font-heading text-2xl font-black text-[#1c274c]">
              {blogs.length}
            </div>
            <div className="text-[11.5px] text-slate-500 mt-1 font-medium flex items-center gap-1.5">
              <Link href="/blogs" target="_blank" className="text-[#c59b27] font-bold hover:underline flex items-center gap-1">
                <span>View live articles</span>
                <ExternalLink className="w-3 h-3" />
              </Link>
            </div>
          </div>
        </div>

        <div
          className="bg-white border border-[#e8edf2]/85 p-5 shadow-[0_4px_20px_rgba(15,23,42,0.03)] hover:shadow-[0_10px_24px_rgba(15,23,42,0.06)] transition-all duration-200 flex flex-col justify-between"
          style={{ borderRadius: "20px" }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-slate-500 font-bold">
              Inbound Contact Leads
            </span>
            <div className="w-9 h-9 rounded-full bg-emerald-50 border border-emerald-200/70 flex items-center justify-center text-emerald-600">
              <FolderOpen className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-3">
            <div className="font-heading text-2xl font-black text-[#1c274c]">
              {leadCount}
            </div>
            <div className="text-[11.5px] text-slate-500 mt-1 font-medium">
              <Link href="/admin/bookings" className="text-[#c59b27] font-bold hover:underline flex items-center gap-1">
                <span>Manage inquiries in Bookings</span>
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          </div>
        </div>

        <div
          className="bg-gradient-to-br from-[#1c274c] to-[#1e293b] text-white border border-[#c59b27]/30 p-5 shadow-[0_4px_20px_rgba(0,0,0,0.15)] transition-all duration-200 flex flex-col justify-between"
          style={{ borderRadius: "20px" }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] uppercase tracking-wider text-[#f7d58b] font-bold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>CMS Architecture</span>
            </span>
            <span className="px-2 py-0.5 rounded-full text-[9.5px] font-mono font-bold bg-[#c59b27]/25 text-[#f7d58b] border border-[#c59b27]/40">
              v2.4 Ready
            </span>
          </div>
          <div className="mt-3">
            <div className="text-sm font-bold text-white flex items-center gap-1.5">
              <span>Full Website Engine</span>
            </div>
            <p className="text-[11px] text-slate-300 mt-1 leading-snug">
              Homepage, Banners, Hub Guides &amp; Policy modules synchronized.
            </p>
          </div>
        </div>
      </div>

      {/* Action Messages */}
      {successMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2.5 shadow-xs">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-center gap-2.5 shadow-xs">
          <XCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Navigation Pill Bar & Controls — Unified Website-Matched Capsule Tabs */}
      <div className="d-flex flex-column flex-lg-row align-items-lg-center justify-content-between gap-4 border-bottom pb-4">
        <ul className="nav nav-pills nav-pills-custom mb-0">
          <li className="nav-item">
            <button
              type="button"
              onClick={() => handleTabChange("faqs")}
              className={`nav-link ${activeTab === "faqs" ? "active" : ""}`}
            >
              <HelpCircle className="w-3.5 h-3.5 opacity-85" />
              <span>FAQs &amp; Knowledge Base</span>
              <span className="badge rounded-pill">
                {faqs.length}
              </span>
            </button>
          </li>

          <li className="nav-item">
            <button
              type="button"
              onClick={() => handleTabChange("blogs")}
              className={`nav-link ${activeTab === "blogs" ? "active" : ""}`}
            >
              <FileText className="w-3.5 h-3.5 opacity-85" />
              <span>Articles &amp; Journal</span>
              <span className="badge rounded-pill">
                {blogs.length}
              </span>
            </button>
          </li>

          <li className="nav-item">
            <Link
              href="/admin/cms/homepage"
              className="nav-link"
            >
              <Layout className="w-3.5 h-3.5 opacity-85" />
              <span>Homepage &amp; Hero</span>
            </Link>
          </li>

          <li className="nav-item">
            <Link
              href="/admin/cms/policies"
              className="nav-link"
            >
              <Shield className="w-3.5 h-3.5 opacity-85" />
              <span>Policies &amp; Legal</span>
            </Link>
          </li>
        </ul>

        {/* Global Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          {activeTab === "faqs" && (
            <AdminButton
              variant="primary"
              size="sm"
              icon={<Plus className="w-3.5 h-3.5" />}
              onClick={openCreateFaqModal}
            >
              Add New FAQ
            </AdminButton>
          )}

          {activeTab === "blogs" && (
            <AdminButton
              variant="primary"
              size="sm"
              icon={<Plus className="w-3.5 h-3.5" />}
              onClick={openCreateBlogModal}
            >
              Add New Article
            </AdminButton>
          )}

          <AdminButton
            href="/faq"
            target="_blank"
            variant="secondary"
            size="sm"
            icon={<ExternalLink className="w-3.5 h-3.5 text-slate-500" />}
          >
            View /faq
          </AdminButton>

          <AdminButton
            href="/blogs"
            target="_blank"
            variant="secondary"
            size="sm"
            icon={<ExternalLink className="w-3.5 h-3.5 text-slate-500" />}
          >
            View /blogs
          </AdminButton>
        </div>
      </div>

      {/* =========================================================================
          TAB 1: FAQS & KNOWLEDGE BASE
          ========================================================================= */}
      {activeTab === "faqs" && (
        <div className="space-y-4">
          {/* Search & Category Filter Controls */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                id="admin-search-faqs"
                name="admin-search-faqs"
                type="text"
                placeholder="Search FAQs by question or answer..."
                aria-label="Search FAQs by question or answer"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="form-control form-control-sm ps-5 rounded-pill"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Total Filtered Count */}
            <div className="text-xs text-slate-500 font-medium">
              Showing <span className="font-bold text-[#1c274c]">{filteredFaqs.length}</span> of {faqs.length} FAQs
            </div>
          </div>

          {/* FAQ Items — Homepage Accordion Style */}
          <div className="space-y-2.5">
            {filteredFaqs.length === 0 ? (
              <div
                className="text-center py-16 bg-white border border-[#e8edf2]/80 p-6 text-slate-500"
                style={{ borderRadius: "20px" }}
              >
                <HelpCircle className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                <h4 className="text-sm font-bold text-[#1c274c]">No matching FAQs found</h4>
                <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                  Try adjusting your search query or create a new FAQ item.
                </p>
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="mt-4 px-4 py-1.5 rounded-full text-xs font-bold bg-[#c59b27] text-[#090e1a] hover:bg-[#a68019] transition-colors"
                  >
                    Reset Search
                  </button>
                )}
              </div>
            ) : (
              filteredFaqs.map((faq) => {
                const isExpanded = expandedFaqId === faq.id;
                return (
                  <div
                    key={faq.id}
                    className={`bg-white border transition-all duration-200 overflow-hidden ${
                      isExpanded
                        ? "border-[#c59b27] shadow-[0_8px_24px_rgba(197,155,39,0.12)]"
                        : "border-[#e8edf2] hover:border-slate-300 shadow-[0_2px_10px_rgba(15,23,42,0.03)]"
                    }`}
                    style={{ borderRadius: "16px" }}
                  >
                    <div
                      onClick={() => setExpandedFaqId(isExpanded ? null : faq.id)}
                      className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer select-none"
                    >
                      <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                        <span
                          className={`w-7 h-7 rounded-lg flex items-center justify-center font-mono text-[11px] font-bold shrink-0 ${
                            isExpanded
                              ? "bg-[#c59b27] text-white"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          #{faq.sort_order}
                        </span>
                        <h4
                          className={`text-[14px] font-bold leading-snug mb-0 ${
                            isExpanded ? "text-[#9a7514]" : "text-[#1c274c]"
                          }`}
                        >
                          {faq.question}
                        </h4>
                      </div>

                      <div
                        className="flex items-center gap-2 shrink-0 self-end sm:self-center"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <AdminBadge variant={faq.is_active ? "success" : "neutral"}>
                          {faq.is_active ? "Live" : "Inactive"}
                        </AdminBadge>
                        <button
                          type="button"
                          onClick={() => openEditFaqModal(faq)}
                          className="px-2.5 py-1.5 text-xs font-bold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 flex items-center gap-1 cursor-pointer"
                          title="Edit FAQ"
                        >
                          <Edit2 className="w-3.5 h-3.5 text-[#c59b27]" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleFaq(faq.id, faq.is_active)}
                          className={`px-2.5 py-1.5 text-xs font-bold rounded-lg transition-colors flex items-center gap-1 cursor-pointer border ${
                            faq.is_active
                              ? "bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200"
                              : "bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100"
                          }`}
                          title={faq.is_active ? "Deactivate FAQ" : "Publish FAQ Live"}
                        >
                          {faq.is_active ? (
                            <>
                              <X className="w-3.5 h-3.5 text-slate-500" />
                              <span>Hide</span>
                            </>
                          ) : (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Publish</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteFaq(faq.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                          title="Delete FAQ"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpandedFaqId(isExpanded ? null : faq.id)}
                          className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg cursor-pointer"
                          aria-label={isExpanded ? "Collapse" : "Expand"}
                        >
                          <ChevronDown
                            className={`w-4 h-4 transition-transform duration-200 ${
                              isExpanded ? "rotate-180 text-[#c59b27]" : ""
                            }`}
                          />
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="px-5 pb-4 pt-2 border-t border-slate-100 bg-amber-50/20">
                        <p className="text-[13px] text-slate-600 leading-relaxed mb-0 pl-10">
                          {faq.answer}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Floating FAQ Chatbot & WhatsApp Assistant Config */}
          <AdminCard className="mt-4">
            <div
              onClick={() => setIsChatbotExpanded((prev) => !prev)}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer select-none"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-50 border border-amber-200/70 flex items-center justify-center text-[#c59b27] shrink-0">
                  <MessageSquare className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold text-[#1c274c] mb-0">
                      Guided FAQ Chatbot &amp; WhatsApp Widget
                    </h4>
                    <AdminBadge variant={chatbotCfg.enabled ? "success" : "neutral"}>
                      {chatbotCfg.enabled ? "Live on Website" : "Hidden"}
                    </AdminBadge>
                  </div>
                  <p className="text-xs text-slate-500 mb-0 mt-0.5">
                    Shows your active FAQs above in a floating assistant popup and redirects users to WhatsApp after viewing an answer.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 self-end sm:self-center">
                <span className="text-xs font-semibold text-slate-500">
                  {isChatbotExpanded ? "Hide Settings" : "Configure Widget"}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-slate-500 transition-transform ${
                    isChatbotExpanded ? "rotate-180 text-[#c59b27]" : ""
                  }`}
                />
              </div>
            </div>

            {isChatbotExpanded && (
              <form onSubmit={handleSaveChatbot} className="mt-4 pt-4 border-t border-slate-100 space-y-4">
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/70">
                  <div>
                    <div className="text-xs font-bold text-[#1c274c]">Enable FAQ Chatbot Widget</div>
                    <div className="text-[11px] text-slate-500">
                      Display the floating bottom-right FAQ assistant button across public website pages.
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={chatbotCfg.enabled}
                      onChange={(e) =>
                        setChatbotCfg((prev) => ({ ...prev, enabled: e.target.checked }))
                      }
                      className="w-4 h-4 shrink-0 accent-[#c59b27] rounded cursor-pointer"
                    />
                    <span className="text-xs font-bold text-slate-700">
                      {chatbotCfg.enabled ? "Enabled" : "Disabled"}
                    </span>
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <AdminInput
                    label="Floating Launcher Button Text"
                    value={chatbotCfg.launcherLabel}
                    onChange={(e) =>
                      setChatbotCfg((prev) => ({ ...prev, launcherLabel: e.target.value }))
                    }
                    placeholder="Quick FAQs"
                  />
                  <AdminInput
                    label="Assistant Header Title"
                    value={chatbotCfg.botName}
                    onChange={(e) =>
                      setChatbotCfg((prev) => ({ ...prev, botName: e.target.value }))
                    }
                    placeholder="PrimeRides Assistant"
                  />
                  <AdminInput
                    label="Header Subtitle"
                    value={chatbotCfg.subtitle}
                    onChange={(e) =>
                      setChatbotCfg((prev) => ({ ...prev, subtitle: e.target.value }))
                    }
                    placeholder="Instant FAQ Answers & WhatsApp Desk"
                  />
                  <AdminInput
                    label="WhatsApp Number (optional — defaults to Site Concierge WhatsApp)"
                    value={chatbotCfg.whatsappNumber}
                    onChange={(e) =>
                      setChatbotCfg((prev) => ({ ...prev, whatsappNumber: e.target.value }))
                    }
                    placeholder="Leave blank to inherit Site Settings WhatsApp"
                  />
                  <AdminInput
                    label="WhatsApp Button Label"
                    value={chatbotCfg.whatsappCtaLabel}
                    onChange={(e) =>
                      setChatbotCfg((prev) => ({ ...prev, whatsappCtaLabel: e.target.value }))
                    }
                    placeholder="Chat on WhatsApp"
                  />
                  <AdminInput
                    label="Ask Another Question Button Label"
                    value={chatbotCfg.askAnotherLabel}
                    onChange={(e) =>
                      setChatbotCfg((prev) => ({ ...prev, askAnotherLabel: e.target.value }))
                    }
                    placeholder="Ask another question"
                  />
                </div>

                <AdminTextarea
                  label="Welcome Message"
                  rows={2}
                  value={chatbotCfg.welcomeMessage}
                  onChange={(e) =>
                    setChatbotCfg((prev) => ({ ...prev, welcomeMessage: e.target.value }))
                  }
                  placeholder="Hi! Welcome to PrimeRides. Tap any question below for an instant answer..."
                />

                <AdminInput
                  label="WhatsApp Pre-filled Message Prefix"
                  value={chatbotCfg.whatsappPrefillPrefix}
                  onChange={(e) =>
                    setChatbotCfg((prev) => ({
                      ...prev,
                      whatsappPrefillPrefix: e.target.value,
                    }))
                  }
                  placeholder="Hi PrimeRides, I checked the FAQ and need help with:"
                />

                <div className="flex justify-end">
                  <AdminButton type="submit" variant="primary" size="sm" disabled={isSavingChatbot}>
                    {isSavingChatbot ? "Saving..." : "Save Chatbot Settings"}
                  </AdminButton>
                </div>
              </form>
            )}
          </AdminCard>
        </div>
      )}

      {/* =========================================================================
          TAB 2: ARTICLES & JOURNAL (LUXURY BLOG CARD GRID + PAGINATION)
          ========================================================================= */}
      {activeTab === "blogs" && (() => {
        const bQuery = blogSearchQuery.trim().toLowerCase();
        const filteredBlogs = blogList.filter((b) => {
          if (!bQuery) return true;
          return (
            b.title.toLowerCase().includes(bQuery) ||
            (b.category?.name || "").toLowerCase().includes(bQuery) ||
            (b.summary || "").toLowerCase().includes(bQuery)
          );
        });
        const totalBlogPages = Math.max(1, Math.ceil(filteredBlogs.length / BLOGS_PER_PAGE));
        const safeBlogPage = Math.min(blogPage, totalBlogPages);
        const startIdx = (safeBlogPage - 1) * BLOGS_PER_PAGE;
        const pagedBlogs = filteredBlogs.slice(startIdx, startIdx + BLOGS_PER_PAGE);

        return (
          <div className="space-y-4">
            {/* Search & Count Bar */}
            <div
              className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#e8edf2]/80 px-4 py-3 shadow-xs"
              style={{ borderRadius: "16px" }}
            >
              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search articles by title or category..."
                  value={blogSearchQuery}
                  onChange={(e) => {
                    setBlogSearchQuery(e.target.value);
                    setBlogPage(1);
                  }}
                  className="w-full pl-9 pr-8 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-full focus:outline-none focus:border-[#c59b27]"
                />
                {blogSearchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setBlogSearchQuery("");
                      setBlogPage(1);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-3 text-xs text-slate-500 font-medium">
                <span>
                  Showing <strong className="text-[#1c274c]">{pagedBlogs.length}</strong> of{" "}
                  <strong className="text-[#1c274c]">{filteredBlogs.length}</strong> articles
                  {totalBlogPages > 1 ? ` (Page ${safeBlogPage} of ${totalBlogPages})` : ""}
                </span>
                <Link
                  href="/blogs"
                  target="_blank"
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-[#9a7514] font-bold hover:bg-amber-100"
                >
                  <span>Live /blogs</span>
                  <ExternalLink className="w-3 h-3" />
                </Link>
              </div>
            </div>

            {pagedBlogs.length === 0 ? (
              <div
                className="text-center py-16 bg-white border border-[#e8edf2] p-6 text-slate-500"
                style={{ borderRadius: "20px" }}
              >
                <FileText className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                <h4 className="text-sm font-bold text-[#1c274c]">No matching articles found</h4>
                <p className="text-xs text-slate-500 mt-1">
                  Create a new travel article or reset your search filter.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {pagedBlogs.map((b) => (
                  <div
                    key={b.id}
                    className="bg-white border border-[#e8edf2] rounded-4 overflow-hidden shadow-xs hover:shadow-md hover:border-[#c59b27]/50 transition-all duration-200 flex flex-col"
                    style={{ borderRadius: "18px" }}
                  >
                    {/* Thumbnail matching /blogs card style */}
                    <div className="relative aspect-[16/10] bg-slate-100 overflow-hidden">
                      <img
                        src={b.featured_image || "/assets/img/blog/1.jpg"}
                        alt={b.title}
                        className="w-full h-full object-cover"
                      />
                      <span
                        className="position-absolute top-3 start-3 px-2.5 py-1 rounded-full text-[11px] font-bold"
                        style={{ backgroundColor: "rgba(255,255,255,0.94)", color: "#b68e23" }}
                      >
                        {b.category?.name || "Travel Guides"}
                      </span>
                      <span className="position-absolute top-3 end-3">
                        <AdminBadge variant={b.is_published ? "success" : "neutral"}>
                          {b.is_published ? "Published" : "Draft"}
                        </AdminBadge>
                      </span>
                    </div>

                    <div className="p-4 flex flex-col flex-1">
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 font-medium mb-2">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-[#c59b27]" />
                          {b.published_at
                            ? new Date(b.published_at).toLocaleDateString("en-IN")
                            : "Draft"}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-[#c59b27]" />
                          {b.read_time || "5 min read"}
                        </span>
                      </div>

                      <h4 className="text-[15px] font-bold text-[#1c274c] leading-snug mb-1.5 line-clamp-2">
                        {b.title}
                      </h4>
                      <p className="text-xs text-slate-500 leading-relaxed mb-3 line-clamp-2 flex-1">
                        {b.summary || "Curated self-drive travel insights by PrimeRides."}
                      </p>

                      <div className="text-[11px] text-slate-400 font-mono mb-3 truncate">
                        /blogs/{b.slug}
                      </div>

                      <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditBlogModal(b)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                            title="Edit Article"
                          >
                            <Edit2 className="w-3 h-3 text-[#c59b27]" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleBlogPublish(b)}
                            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                              b.is_published
                                ? "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                                : "border-slate-200 text-slate-500 hover:bg-slate-100"
                            }`}
                            title={b.is_published ? "Move to Draft" : "Publish Article"}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteBlog(b)}
                            className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                            title="Delete Article"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <Link
                          href={`/blogs/${b.slug}`}
                          target="_blank"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-[#9a7514] bg-[#c59b27]/15 hover:bg-[#c59b27]/25 transition-colors"
                        >
                          <span>Read Article</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Pagination Bar */}
            {totalBlogPages > 1 && (
              <div className="flex items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  disabled={safeBlogPage <= 1}
                  onClick={() => setBlogPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-slate-200 bg-white text-xs font-bold text-slate-700 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Prev</span>
                </button>
                {Array.from({ length: totalBlogPages }, (_, i) => i + 1).map((pageNum) => (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => setBlogPage(pageNum)}
                    className={`w-8 h-8 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                      pageNum === safeBlogPage
                        ? "bg-[#c59b27] text-white shadow-xs"
                        : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    {pageNum}
                  </button>
                ))}
                <button
                  type="button"
                  disabled={safeBlogPage >= totalBlogPages}
                  onClick={() => setBlogPage((p) => Math.min(totalBlogPages, p + 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-slate-200 bg-white text-xs font-bold text-slate-700 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* =========================================================================
          MODAL: ADD NEW FAQ
      {/* =========================================================================
          ADD FAQ MODAL WITH LIVE PREVIEW & CATEGORY PILLS
          ========================================================================= */}
      <AdminModal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditingFaqId(null);
        }}
        title={editingFaqId !== null ? "Edit FAQ Item" : "Create & Publish New FAQ"}
        subtitle="This entry will be immediately indexed and published live to the PrimeRides customer knowledge base."
        size="lg"
      >
        <form onSubmit={handleCreateFaq} className="space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
              {errorMsg}
            </div>
          )}
          <AdminInput
            label="Question *"
            required
            placeholder="e.g. Can I take the car outside Delhi NCR?"
            value={newFaq.question}
            onChange={(e) => setNewFaq({ ...newFaq, question: e.target.value })}
            helperText="Write clear, customer-friendly questions as travelers would ask."
          />

          <AdminTextarea
            label="Comprehensive Answer *"
            required
            rows={4}
            placeholder="Provide a clear, reassuring answer for travelers..."
            value={newFaq.answer}
            onChange={(e) => setNewFaq({ ...newFaq, answer: e.target.value })}
            helperText="Supports multi-paragraph explanations and policy terms."
          />

          <AdminInput
            label="Display Sort Order"
            type="number"
            value={newFaq.sort_order}
            onChange={(e) => setNewFaq({ ...newFaq, sort_order: parseInt(e.target.value || "0", 10) })}
            helperText="Lower numbers appear first on /faq and the homepage."
          />

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#e8edf2]">
            <AdminButton
              type="button"
              variant="secondary"
              onClick={() => {
                setIsAddModalOpen(false);
                setEditingFaqId(null);
              }}
            >
              Cancel
            </AdminButton>
            <AdminButton
              type="submit"
              variant="primary"
              isLoading={isSubmitting}
            >
              {editingFaqId !== null ? "Save FAQ Changes" : "Create & Publish Live"}
            </AdminButton>
          </div>
        </form>
      </AdminModal>

      {/* ADD / EDIT BLOG ARTICLE MODAL */}
      <AdminModal
        isOpen={isAddBlogModalOpen}
        onClose={() => {
          setIsAddBlogModalOpen(false);
          setEditingBlogId(null);
        }}
        title={editingBlogId !== null ? "Edit Article / Journal Story" : "Publish New Article / Journal Story"}
        subtitle="Create or update luxury editorial content, driving guides, and destination stories."
        size="lg"
      >
        <form onSubmit={handleCreateBlog} className="space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
              {errorMsg}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <AdminInput
              label="Article Title"
              required
              placeholder="e.g. Scenic Drives from Delhi to Spiti Valley"
              value={newBlog.title}
              onChange={(e) => {
                const title = e.target.value;
                if (editingBlogId === null) {
                  const slug = title
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, "-")
                    .replace(/(^-|-$)+/g, "");
                  setNewBlog((prev) => ({ ...prev, title, slug }));
                } else {
                  setNewBlog((prev) => ({ ...prev, title }));
                }
              }}
            />
            <AdminInput
              label="URL Slug"
              required
              placeholder="scenic-drives-delhi-to-spiti"
              value={newBlog.slug}
              onChange={(e) => setNewBlog((prev) => ({ ...prev, slug: e.target.value }))}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <AdminSelect
              label="Category"
              value={newBlog.category_name}
              onChange={(e) => setNewBlog((prev) => ({ ...prev, category_name: e.target.value }))}
            >
              <option value="Travel Guides">Travel Guides</option>
              <option value="Road Trip Itineraries">Road Trip Itineraries</option>
              <option value="Supercar Chronicles">Supercar Chronicles</option>
              <option value="Luxury Lifestyle">Luxury Lifestyle</option>
              <option value="Fleet Highlights">Fleet Highlights</option>
            </AdminSelect>

            <AdminInput
              label="Author Name"
              placeholder="PrimeRides Editorial"
              value={newBlog.author_name}
              onChange={(e) => setNewBlog((prev) => ({ ...prev, author_name: e.target.value }))}
            />

            <AdminInput
              label="Read Time"
              placeholder="5 min read"
              value={newBlog.read_time}
              onChange={(e) => setNewBlog((prev) => ({ ...prev, read_time: e.target.value }))}
            />
          </div>

          {/* Direct Image Upload for Cover Image */}
          <AdminImageUpload
            label="Featured Cover Image"
            required
            value={newBlog.featured_image}
            onChange={(url) => setNewBlog((prev) => ({ ...prev, featured_image: url }))}
            folder="blogs"
            helperText="Upload 1200x800 high-res landscape cover photo for article banner."
          />

          <AdminTextarea
            label="Summary / Excerpt"
            rows={2}
            placeholder="Brief 1-2 sentence lead paragraph shown on journal catalog cards..."
            value={newBlog.summary}
            onChange={(e) => setNewBlog((prev) => ({ ...prev, summary: e.target.value }))}
          />

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 block">
              Full Article Content *
            </label>
            <RichHtmlEditor
              value={newBlog.content}
              onChange={(html) => setNewBlog((prev) => ({ ...prev, content: html }))}
              placeholder="Write the full travel guide or luxury car story here..."
              minHeight={220}
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#e8edf2]">
            <AdminButton
              type="button"
              variant="secondary"
              onClick={() => {
                setIsAddBlogModalOpen(false);
                setEditingBlogId(null);
              }}
            >
              Cancel
            </AdminButton>
            <AdminButton
              type="submit"
              variant="primary"
              isLoading={isSubmitting}
              icon={<Plus className="w-3.5 h-3.5" />}
            >
              {editingBlogId !== null ? "Save Article Changes" : "Publish Article"}
            </AdminButton>
          </div>
        </form>
      </AdminModal>
    </div>
  );
}
