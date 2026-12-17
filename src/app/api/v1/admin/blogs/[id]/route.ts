import { NextRequest } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/server/db/client";
import { getCurrentAdmin, hasAdminPermission, ADMIN_PERMISSIONS } from "@/server/auth/rbac";
import { apiError, apiSuccess, apiUnauthorized } from "@/server/utils/api-response";

function parseBlogId(raw: string): number | null {
  const id = Number(raw);
  return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * PATCH /api/v1/admin/blogs/[id]
 * Updates an existing blog post's content, metadata, category, or publish state.
 */
export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.CONTENT_MANAGE)) {
      return apiError("Forbidden: You lack content.manage permission.", 403);
    }

    const { id: rawId } = await context.params;
    const blogId = parseBlogId(rawId);
    if (!blogId) {
      return apiError("Valid blog ID is required.", 400);
    }

    const current = await prisma.blog.findFirst({
      where: { id: blogId, deleted_at: null },
      include: { category: true },
    });
    if (!current) {
      return apiError("Blog article not found.", 404);
    }

    const body = await req.json().catch(() => ({}));
    const {
      title,
      slug,
      category_id,
      category_name,
      summary,
      content,
      featured_image,
      author_name,
      read_time,
      is_published,
    } = body;

    const updateData: Record<string, any> = {};
    if (title !== undefined) {
      const trimmedTitle = String(title).trim();
      if (!trimmedTitle) return apiError("Article title cannot be empty.", 400);
      updateData.title = trimmedTitle;
    }
    if (slug !== undefined) {
      const normalizedSlug = String(slug)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)+/g, "");
      if (!normalizedSlug) return apiError("URL slug cannot be empty.", 400);
      updateData.slug = normalizedSlug;
    }
    if (summary !== undefined) {
      updateData.summary = summary ? String(summary).trim() : null;
    }
    if (content !== undefined) {
      const trimmedContent = String(content).trim();
      if (!trimmedContent) return apiError("Article content cannot be empty.", 400);
      updateData.content = trimmedContent;
    }
    if (featured_image !== undefined) {
      updateData.featured_image = String(featured_image).trim() || "/assets/img/blog/1.jpg";
    }
    if (author_name !== undefined) {
      updateData.author_name = String(author_name).trim() || "PrimeRides Editorial";
    }
    if (read_time !== undefined) {
      updateData.read_time = String(read_time).trim() || "5 min read";
    }
    if (is_published !== undefined) {
      updateData.is_published = Boolean(is_published);
      if (updateData.is_published && !current.published_at) {
        updateData.published_at = new Date();
      }
    }

    if (category_id) {
      updateData.category_id = Number(category_id);
    } else if (category_name !== undefined && String(category_name).trim()) {
      const catName = String(category_name).trim();
      const catSlug = catName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
      const existingCat = await prisma.blogCategory.findFirst({
        where: { OR: [{ slug: catSlug }, { name: catName }] },
      });
      if (existingCat) {
        updateData.category_id = existingCat.id;
      } else {
        const newCat = await prisma.blogCategory.create({
          data: { name: catName, slug: catSlug },
        });
        updateData.category_id = newCat.id;
      }
    }

    if (Object.keys(updateData).length === 0) {
      return apiError("No valid fields provided for update.", 400);
    }

    const updated = await prisma.blog.update({
      where: { id: blogId },
      data: updateData,
      include: { category: true },
    });

    await prisma.auditLog.create({
      data: {
        actor_id: admin.id,
        actor_type: "admin",
        action: "BLOG_UPDATED",
        entity: "Blog",
        entity_id: updated.id,
        before_state: {
          title: current.title,
          slug: current.slug,
          is_published: current.is_published,
        },
        after_state: updateData,
      },
    });

    revalidatePath("/blogs");
    revalidatePath(`/blogs/${current.slug}`);
    revalidatePath(`/blogs/${updated.slug}`);
    revalidatePath("/");

    return apiSuccess(updated, "Blog article updated successfully.");
  } catch (err: any) {
    if (err?.code === "P2002") {
      return apiError("A blog post with this slug already exists.", 409);
    }
    console.error("Admin blog update error:", err);
    return apiError(err?.message || "Failed to update blog article.", 500);
  }
}

/**
 * DELETE /api/v1/admin/blogs/[id]
 * Soft-deletes a blog post from public catalog and unpublishes it.
 */
export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await getCurrentAdmin(req);
    if (!admin) return apiUnauthorized("Admin authentication required.");

    if (!hasAdminPermission(admin, ADMIN_PERMISSIONS.CONTENT_MANAGE)) {
      return apiError("Forbidden: You lack content.manage permission.", 403);
    }

    const { id: rawId } = await context.params;
    const blogId = parseBlogId(rawId);
    if (!blogId) {
      return apiError("Valid blog ID is required.", 400);
    }

    const current = await prisma.blog.findFirst({
      where: { id: blogId, deleted_at: null },
    });
    if (!current) {
      return apiError("Blog article not found.", 404);
    }

    await prisma.$transaction(async (tx) => {
      await tx.blog.update({
        where: { id: blogId },
        data: {
          is_published: false,
          deleted_at: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          actor_id: admin.id,
          actor_type: "admin",
          action: "BLOG_DELETED",
          entity: "Blog",
          entity_id: blogId,
          before_state: {
            title: current.title,
            slug: current.slug,
            is_published: current.is_published,
          },
          after_state: {
            is_published: false,
            deleted_at: new Date().toISOString(),
          },
        },
      });
    });

    revalidatePath("/blogs");
    revalidatePath(`/blogs/${current.slug}`);
    revalidatePath("/");

    return apiSuccess({ id: blogId }, `Blog article '${current.title}' removed.`);
  } catch (err: any) {
    console.error("Admin blog delete error:", err);
    return apiError(err?.message || "Failed to delete blog article.", 500);
  }
}
