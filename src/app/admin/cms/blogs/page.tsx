import React from "react";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import ForbiddenCard from "@/components/admin/ForbiddenCard";
import { redirect } from "next/navigation";
import CmsManager from "@/components/admin/CmsManager";
import { PageContainer, PageHeader } from "@/components/admin/ui";
import { FileText } from "lucide-react";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata = {
  title: "Travel Journal & Blogs | PrimeRides Admin",
};

export default async function AdminCmsBlogsPage() {
  const admin = await getCurrentAdmin();
  if (!admin) {
    redirect("/admin/login");
  }
  if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.CONTENT_MANAGE)) {
    return (
      <PageContainer>
        <ForbiddenCard permissionRequired="content.manage" moduleName="Travel Journal & Blogs" />
      </PageContainer>
    );
  }

  const [faqs, blogs, leadCount] = await Promise.all([
    prisma.fAQ.findMany({
      where: { deleted_at: null },
      orderBy: { sort_order: "asc" },
    }),
    prisma.blog.findMany({
      where: { deleted_at: null },
      include: { category: true },
      orderBy: { published_at: "desc" },
    }),
    prisma.contactLead.count({
      where: { deleted_at: null },
    }),
  ]);

  const sanitizedFaqs = faqs.map((f) => ({
    id: f.id,
    category: f.category,
    question: f.question,
    answer: f.answer,
    sort_order: f.sort_order,
    is_active: f.is_active,
    created_at: f.created_at.toISOString(),
  }));

  const sanitizedBlogs = blogs.map((b) => ({
    id: b.id,
    title: b.title,
    slug: b.slug,
    category: { name: b.category?.name || "General" },
    author_name: b.author_name,
    read_time: b.read_time,
    summary: b.summary,
    content: b.content,
    featured_image: b.featured_image,
    published_at: b.published_at ? b.published_at.toISOString() : null,
    is_published: b.is_published,
  }));

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Content"
        title="Travel Journal & Blogs"
        description="Publish luxury travel experiences, destination road trip guides, and fleet editorial stories."
        icon={<FileText className="w-5 h-5 text-[#c59b27]" />}
      />

      <React.Suspense fallback={<div className="p-12 text-center text-xs font-semibold text-slate-400">Loading Blog Console...</div>}>
        <CmsManager
          initialFaqs={sanitizedFaqs}
          blogs={sanitizedBlogs}
          leadCount={leadCount}
          defaultTab="blogs"
        />
      </React.Suspense>
    </PageContainer>
  );
}
